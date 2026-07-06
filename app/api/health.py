from flask import Blueprint, jsonify

from ..config import APP_ID, get_data_dir
from ..db import backup_db

bp = Blueprint("health", __name__, url_prefix="/api")


@bp.get("/health")
def health():
    return jsonify(app=APP_ID, status="ok", data_dir=str(get_data_dir()))


@bp.post("/backup")
def manual_backup():
    dest = backup_db()
    return jsonify(path=str(dest))
