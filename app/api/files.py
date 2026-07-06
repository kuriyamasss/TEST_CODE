import io
import uuid
import zipfile
from pathlib import Path

from flask import Blueprint, jsonify, request, send_file

from ..config import get_files_dir
from ..db import get_db

bp = Blueprint("files", __name__, url_prefix="/api")


def _file_path(project_id: int, stored_name: str) -> Path:
    return get_files_dir() / str(project_id) / stored_name


@bp.get("/projects/<int:project_id>/files")
def list_files(project_id):
    """项目全部文件（含任务附件），带关联任务标题。"""
    rows = get_db().execute(
        "SELECT f.*, t.title AS task_title FROM files f "
        "LEFT JOIN tasks t ON t.id = f.task_id "
        "WHERE f.project_id=? ORDER BY f.uploaded_at DESC",
        (project_id,),
    ).fetchall()
    return jsonify([dict(r) for r in rows])


@bp.post("/projects/<int:project_id>/files")
def upload_file(project_id):
    db = get_db()
    if not db.execute("SELECT 1 FROM projects WHERE id=?", (project_id,)).fetchone():
        return jsonify(error="项目不存在"), 404
    f = request.files.get("file")
    if not f or not f.filename:
        return jsonify(error="没有收到文件"), 400

    # 可选：挂到某个任务上（任务附件）
    task_id = request.form.get("task_id", type=int)
    if task_id:
        task = db.execute("SELECT project_id FROM tasks WHERE id=?", (task_id,)).fetchone()
        if not task or task["project_id"] != project_id:
            return jsonify(error="任务不存在"), 400

    # 磁盘上永远用 uuid 命名（防中文编码/重名/路径穿越），原名只存数据库
    original_name = Path(f.filename).name
    suffix = Path(original_name).suffix
    stored_name = f"{uuid.uuid4().hex}{suffix}"
    dest = _file_path(project_id, stored_name)
    dest.parent.mkdir(parents=True, exist_ok=True)
    f.save(dest)

    cur = db.execute(
        "INSERT INTO files (project_id, task_id, original_name, stored_name, size_bytes) "
        "VALUES (?, ?, ?, ?, ?)",
        (project_id, task_id, original_name, stored_name, dest.stat().st_size),
    )
    db.commit()
    row = db.execute("SELECT * FROM files WHERE id=?", (cur.lastrowid,)).fetchone()
    return jsonify(dict(row)), 201


@bp.get("/files/<int:file_id>/download")
def download_file(file_id):
    db = get_db()
    row = db.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
    if not row:
        return jsonify(error="文件不存在"), 404
    path = _file_path(row["project_id"], row["stored_name"])
    if not path.exists():
        return jsonify(error="物理文件已丢失"), 410
    return send_file(path, as_attachment=True, download_name=row["original_name"])


@bp.get("/files/<int:file_id>/preview")
def preview_file(file_id):
    """内联预览：不带 attachment 头，让浏览器直接渲染（PDF iframe、图片、文本 fetch 等）。
    mimetype 由 send_file 按 download_name 扩展名推断。"""
    db = get_db()
    row = db.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
    if not row:
        return jsonify(error="文件不存在"), 404
    path = _file_path(row["project_id"], row["stored_name"])
    if not path.exists():
        return jsonify(error="物理文件已丢失"), 410
    return send_file(path, as_attachment=False, download_name=row["original_name"])


@bp.get("/files/zip")
def download_zip():
    """批量下载：?ids=1,2,3 → zip 流。"""
    try:
        ids = [int(x) for x in request.args.get("ids", "").split(",") if x.strip()]
    except ValueError:
        return jsonify(error="参数错误"), 400
    if not ids:
        return jsonify(error="请选择文件"), 400
    db = get_db()
    ph = ",".join("?" * len(ids))
    rows = db.execute(f"SELECT * FROM files WHERE id IN ({ph})", ids).fetchall()
    if not rows:
        return jsonify(error="文件不存在"), 404

    buf = io.BytesIO()
    used_names = set()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for row in rows:
            path = _file_path(row["project_id"], row["stored_name"])
            if not path.exists():
                continue
            name = row["original_name"]
            base, dot, ext = name.rpartition(".")
            n = 1
            while name in used_names:  # 原名重复时加序号
                name = f"{base or ext} ({n}){dot and '.' + ext if base else ''}"
                n += 1
            used_names.add(name)
            zf.write(path, name)
    buf.seek(0)
    return send_file(buf, as_attachment=True, download_name="files.zip",
                     mimetype="application/zip")


@bp.delete("/files/<int:file_id>")
def delete_file(file_id):
    db = get_db()
    row = db.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
    if not row:
        return jsonify(error="文件不存在"), 404
    path = _file_path(row["project_id"], row["stored_name"])
    db.execute("DELETE FROM files WHERE id=?", (file_id,))
    db.commit()
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass  # 文件缺失或被占用（Windows 句柄）都不阻塞删除，孤儿文件无害
    return "", 204
