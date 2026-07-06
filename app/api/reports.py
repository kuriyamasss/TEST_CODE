import json

from flask import Blueprint, jsonify, request

from ..db import get_db
from ..services import weekly_report

bp = Blueprint("reports", __name__, url_prefix="/api/reports")


def _row(db, report_id):
    r = db.execute("SELECT * FROM weekly_reports WHERE id=?", (report_id,)).fetchone()
    if not r:
        return None
    d = dict(r)
    d["project_ids"] = json.loads(d.get("project_ids") or "[]")
    return d


@bp.get("/weekly")
def list_reports():
    rows = get_db().execute(
        "SELECT id, week_start, week_end, status, generated_at, updated_at "
        "FROM weekly_reports ORDER BY week_start DESC, id DESC"
    ).fetchall()
    return jsonify([dict(r) for r in rows])


@bp.get("/weekly/<int:report_id>")
def get_report(report_id):
    report = _row(get_db(), report_id)
    if not report:
        return jsonify(error="周报不存在"), 404
    return jsonify(report)


@bp.post("/weekly/generate")
def generate():
    """生成周报草稿。{start, end, project_ids?}，project_ids 为空 = 全部项目。"""
    data = request.get_json(force=True)
    start, end = data.get("start"), data.get("end")
    if not start or not end:
        return jsonify(error="请指定起止日期"), 400
    if end < start:
        return jsonify(error="结束日期不能早于开始日期"), 400
    project_ids = data.get("project_ids") or []

    db = get_db()
    content = weekly_report.generate_draft(db, start, end, project_ids)
    cur = db.execute(
        "INSERT INTO weekly_reports (week_start, week_end, project_ids, content_md, "
        "generated_at, updated_at) "
        "VALUES (?, ?, ?, ?, datetime('now','localtime'), datetime('now','localtime'))",
        (start, end, json.dumps(project_ids), content),
    )
    db.commit()
    return jsonify(_row(db, cur.lastrowid)), 201


@bp.patch("/weekly/<int:report_id>")
def update_report(report_id):
    db = get_db()
    if not _row(db, report_id):
        return jsonify(error="周报不存在"), 404
    data = request.get_json(force=True)
    fields, values = [], []
    if "content_md" in data:
        fields.append("content_md=?")
        values.append(data["content_md"])
    if "status" in data:
        if data["status"] not in ("draft", "final"):
            return jsonify(error="无效的状态"), 400
        fields.append("status=?")
        values.append(data["status"])
    if not fields:
        return jsonify(error="没有可更新的字段"), 400
    db.execute(
        f"UPDATE weekly_reports SET {', '.join(fields)}, updated_at=datetime('now','localtime') WHERE id=?",
        (*values, report_id),
    )
    db.commit()
    return jsonify(_row(db, report_id))


@bp.delete("/weekly/<int:report_id>")
def delete_report(report_id):
    db = get_db()
    if not _row(db, report_id):
        return jsonify(error="周报不存在"), 404
    db.execute("DELETE FROM weekly_reports WHERE id=?", (report_id,))
    db.commit()
    return "", 204
