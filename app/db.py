"""SQLite 连接管理与迁移。

- 每个请求一个独立连接（flask.g），waitress 多线程下安全
- WAL + foreign_keys + busy_timeout 在每个连接上启用
- 迁移：migrations/ 下编号 .sql 文件，按 PRAGMA user_version 增量执行
"""
import re
import sqlite3
from pathlib import Path

from flask import g

from .config import get_db_path, resource_path

MIGRATIONS_DIR = "app/migrations"


def _connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path, timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA busy_timeout=5000")
    return conn


def get_db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = _connect(get_db_path())
    return g.db


def close_db(_exc=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def run_migrations(db_path: Path | None = None):
    """启动时调用一次，把数据库升级到最新 user_version。"""
    db_path = db_path or get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = _connect(db_path)
    try:
        current = conn.execute("PRAGMA user_version").fetchone()[0]
        migrations = []
        for f in sorted(resource_path(MIGRATIONS_DIR).glob("*.sql")):
            m = re.match(r"^(\d+)_", f.name)
            if m and int(m.group(1)) > current:
                migrations.append((int(m.group(1)), f))
        for version, path in migrations:
            conn.executescript(path.read_text(encoding="utf-8"))
            conn.execute(f"PRAGMA user_version={version}")
            conn.commit()
    finally:
        conn.close()


def backup_db(keep: int = 10) -> Path:
    """用 sqlite3 backup API 做一致性备份到 <data_dir>/backups/，并清理旧备份。"""
    from datetime import datetime

    from .config import get_backups_dir

    db_path = get_db_path()
    dest = get_backups_dir() / f"app-{datetime.now():%Y%m%d-%H%M%S}.db"
    src = _connect(db_path)
    try:
        target = sqlite3.connect(dest)
        try:
            src.backup(target)
        finally:
            target.close()
    finally:
        src.close()

    backups = sorted(get_backups_dir().glob("app-*.db"))
    for old in backups[:-keep]:
        try:
            old.unlink()
        except OSError:
            pass
    return dest


def init_app(app):
    app.teardown_appcontext(close_db)
