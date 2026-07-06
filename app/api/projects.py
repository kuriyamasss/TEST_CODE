from flask import Blueprint, jsonify, request

from ..db import get_db

bp = Blueprint("projects", __name__, url_prefix="/api/projects")


def _row(project_id):
    row = get_db().execute("SELECT * FROM projects WHERE id=?", (project_id,)).fetchone()
    return dict(row) if row else None


@bp.get("")
def list_projects():
    status = request.args.get("status", "active")
    db = get_db()
    if status == "all":
        rows = db.execute("SELECT * FROM projects ORDER BY updated_at DESC").fetchall()
    else:
        rows = db.execute(
            "SELECT * FROM projects WHERE status=? ORDER BY updated_at DESC", (status,)
        ).fetchall()
    return jsonify([dict(r) for r in rows])


DEFAULT_COLUMNS = ["To Do", "In Progress", "Done", "Won't Do"]


@bp.post("")
def create_project():
    data = request.get_json(force=True)
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify(error="项目名称不能为空"), 400
    db = get_db()
    cur = db.execute(
        "INSERT INTO projects (name, description, color) VALUES (?, ?, ?)",
        (name, data.get("description", ""), data.get("color", "#409EFF")),
    )
    project_id = cur.lastrowid
    for i, col_name in enumerate(DEFAULT_COLUMNS):
        db.execute(
            "INSERT INTO columns (project_id, name, sort_order) VALUES (?, ?, ?)",
            (project_id, col_name, i),
        )
    db.commit()
    return jsonify(_row(project_id)), 201


@bp.get("/<int:project_id>")
def get_project(project_id):
    row = _row(project_id)
    if not row:
        return jsonify(error="项目不存在"), 404
    return jsonify(row)


@bp.patch("/<int:project_id>")
def update_project(project_id):
    if not _row(project_id):
        return jsonify(error="项目不存在"), 404
    data = request.get_json(force=True)
    fields, values = [], []
    for col in ("name", "description", "status", "color"):
        if col in data:
            fields.append(f"{col}=?")
            values.append(data[col])
    if not fields:
        return jsonify(error="没有可更新的字段"), 400
    db = get_db()
    db.execute(
        f"UPDATE projects SET {', '.join(fields)}, updated_at=datetime('now','localtime') WHERE id=?",
        (*values, project_id),
    )
    db.commit()
    return jsonify(_row(project_id))


@bp.delete("/<int:project_id>")
def delete_project(project_id):
    if not _row(project_id):
        return jsonify(error="项目不存在"), 404
    db = get_db()
    db.execute("DELETE FROM projects WHERE id=?", (project_id,))
    db.commit()
    return "", 204
