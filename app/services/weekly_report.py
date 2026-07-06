"""周报数据收集与草稿生成。支持任意日期段 + 项目多选。不依赖 Flask。

新任务模型下的口径：
- 本周完成：completed_at 落在区间内（progress 达 100 时写入）
- 进行中：progress 在 (0,100)，或已填实际开始但未完成
- 逾期：progress<100 且计划结束早于区间末
"""
from datetime import date, timedelta

from . import entry_calc


def week_bounds(week_start: str) -> tuple[str, str]:
    start = date.fromisoformat(week_start)
    return week_start, (start + timedelta(days=6)).isoformat()


def normalize_to_monday(day: str) -> str:
    d = date.fromisoformat(day)
    return (d - timedelta(days=d.weekday())).isoformat()


def _proj_filter(project_ids):
    if not project_ids:
        return "", []
    ph = ",".join("?" * len(project_ids))
    return f" AND t.project_id IN ({ph})", list(project_ids)


def collect(db, start: str, end: str, project_ids=None) -> dict:
    """收集日期段内的任务动态与工时，供草稿生成和 Excel 导出共用。"""
    pf, pargs = _proj_filter(project_ids)

    def q(sql, args=()):
        return [dict(r) for r in db.execute(sql, args).fetchall()]

    base = ("SELECT t.*, t.due_date AS end_date, p.name AS project_name "
            "FROM tasks t JOIN projects p ON p.id = t.project_id ")

    completed = q(base + f"WHERE date(t.completed_at) BETWEEN ? AND ?{pf} "
                         "ORDER BY t.project_id, t.completed_at",
                  (start, end, *pargs))
    doing = q(base + "WHERE t.completed_at IS NULL "
                     "AND (t.progress > 0 OR (t.actual_start_date IS NOT NULL AND t.actual_start_date != ''))"
                     + pf + " ORDER BY t.project_id, t.due_date", tuple(pargs))
    overdue = q(base + "WHERE t.completed_at IS NULL "
                       "AND t.due_date IS NOT NULL AND t.due_date != '' AND date(t.due_date) < ?"
                       + pf + " ORDER BY t.due_date", (end, *pargs))

    # 本期成本：五类单据的数量与金额（cost_entries 的项目过滤列名不同，单独拼）
    cpf, cargs = "", []
    if project_ids:
        ph = ",".join("?" * len(project_ids))
        cpf, cargs = f" AND project_id IN ({ph})", list(project_ids)
    entry_types = ("trial", "line", "purchase", "sample", "other")
    agg = {t: {"entry_type": t, "count": 0, "usd": 0, "vnd": 0, "sample_qty": 0}
           for t in entry_types}
    for r in db.execute(
        "SELECT entry_type, currency, COUNT(*) AS count, ROUND(SUM(amount), 2) AS amount, "
        "ROUND(SUM(sample_qty), 2) AS sample_qty "
        f"FROM cost_entries WHERE entry_date BETWEEN ? AND ?{cpf} GROUP BY entry_type, currency",
        (start, end, *cargs),
    ).fetchall():
        row = agg.get(r["entry_type"])
        if not row:
            continue
        row["count"] += r["count"]
        row["usd" if r["currency"] == "USD" else "vnd"] += r["amount"] or 0
        row["sample_qty"] += r["sample_qty"] or 0
    costs_by_type = list(agg.values())

    return {
        "start": start, "end": end,
        "completed": completed, "doing": doing, "overdue": overdue,
        "costs_by_type": costs_by_type,
        "cost_total_usd": round(sum(r["usd"] for r in costs_by_type), 2),
        "cost_total_vnd": round(sum(r["vnd"] for r in costs_by_type), 2),
    }


def _task_line(t: dict, extra: str = "") -> str:
    line = f"- **[{t['project_name']}]** {t['title']}"
    if t.get("assignee"):
        line += f" @{t['assignee']}"
    return line + (f"（{extra}）" if extra else "")


def generate_draft(db, start: str, end: str, project_ids=None) -> str:
    data = collect(db, start, end, project_ids)
    lines = [f"# 周报（{start} ~ {end}）", ""]

    lines.append("## 本周完成")
    if data["completed"]:
        for t in data["completed"]:
            lines.append(_task_line(t, f"完成于 {(t['completed_at'] or '')[:10]}"))
    else:
        lines.append("- 无")
    lines.append("")

    lines.append("## 进行中")
    if data["doing"]:
        for t in data["doing"]:
            extra = f"进度 {t['progress']}%"
            if t["end_date"]:
                extra += f"，计划 {t['end_date'][:10]} 结束"
            lines.append(_task_line(t, extra))
    else:
        lines.append("- 无")
    lines.append("")

    if data["overdue"]:
        lines.append("## 逾期未完成")
        for t in data["overdue"]:
            lines.append(_task_line(t, f"原计划 {t['end_date'][:10]}"))
        lines.append("")

    lines.append("## 本期成本")
    type_labels = {"trial": "试模", "line": "印刷/喷漆", "purchase": "采购",
                   "sample": "送样", "other": "其他"}

    def money_parts(usd, vnd):
        """分币种展示，为 0 的币种不显示。"""
        parts = []
        if usd:
            parts.append(entry_calc.fmt_money(usd, "USD"))
        if vnd:
            parts.append(entry_calc.fmt_money(vnd, "VND"))
        return " + ".join(parts) if parts else entry_calc.fmt_money(0, "VND")

    has_cost = any(r["count"] for r in data["costs_by_type"])
    if has_cost:
        for r in data["costs_by_type"]:
            if not r["count"]:
                continue
            line = f"- {type_labels[r['entry_type']]}：{r['count']} 笔，{money_parts(r['usd'], r['vnd'])}"
            if r["entry_type"] == "sample" and r.get("sample_qty"):
                line += f"（送样数量 {r['sample_qty']:g}）"
            lines.append(line)
        lines.append(f"- 合计：{money_parts(data['cost_total_usd'], data['cost_total_vnd'])}")
    else:
        lines.append("- 本期无成本记录")
    lines.append("")

    lines.append("## 下周计划")
    lines.append("- （请填写）")
    lines.append("")
    return "\n".join(lines)
