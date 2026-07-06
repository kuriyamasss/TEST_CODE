from flask import Blueprint, jsonify, request

from ..db import get_db
from ..services import entry_calc

bp = Blueprint("entries", __name__, url_prefix="/api")


def _serialize(db, rows):
    """批量挂 materials，防 N+1。"""
    entries = [dict(r) for r in rows]
    if not entries:
        return entries
    ids = [e["id"] for e in entries]
    ph = ",".join("?" * len(ids))
    mats = {}
    for m in db.execute(
        f"SELECT * FROM entry_materials WHERE entry_id IN ({ph}) ORDER BY id", ids
    ).fetchall():
        mats.setdefault(m["entry_id"], []).append(dict(m))
    for e in entries:
        e["materials"] = mats.get(e["id"], [])
    return entries


def _entry(db, entry_id):
    row = db.execute("SELECT * FROM cost_entries WHERE id=?", (entry_id,)).fetchone()
    return _serialize(db, [row])[0] if row else None


def _snapshot_price(db, item_id):
    if not item_id:
        return None
    return db.execute("SELECT * FROM price_items WHERE id=?", (item_id,)).fetchone()


def _build_fields(db, data, entry_type):
    """解析请求 → 快照字段 + 材料明细行 + 自动金额。返回 (fields, materials, error)。"""
    if entry_type not in entry_calc.ENTRY_TYPES:
        return None, None, "无效的单据类型"
    if not data.get("entry_date"):
        return None, None, "请填写日期"
    currency = data.get("currency", "VND")
    if currency not in entry_calc.CURRENCIES:
        return None, None, "无效的币种"

    def currency_mismatch(item, label):
        """单据内限制同币种：引用条目的币种必须等于单据币种。"""
        if item and item["currency"] != currency:
            return f"{label}「{item['name']}」是 {item['currency']} 条目，与单据币种 {currency} 不符"
        return None

    resource = _snapshot_price(db, data.get("resource_id")) if entry_type in ("trial", "line") else None
    if entry_type in ("trial", "line") and data.get("resource_id") and not resource:
        return None, None, "机台/线体不存在"
    err = currency_mismatch(resource, "机台/线体")
    if err:
        return None, None, err
    labor = _snapshot_price(db, data.get("labor_item_id")) if entry_type in ("trial", "line") else None
    err = currency_mismatch(labor, "工种")
    if err:
        return None, None, err

    materials = []
    materials_total = 0.0
    if entry_type in ("trial", "line", "purchase"):
        for m in data.get("materials", []):
            item = _snapshot_price(db, m.get("material_id"))
            err = currency_mismatch(item, "原料")
            if err:
                return None, None, err
            name = (m.get("material_name") or (item["name"] if item else "")).strip()
            if not name:
                continue
            qty = float(m.get("qty", 0))
            unit_price = float(m["unit_price"]) if "unit_price" in m else (item["unit_price"] if item else 0)
            unit = m.get("unit") or (item["unit"] if item else "")
            cost = entry_calc.material_cost(qty, unit_price)
            materials.append({
                "material_id": item["id"] if item else None,
                "material_name": name, "qty": qty, "unit": unit,
                "unit_price": unit_price, "cost": cost,
            })
            materials_total += cost

    fields = {
        "entry_type": entry_type,
        "entry_date": data["entry_date"],
        "currency": currency,
        "resource_id": resource["id"] if resource else None,
        "resource_name": resource["name"] if resource else "",
        "resource_rate": resource["unit_price"] if resource else 0,
        "duration_hours": float(data.get("duration_hours", 0)),
        "labor_count": int(data.get("labor_count", 0)),
        "labor_item_id": labor["id"] if labor else None,
        "labor_rate": labor["unit_price"] if labor else 0,
        "sample_category": data.get("sample_category", ""),
        "sample_qty": float(data.get("sample_qty", 0)),
        "sample_target": data.get("sample_target", ""),
        "description": data.get("description", ""),
    }
    fields["amount_auto"] = entry_calc.auto_amount(
        entry_type, fields["resource_rate"], fields["duration_hours"],
        fields["labor_count"], fields["labor_rate"], materials_total,
    )
    # 金额：请求显式给 amount 且与自动值不同 → 手改；否则用自动值
    if "amount" in data and data["amount"] is not None and float(data["amount"]) != fields["amount_auto"]:
        fields["amount"] = round(float(data["amount"]), 2)
        fields["amount_overridden"] = 1
    else:
        fields["amount"] = fields["amount_auto"]
        fields["amount_overridden"] = 0
    return fields, materials, None


def _write_materials(db, entry_id, materials):
    db.execute("DELETE FROM entry_materials WHERE entry_id=?", (entry_id,))
    for m in materials:
        db.execute(
            "INSERT INTO entry_materials (entry_id, material_id, material_name, qty, unit, unit_price, cost) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (entry_id, m["material_id"], m["material_name"], m["qty"], m["unit"],
             m["unit_price"], m["cost"]),
        )


@bp.get("/projects/<int:project_id>/entries")
def list_entries(project_id):
    q = "SELECT * FROM cost_entries WHERE project_id=?"
    args = [project_id]
    if request.args.get("type"):
        q += " AND entry_type=?"
        args.append(request.args["type"])
    if request.args.get("from"):
        q += " AND entry_date >= ?"
        args.append(request.args["from"])
    if request.args.get("to"):
        q += " AND entry_date <= ?"
        args.append(request.args["to"])
    q += " ORDER BY entry_date DESC, id DESC"
    db = get_db()
    return jsonify(_serialize(db, db.execute(q, args).fetchall()))


@bp.post("/projects/<int:project_id>/entries")
def create_entry(project_id):
    data = request.get_json(force=True)
    db = get_db()
    if not db.execute("SELECT 1 FROM projects WHERE id=?", (project_id,)).fetchone():
        return jsonify(error="项目不存在"), 404
    fields, materials, err = _build_fields(db, data, data.get("entry_type"))
    if err:
        return jsonify(error=err), 400
    cols = ", ".join(fields.keys())
    ph = ", ".join("?" * len(fields))
    cur = db.execute(
        f"INSERT INTO cost_entries (project_id, {cols}) VALUES (?, {ph})",
        (project_id, *fields.values()),
    )
    _write_materials(db, cur.lastrowid, materials)
    db.commit()
    return jsonify(_entry(db, cur.lastrowid)), 201


@bp.patch("/entries/<int:entry_id>")
def update_entry(entry_id):
    db = get_db()
    old = db.execute("SELECT * FROM cost_entries WHERE id=?", (entry_id,)).fetchone()
    if not old:
        return jsonify(error="单据不存在"), 404
    data = request.get_json(force=True)
    fields, materials, err = _build_fields(db, data, data.get("entry_type", old["entry_type"]))
    if err:
        return jsonify(error=err), 400
    sets = ", ".join(f"{k}=?" for k in fields)
    db.execute(f"UPDATE cost_entries SET {sets} WHERE id=?", (*fields.values(), entry_id))
    _write_materials(db, entry_id, materials)
    db.commit()
    return jsonify(_entry(db, entry_id))


@bp.delete("/entries/<int:entry_id>")
def delete_entry(entry_id):
    db = get_db()
    if not db.execute("SELECT 1 FROM cost_entries WHERE id=?", (entry_id,)).fetchone():
        return jsonify(error="单据不存在"), 404
    db.execute("DELETE FROM cost_entries WHERE id=?", (entry_id,))
    db.commit()
    return "", 204


@bp.get("/projects/<int:project_id>/costs/summary")
def summary(project_id):
    db = get_db()
    if not db.execute("SELECT 1 FROM projects WHERE id=?", (project_id,)).fetchone():
        return jsonify(error="项目不存在"), 404
    q = ("SELECT entry_type, currency, COUNT(*) AS count, ROUND(SUM(amount), 2) AS amount "
         "FROM cost_entries WHERE project_id=?")
    args = [project_id]
    if request.args.get("from"):
        q += " AND entry_date >= ?"
        args.append(request.args["from"])
    if request.args.get("to"):
        q += " AND entry_date <= ?"
        args.append(request.args["to"])
    q += " GROUP BY entry_type, currency"
    # 分币种小计，不做汇率折算
    agg = {t: {"entry_type": t, "count": 0, "usd": 0, "vnd": 0} for t in entry_calc.ENTRY_TYPES}
    for r in db.execute(q, args).fetchall():
        row = agg.get(r["entry_type"])
        if not row:
            continue
        row["count"] += r["count"]
        row["usd" if r["currency"] == "USD" else "vnd"] += r["amount"] or 0
    by_type = [
        {**row, "usd": round(row["usd"], 2), "vnd": round(row["vnd"], 2)}
        for row in agg.values()
    ]
    return jsonify(
        by_type=by_type,
        totals={
            "usd": round(sum(r["usd"] for r in by_type), 2),
            "vnd": round(sum(r["vnd"] for r in by_type), 2),
        },
    )
