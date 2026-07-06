from flask import Blueprint, jsonify, request

from ..db import get_db

bp = Blueprint("notes", __name__, url_prefix="/api")


def _note(db, note_id):
    row = db.execute("SELECT * FROM notes WHERE id=?", (note_id,)).fetchone()
    return dict(row) if row else None


@bp.get("/projects/<int:project_id>/notes")
def list_notes(project_id):
    rows = get_db().execute(
        "SELECT id, project_id, title, created_at, updated_at FROM notes "
        "WHERE project_id=? ORDER BY updated_at DESC",
        (project_id,),
    ).fetchall()
    return jsonify([dict(r) for r in rows])


@bp.get("/notes/<int:note_id>")
def get_note(note_id):
    note = _note(get_db(), note_id)
    if not note:
        return jsonify(error="笔记不存在"), 404
    return jsonify(note)


@bp.post("/projects/<int:project_id>/notes")
def create_note(project_id):
    data = request.get_json(force=True)
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify(error="笔记标题不能为空"), 400
    db = get_db()
    if not db.execute("SELECT 1 FROM projects WHERE id=?", (project_id,)).fetchone():
        return jsonify(error="项目不存在"), 404
    cur = db.execute(
        "INSERT INTO notes (project_id, title, content_md) VALUES (?, ?, ?)",
        (project_id, title, data.get("content_md", "")),
    )
    db.commit()
    return jsonify(_note(db, cur.lastrowid)), 201


@bp.patch("/notes/<int:note_id>")
def update_note(note_id):
    db = get_db()
    if not _note(db, note_id):
        return jsonify(error="笔记不存在"), 404
    data = request.get_json(force=True)
    fields, values = [], []
    for col in ("title", "content_md"):
        if col in data:
            fields.append(f"{col}=?")
            values.append(data[col])
    if not fields:
        return jsonify(error="没有可更新的字段"), 400
    db.execute(
        f"UPDATE notes SET {', '.join(fields)}, updated_at=datetime('now','localtime') WHERE id=?",
        (*values, note_id),
    )
    db.commit()
    return jsonify(_note(db, note_id))


@bp.delete("/notes/<int:note_id>")
def delete_note(note_id):
    db = get_db()
    if not _note(db, note_id):
        return jsonify(error="笔记不存在"), 404
    db.execute("DELETE FROM notes WHERE id=?", (note_id,))
    db.commit()
    return "", 204
