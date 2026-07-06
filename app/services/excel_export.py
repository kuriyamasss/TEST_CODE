"""openpyxl 工作簿构建。纯逻辑，返回 BytesIO。"""
import io

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from . import weekly_report

_HEADER_FILL = PatternFill("solid", fgColor="D9E2F3")
_HEADER_FONT = Font(bold=True)
_TITLE_FONT = Font(bold=True, size=14)

TYPE_LABELS = {"trial": "试模", "line": "印刷喷漆", "purchase": "采购",
               "sample": "送样", "other": "其他"}


def _write_header(ws, row, headers, widths=None):
    for col, text in enumerate(headers, 1):
        cell = ws.cell(row=row, column=col, value=text)
        cell.fill = _HEADER_FILL
        cell.font = _HEADER_FONT
        cell.alignment = Alignment(horizontal="center")
    if widths:
        for col, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(col)].width = w


def _materials_text(materials):
    return "、".join(f"{m['material_name']}×{m['qty']:g}{m['unit']}" for m in materials)


def _fetch_entries(db, project_id, date_from, date_to):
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
        e["materials"] = [dict(m) for m in db.execute(
            "SELECT * FROM entry_materials WHERE entry_id=? ORDER BY id", (e["id"],)
        ).fetchall()]
    return entries


def cost_workbook(db, project: dict, date_from=None, date_to=None) -> io.BytesIO:
    """成本汇总工作簿：Sheet1 汇总（按类型）+ 各类型明细 sheet。"""
    entries = _fetch_entries(db, project["id"], date_from, date_to)
    by_type = {t: [e for e in entries if e["entry_type"] == t] for t in TYPE_LABELS}

    wb = Workbook()

    ws = wb.active
    ws.title = "汇总"
    period = f"{date_from or '开始'} ~ {date_to or '至今'}"
    ws.cell(row=1, column=1, value=f"{project['name']} — 成本汇总（{period}）").font = _TITLE_FONT
    ws.merge_cells("A1:D1")
    _write_header(ws, 3, ["类型", "单据数", "金额(USD)", "金额(VND)"], [14, 10, 14, 18])
    r = 4
    total_usd = total_vnd = 0.0
    for t, label in TYPE_LABELS.items():
        usd = round(sum(e["amount"] for e in by_type[t] if e["currency"] == "USD"), 2)
        vnd = round(sum(e["amount"] for e in by_type[t] if e["currency"] == "VND"), 2)
        total_usd += usd
        total_vnd += vnd
        ws.cell(row=r, column=1, value=label)
        ws.cell(row=r, column=2, value=len(by_type[t]))
        ws.cell(row=r, column=3, value=usd)
        ws.cell(row=r, column=4, value=vnd)
        r += 1
    ws.cell(row=r, column=1, value="合计").font = _TITLE_FONT
    ws.cell(row=r, column=3, value=round(total_usd, 2)).font = _TITLE_FONT
    ws.cell(row=r, column=4, value=round(total_vnd, 2)).font = _TITLE_FONT

    # 试模明细
    ws2 = wb.create_sheet("试模")
    _write_header(ws2, 1, ["日期", "机台", "时长(h)", "人工数", "工种时薪", "机台费率", "消耗原料", "金额", "币种", "手改", "说明"],
                  [12, 12, 9, 9, 10, 10, 36, 12, 7, 6, 24])
    for i, e in enumerate(by_type["trial"], 2):
        ws2.cell(row=i, column=1, value=e["entry_date"])
        ws2.cell(row=i, column=2, value=e["resource_name"])
        ws2.cell(row=i, column=3, value=e["duration_hours"])
        ws2.cell(row=i, column=4, value=e["labor_count"])
        ws2.cell(row=i, column=5, value=e["labor_rate"])
        ws2.cell(row=i, column=6, value=e["resource_rate"])
        ws2.cell(row=i, column=7, value=_materials_text(e["materials"]))
        ws2.cell(row=i, column=8, value=e["amount"])
        ws2.cell(row=i, column=9, value=e["currency"])
        ws2.cell(row=i, column=10, value="是" if e["amount_overridden"] else "")
        ws2.cell(row=i, column=11, value=e["description"])

    # 印刷喷漆明细
    ws3 = wb.create_sheet("印刷喷漆")
    _write_header(ws3, 1, ["日期", "线体位置", "时长(h)", "人工数", "工种时薪", "线体费率", "消耗原料", "金额", "币种", "手改", "说明"],
                  [12, 14, 9, 9, 10, 10, 36, 12, 7, 6, 24])
    for i, e in enumerate(by_type["line"], 2):
        ws3.cell(row=i, column=1, value=e["entry_date"])
        ws3.cell(row=i, column=2, value=e["resource_name"])
        ws3.cell(row=i, column=3, value=e["duration_hours"])
        ws3.cell(row=i, column=4, value=e["labor_count"])
        ws3.cell(row=i, column=5, value=e["labor_rate"])
        ws3.cell(row=i, column=6, value=e["resource_rate"])
        ws3.cell(row=i, column=7, value=_materials_text(e["materials"]))
        ws3.cell(row=i, column=8, value=e["amount"])
        ws3.cell(row=i, column=9, value=e["currency"])
        ws3.cell(row=i, column=10, value="是" if e["amount_overridden"] else "")
        ws3.cell(row=i, column=11, value=e["description"])

    # 采购明细（按材料行展开）
    ws4 = wb.create_sheet("采购")
    _write_header(ws4, 1, ["日期", "材料", "数量", "单位", "单价", "小计", "币种", "说明"],
                  [12, 20, 10, 8, 10, 12, 7, 24])
    r = 2
    for e in by_type["purchase"]:
        if e["materials"]:
            for m in e["materials"]:
                ws4.cell(row=r, column=1, value=e["entry_date"])
                ws4.cell(row=r, column=2, value=m["material_name"])
                ws4.cell(row=r, column=3, value=m["qty"])
                ws4.cell(row=r, column=4, value=m["unit"])
                ws4.cell(row=r, column=5, value=m["unit_price"])
                ws4.cell(row=r, column=6, value=m["cost"])
                ws4.cell(row=r, column=7, value=e["currency"])
                ws4.cell(row=r, column=8, value=e["description"])
                r += 1
        else:
            ws4.cell(row=r, column=1, value=e["entry_date"])
            ws4.cell(row=r, column=6, value=e["amount"])
            ws4.cell(row=r, column=7, value=e["currency"])
            ws4.cell(row=r, column=8, value=e["description"])
            r += 1

    # 送样台账
    ws5 = wb.create_sheet("送样")
    _write_header(ws5, 1, ["日期", "品类", "数量", "去向", "金额", "币种", "说明"],
                  [12, 18, 10, 16, 12, 7, 24])
    for i, e in enumerate(by_type["sample"], 2):
        ws5.cell(row=i, column=1, value=e["entry_date"])
        ws5.cell(row=i, column=2, value=e["sample_category"])
        ws5.cell(row=i, column=3, value=e["sample_qty"])
        ws5.cell(row=i, column=4, value=e["sample_target"])
        ws5.cell(row=i, column=5, value=e["amount"])
        ws5.cell(row=i, column=6, value=e["currency"])
        ws5.cell(row=i, column=7, value=e["description"])

    # 其他
    ws6 = wb.create_sheet("其他")
    _write_header(ws6, 1, ["日期", "金额", "币种", "说明"], [12, 12, 7, 40])
    for i, e in enumerate(by_type["other"], 2):
        ws6.cell(row=i, column=1, value=e["entry_date"])
        ws6.cell(row=i, column=2, value=e["amount"])
        ws6.cell(row=i, column=3, value=e["currency"])
        ws6.cell(row=i, column=4, value=e["description"])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def weekly_workbook(db, start: str, end: str, project_ids=None) -> io.BytesIO:
    """周报工作簿：Sheet1 任务动态 / Sheet2 本期成本。"""
    data = weekly_report.collect(db, start, end, project_ids)

    wb = Workbook()
    ws = wb.active
    ws.title = "任务动态"
    ws.cell(row=1, column=1,
            value=f"周报（{data['start']} ~ {data['end']}）").font = _TITLE_FONT
    ws.merge_cells("A1:F1")
    _write_header(ws, 3, ["类型", "项目", "任务", "负责人", "进度/完成日", "计划结束"],
                  [10, 16, 36, 12, 16, 12])
    r = 4
    groups = [
        ("本周完成", data["completed"], lambda t: (t["completed_at"] or "")[:10]),
        ("进行中", data["doing"], lambda t: f"{t['progress']}%"),
        ("逾期", data["overdue"], lambda t: f"{t['progress']}%"),
    ]
    for label, tasks, mid_col in groups:
        for t in tasks:
            ws.cell(row=r, column=1, value=label)
            ws.cell(row=r, column=2, value=t["project_name"])
            ws.cell(row=r, column=3, value=t["title"])
            ws.cell(row=r, column=4, value=t["assignee"])
            ws.cell(row=r, column=5, value=mid_col(t))
            ws.cell(row=r, column=6, value=(t["end_date"] or "")[:10])
            r += 1

    ws2 = wb.create_sheet("本期成本")
    _write_header(ws2, 1, ["类型", "单据数", "金额(USD)", "金额(VND)", "送样数量"], [14, 10, 14, 18, 10])
    for i, c in enumerate(data["costs_by_type"], 2):
        ws2.cell(row=i, column=1, value=TYPE_LABELS[c["entry_type"]])
        ws2.cell(row=i, column=2, value=c["count"])
        ws2.cell(row=i, column=3, value=c["usd"])
        ws2.cell(row=i, column=4, value=c["vnd"])
        if c["entry_type"] == "sample":
            ws2.cell(row=i, column=5, value=c.get("sample_qty") or 0)
    row = len(data["costs_by_type"]) + 2
    ws2.cell(row=row, column=1, value="合计").font = _HEADER_FONT
    ws2.cell(row=row, column=3, value=data["cost_total_usd"]).font = _HEADER_FONT
    ws2.cell(row=row, column=4, value=data["cost_total_vnd"]).font = _HEADER_FONT

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf
