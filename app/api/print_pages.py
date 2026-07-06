"""打印页：浏览器打开后 Ctrl+P / 打印按钮 → 另存为 PDF。
中文字体直接用系统微软雅黑，无需在服务端处理任何字体。"""
from flask import Blueprint, render_template, request

from ..db import get_db
from ..services.entry_calc import ENTRY_TYPES, fmt_money

bp = Blueprint("print_pages", __name__, url_prefix="/print")

TYPE_LABELS = {"trial": "试模", "line": "印刷/喷漆", "purchase": "采购",
               "sample": "送样", "other": "其他"}


@bp.get("/weekly-report/<int:report_id>")
def weekly_report_page(report_id):
    db = get_db()
    report = db.execute("SELECT * FROM weekly_reports WHERE id=?", (report_id,)).fetchone()
    if not report:
        return "周报不存在", 404
    return render_template("print/weekly_report.html", report=dict(report))


@bp.get("/cost-summary/<int:project_id>")
def cost_summary_page(project_id):
    db = get_db()
    project = db.execute("SELECT * FROM projects WHERE id=?", (project_id,)).fetchone()
    if not project:
        return "项目不存在", 404
    date_from, date_to = request.args.get("from"), request.args.get("to")

    q = "SELECT * FROM cost_entries WHERE project_id=?"
    args = [project_id]
    if date_from:
        q += " AND entry_date >= ?"
        args.append(date_from)
    if date_to:
        q += " AND entry_date <= ?"
        args.append(date_to)
    q += " ORDER BY entry_date, id"
    entries = [dict(r) for r in db.execute(q, args).fetchall()]
    for e in entries:
        mats = db.execute(
            "SELECT * FROM entry_materials WHERE entry_id=? ORDER BY id", (e["id"],)
        ).fetchall()
        e["materials_text"] = "、".join(
            f"{m['material_name']}×{m['qty']:g}{m['unit']}" for m in mats)
        e["amount_fmt"] = fmt_money(e["amount"], e["currency"])

    by_type = []
    for t in ENTRY_TYPES:
        rows = [e for e in entries if e["entry_type"] == t]
        by_type.append({
            "entry_type": t, "count": len(rows),
            "usd_fmt": fmt_money(sum(e["amount"] for e in rows if e["currency"] == "USD"), "USD"),
            "vnd_fmt": fmt_money(sum(e["amount"] for e in rows if e["currency"] == "VND"), "VND"),
        })
    summary = {
        "by_type": by_type,
        "total_usd_fmt": fmt_money(sum(e["amount"] for e in entries if e["currency"] == "USD"), "USD"),
        "total_vnd_fmt": fmt_money(sum(e["amount"] for e in entries if e["currency"] == "VND"), "VND"),
    }

    return render_template(
        "print/cost_summary.html",
        project=dict(project), summary=summary, type_labels=TYPE_LABELS,
        trial_entries=[e for e in entries if e["entry_type"] == "trial"],
        line_entries=[e for e in entries if e["entry_type"] == "line"],
        purchase_entries=[e for e in entries if e["entry_type"] == "purchase"],
        sample_entries=[e for e in entries if e["entry_type"] == "sample"],
        other_entries=[e for e in entries if e["entry_type"] == "other"],
        period=f"{date_from or '开始'} ~ {date_to or '至今'}",
    )
