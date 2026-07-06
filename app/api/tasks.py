from flask import Blueprint, jsonify, request

from ..db import get_db

bp = Blueprint("tasks", __name__, url_prefix="/api")

_PRIO_TO_INT = {"high": 1, "medium": 2, "low": 3}
_PRIO_TO_STR = {1: "high", 2: "medium", 3: "low"}


def serialize_task(db, row, attachments_map=None, deps_map=None):
    """DB 行 → 设计稿字段形状（due_date 暴露为 end_date，priority 用字符串）。"""
    t = dict(row)
    task_id = t["id"]
    out = {
        "id": task_id,
        "project_id": t["project_id"],
        "column_id": t["column_id"],
        "parent_id": t["parent_id"],
        "title": t["title"],
        "description": t["description"],
        "priority": _PRIO_TO_STR.get(t["priority"], "medium"),
        "start_date": t["start_date"],
        "end_date": t["due_date"],
        "actual_start_date": t["actual_start_date"],
        "actual_end_date": t["actual_end_date"],
        "progress": t["progress"],
        "assignee": t["assignee"],
        "remarks": t["remarks"],
        "sort_order": t["sort_order"],
        "completed_at": t["completed_at"],
        "created_at": t["created_at"],
        "updated_at": t["updated_at"],
    }
    if attachments_map is not None:
        out["attachments"] = attachments_map.get(task_id, [])
    else:
        rows = db.execute(
            "SELECT id, original_name FROM files WHERE task_id=?", (task_id,)
        ).fetchall()
        out["attachments"] = [dict(r) for r in rows]
    if deps_map is not None:
        out["depends_on"] = deps_map.get(task_id, [])
    else:
        rows = db.execute(
            "SELECT depends_on_id FROM task_dependencies WHERE task_id=?", (task_id,)
        ).fetchall()
        out["depends_on"] = [r["depends_on_id"] for r in rows]
    return out


def _batch_maps(db, task_ids):
    """批量取附件和依赖，避免 N+1。"""
    if not task_ids:
        return {}, {}
    ph = ",".join("?" * len(task_ids))
    att = {}
    for r in db.execute(
        f"SELECT id, original_name, task_id FROM files WHERE task_id IN ({ph})", task_ids
    ).fetchall():
        att.setdefault(r["task_id"], []).append(
            {"id": r["id"], "original_name": r["original_name"]}
        )
    deps = {}
    for r in db.execute(
        f"SELECT task_id, depends_on_id FROM task_dependencies WHERE task_id IN ({ph})",
        task_ids,
    ).fetchall():
        deps.setdefault(r["task_id"], []).append(r["depends_on_id"])
    return att, deps


def _task(db, task_id):
    row = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
    return serialize_task(db, row) if row else None


@bp.get("/projects/<int:project_id>/board")
def board(project_id):
    """设计稿形状：列 + 各列任务（按 sort_order）。"""
    db = get_db()
    project = db.execute("SELECT * FROM projects WHERE id=?", (project_id,)).fetchone()
    if not project:
        return jsonify(error="项目不存在"), 404
    cols = db.execute(
        "SELECT * FROM columns WHERE project_id=? ORDER BY sort_order, id", (project_id,)
    ).fetchall()
    tasks = db.execute(
        "SELECT * FROM tasks WHERE project_id=? ORDER BY sort_order, id", (project_id,)
    ).fetchall()
    att, deps = _batch_maps(db, [t["id"] for t in tasks])
    by_col = {}
    for t in tasks:
        by_col.setdefault(t["column_id"], []).append(serialize_task(db, t, att, deps))
    return jsonify(
        project=dict(project),
        columns=[
            {"id": c["id"], "name": c["name"], "sort_order": c["sort_order"],
             "tasks": by_col.get(c["id"], [])}
            for c in cols
        ],
    )


@bp.get("/projects/<int:project_id>/tasks")
def list_tasks(project_id):
    db = get_db()
    rows = db.execute(
        "SELECT * FROM tasks WHERE project_id=? ORDER BY sort_order, id", (project_id,)
    ).fetchall()
    att, deps = _batch_maps(db, [r["id"] for r in rows])
    return jsonify([serialize_task(db, r, att, deps) for r in rows])


def _parent_ok(db, task_id, parent_id, project_id):
    """父任务合法性：同项目且不成环（沿父链向上不能遇到自己）。"""
    if parent_id is None:
        return True
    cur = parent_id
    seen = set()
    while cur is not None:
        if cur == task_id or cur in seen:
            return False
        seen.add(cur)
        row = db.execute(
            "SELECT parent_id, project_id FROM tasks WHERE id=?", (cur,)
        ).fetchone()
        if not row or row["project_id"] != project_id:
            return False
        cur = row["parent_id"]
    return True


def _completed_fields(progress, currently_done):
    """progress 达到 100 记完成时间，跌回 100 以下清空。"""
    if progress is None:
        return ""
    if progress >= 100 and not currently_done:
        return ", completed_at=datetime('now','localtime')"
    if progress < 100 and currently_done:
        return ", completed_at=NULL"
    return ""


@bp.post("/projects/<int:project_id>/tasks")
def create_task(project_id):
    data = request.get_json(force=True)
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify(error="任务标题不能为空"), 400
    db = get_db()
    if not db.execute("SELECT 1 FROM projects WHERE id=?", (project_id,)).fetchone():
        return jsonify(error="项目不存在"), 404

    column_id = data.get("column_id")
    if column_id:
        col = db.execute(
            "SELECT project_id FROM columns WHERE id=?", (column_id,)
        ).fetchone()
        if not col or col["project_id"] != project_id:
            return jsonify(error="看板列不存在"), 400
    else:
        first = db.execute(
            "SELECT id FROM columns WHERE project_id=? ORDER BY sort_order, id LIMIT 1",
            (project_id,),
        ).fetchone()
        if not first:
            return jsonify(error="项目没有看板列"), 400
        column_id = first["id"]

    parent_id = data.get("parent_id") or None
    if parent_id and not _parent_ok(db, None, parent_id, project_id):
        return jsonify(error="父任务无效"), 400

    progress = int(data.get("progress", 0))
    max_order = db.execute(
        "SELECT COALESCE(MAX(sort_order), 0) FROM tasks WHERE column_id=?", (column_id,)
    ).fetchone()[0]
    cur = db.execute(
        """INSERT INTO tasks (project_id, column_id, parent_id, title, description, priority,
                              start_date, due_date, actual_start_date, actual_end_date,
                              progress, assignee, remarks, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            project_id, column_id, parent_id, title,
            data.get("description", ""),
            _PRIO_TO_INT.get(data.get("priority", "medium"), 2),
            data.get("start_date"), data.get("end_date"),
            data.get("actual_start_date"), data.get("actual_end_date"),
            progress, data.get("assignee", ""), data.get("remarks", ""),
            max_order + 1,
        ),
    )
    task_id = cur.lastrowid
    if progress >= 100:
        db.execute(
            "UPDATE tasks SET completed_at=datetime('now','localtime') WHERE id=?",
            (task_id,),
        )
    db.commit()
    return jsonify(_task(db, task_id)), 201


@bp.patch("/tasks/<int:task_id>")
def update_task(task_id):
    db = get_db()
    old = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
    if not old:
        return jsonify(error="任务不存在"), 404
    data = request.get_json(force=True)

    fields, values = [], []
    mapping = {
        "title": "title", "description": "description",
        "start_date": "start_date", "end_date": "due_date",
        "actual_start_date": "actual_start_date", "actual_end_date": "actual_end_date",
        "assignee": "assignee", "remarks": "remarks", "progress": "progress",
    }
    for key, col in mapping.items():
        if key in data:
            fields.append(f"{col}=?")
            values.append(data[key])
    if "priority" in data:
        fields.append("priority=?")
        values.append(_PRIO_TO_INT.get(data["priority"], 2))
    if "parent_id" in data:
        parent_id = data["parent_id"] or None
        if parent_id and not _parent_ok(db, task_id, parent_id, old["project_id"]):
            return jsonify(error="父任务无效（不能成环或跨项目）"), 400
        fields.append("parent_id=?")
        values.append(parent_id)
    if "column_id" in data:
        col = db.execute("SELECT project_id FROM columns WHERE id=?", (data["column_id"],)).fetchone()
        if not col or col["project_id"] != old["project_id"]:
            return jsonify(error="看板列不存在"), 400
        fields.append("column_id=?")
        values.append(data["column_id"])

    extra = _completed_fields(data.get("progress"), old["completed_at"] is not None)
    if not fields and not extra:
        return jsonify(error="没有可更新的字段"), 400
    db.execute(
        f"UPDATE tasks SET {', '.join(fields) if fields else 'id=id'}{extra}, "
        "updated_at=datetime('now','localtime') WHERE id=?",
        (*values, task_id),
    )
    db.commit()
    return jsonify(_task(db, task_id))


@bp.delete("/tasks/<int:task_id>")
def delete_task(task_id):
    db = get_db()
    if not db.execute("SELECT 1 FROM tasks WHERE id=?", (task_id,)).fetchone():
        return jsonify(error="任务不存在"), 404
    # 子任务提升为顶级，避免级联误删
    db.execute("UPDATE tasks SET parent_id=NULL WHERE parent_id=?", (task_id,))
    db.execute("DELETE FROM tasks WHERE id=?", (task_id,))
    db.commit()
    return "", 204


@bp.post("/tasks/<int:task_id>/move")
def move_task(task_id):
    """看板拖放到目标列（追加到列尾，与设计稿一致）。"""
    db = get_db()
    old = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
    if not old:
        return jsonify(error="任务不存在"), 404
    data = request.get_json(force=True)
    column_id = data.get("column_id")
    col = db.execute("SELECT project_id FROM columns WHERE id=?", (column_id,)).fetchone()
    if not col or col["project_id"] != old["project_id"]:
        return jsonify(error="看板列不存在"), 400
    max_order = db.execute(
        "SELECT COALESCE(MAX(sort_order), 0) FROM tasks WHERE column_id=?", (column_id,)
    ).fetchone()[0]
    db.execute(
        "UPDATE tasks SET column_id=?, sort_order=?, updated_at=datetime('now','localtime') WHERE id=?",
        (column_id, max_order + 1, task_id),
    )
    db.commit()
    return jsonify(_task(db, task_id))


@bp.put("/tasks/<int:task_id>/dependencies")
def set_dependencies(task_id):
    """整体替换前置任务：{depends_on: [task_id...]}。拒绝自引用、跨项目和环。"""
    db = get_db()
    task = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
    if not task:
        return jsonify(error="任务不存在"), 404
    depends_on = request.get_json(force=True).get("depends_on", [])

    for dep_id in depends_on:
        if dep_id == task_id:
            return jsonify(error="任务不能依赖自身"), 400
        dep = db.execute("SELECT project_id FROM tasks WHERE id=?", (dep_id,)).fetchone()
        if not dep or dep["project_id"] != task["project_id"]:
            return jsonify(error=f"前置任务 {dep_id} 不存在或不属于同一项目"), 400

    edges = {}
    for r in db.execute(
        "SELECT td.task_id, td.depends_on_id FROM task_dependencies td "
        "JOIN tasks t ON t.id = td.task_id WHERE t.project_id=? AND td.task_id != ?",
        (task["project_id"], task_id),
    ).fetchall():
        edges.setdefault(r["task_id"], []).append(r["depends_on_id"])
    stack, seen = list(depends_on), set()
    while stack:
        cur = stack.pop()
        if cur == task_id:
            return jsonify(error="依赖关系存在循环"), 400
        if cur in seen:
            continue
        seen.add(cur)
        stack.extend(edges.get(cur, []))

    db.execute("DELETE FROM task_dependencies WHERE task_id=?", (task_id,))
    for dep_id in depends_on:
        db.execute(
            "INSERT INTO task_dependencies (task_id, depends_on_id) VALUES (?, ?)",
            (task_id, dep_id),
        )
    db.commit()
    return jsonify(_task(db, task_id))
