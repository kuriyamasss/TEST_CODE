from flask import Blueprint, jsonify, request, send_file

from ..db import get_db
from ..services import excel_export

bp = Blueprint("export", __name__, url_prefix="/api/export")

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@bp.get("/xlsx")
def export_xlsx():
    export_type = request.args.get("type")
    db = get_db()

    if export_type == "cost_summary":
        project_id = request.args.get("project_id", type=int)
        project = db.execute("SELECT * FROM projects WHERE id=?", (project_id,)).fetchone()
        if not project:
            return jsonify(error="项目不存在"), 404
        buf = excel_export.cost_workbook(
            db, dict(project), request.args.get("from"), request.args.get("to")
        )
        # send_file 用 RFC 5987 filename* 编码中文文件名
        return send_file(
            buf,
            as_attachment=True,
            download_name=f"成本汇总-{project['name']}.xlsx",
            mimetype=XLSX_MIME,
        )

    if export_type == "weekly_report":
        start, end = request.args.get("start"), request.args.get("end")
        if not start or not end:
            return jsonify(error="请指定起止日期"), 400
        projects_arg = request.args.get("projects", "")
        project_ids = [int(x) for x in projects_arg.split(",") if x.strip()]
        buf = excel_export.weekly_workbook(db, start, end, project_ids)
        return send_file(
            buf,
            as_attachment=True,
            download_name=f"周报-{start}~{end}.xlsx",
            mimetype=XLSX_MIME,
        )

    return jsonify(error="未知的导出类型"), 400
