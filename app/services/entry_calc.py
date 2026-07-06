"""成本单据计价纯逻辑。不依赖 Flask。

计价规则（金额保留 2 位小数）：
- trial/line: 资源费率×时长 + 人工数量×时长×人工时薪 + Σ(材料 qty×unit_price)
- purchase:   Σ材料明细
- sample/other: 0（金额手填）
所有单价在保存时快照进单据/明细行，之后修改单价库不影响历史。
"""

RESOURCE_KIND = {"trial": "machine", "line": "line"}
ENTRY_TYPES = ("trial", "line", "purchase", "sample", "other")
CURRENCIES = ("USD", "VND")


def fmt_money(amount: float, currency: str) -> str:
    """USD: $1,234.56（两位小数）；VND: ₫1,234,568（无小数）。
    Python 侧唯一实现，周报/Excel/打印共用；前端 ui.js 有等价实现，改格式要同步。"""
    amount = amount or 0
    if currency == "USD":
        return f"${amount:,.2f}"
    return f"₫{round(amount):,}"


def material_cost(qty: float, unit_price: float) -> float:
    return round((qty or 0) * (unit_price or 0), 2)


def auto_amount(entry_type: str, resource_rate: float, duration_hours: float,
                labor_count: int, labor_rate: float, materials_total: float) -> float:
    if entry_type in ("trial", "line"):
        machine = (resource_rate or 0) * (duration_hours or 0)
        labor = (labor_count or 0) * (duration_hours or 0) * (labor_rate or 0)
        return round(machine + labor + materials_total, 2)
    if entry_type == "purchase":
        return round(materials_total, 2)
    return 0.0
