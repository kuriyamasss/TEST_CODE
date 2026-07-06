from flask import Blueprint, jsonify, request

from ..db import get_db

bp = Blueprint("prices", __name__, url_prefix="/api/prices")

VALID_KINDS = ("machine", "line", "material", "labor")
VALID_CURRENCIES = ("USD", "VND")


def _row(db, item_id):
    r = db.execute("SELECT * FROM price_items WHERE id=?", (item_id,)).fetchone()
    return dict(r) if r else None


@bp.get("")
def list_prices():
    kind = request.args.get("kind")
    include_inactive = request.args.get("all") == "1"
    q = "SELECT * FROM price_items WHERE 1=1"
    args = []
    if kind:
        q += " AND kind=?"
        args.append(kind)
    if not include_inactive:
        q += " AND active=1"
    q += " ORDER BY kind, name"
    rows = get_db().execute(q, args).fetchall()
    return jsonify([dict(r) for r in rows])


@bp.post("")
def create_price():
    data = request.get_json(force=True)
    kind = data.get("kind")
    name = (data.get("name") or "").strip()
    if kind not in VALID_KINDS:
        return jsonify(error="无效的类别"), 400
    if not name:
        return jsonify(error="请输入名称"), 400
    currency = data.get("currency", "VND")
    if currency not in VALID_CURRENCIES:
        return jsonify(error="无效的币种"), 400
    db = get_db()
    cur = db.execute(
        "INSERT INTO price_items (kind, name, unit, unit_price, currency) VALUES (?, ?, ?, ?, ?)",
        (kind, name, data.get("unit", ""), float(data.get("unit_price", 0)), currency),
    )
    db.commit()
    return jsonify(_row(db, cur.lastrowid)), 201


@bp.patch("/<int:item_id>")
def update_price(item_id):
    db = get_db()
    if not _row(db, item_id):
        return jsonify(error="条目不存在"), 404
    data = request.get_json(force=True)
    fields, values = [], []
    if "name" in data:
        fields.append("name=?")
        values.append(data["name"])
    if "unit" in data:
        fields.append("unit=?")
        values.append(data["unit"])
    if "unit_price" in data:
        fields.append("unit_price=?")
        values.append(float(data["unit_price"]))
    if "active" in data:
        fields.append("active=?")
        values.append(1 if data["active"] else 0)
    if "currency" in data:
        if data["currency"] not in VALID_CURRENCIES:
            return jsonify(error="无效的币种"), 400
        fields.append("currency=?")
        values.append(data["currency"])
    if not fields:
        return jsonify(error="没有可更新的字段"), 400
    db.execute(f"UPDATE price_items SET {', '.join(fields)} WHERE id=?", (*values, item_id))
    db.commit()
    return jsonify(_row(db, item_id))


@bp.delete("/<int:item_id>")
def delete_price(item_id):
    db = get_db()
    if not _row(db, item_id):
        return jsonify(error="条目不存在"), 404
    used = db.execute(
        "SELECT 1 FROM cost_entries WHERE resource_id=? OR labor_item_id=? "
        "UNION SELECT 1 FROM entry_materials WHERE material_id=? LIMIT 1",
        (item_id, item_id, item_id),
    ).fetchone()
    if used:
        return jsonify(error="该条目已被单据引用，只能停用不能删除"), 400
    db.execute("DELETE FROM price_items WHERE id=?", (item_id,))
    db.commit()
    return "", 204
