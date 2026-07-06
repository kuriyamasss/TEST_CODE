import pytest

import app.db as db_module
from app import create_app
from app.db import run_migrations


@pytest.fixture
def client(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setattr(db_module, "get_db_path", lambda: db_path)

    def files_dir():
        d = tmp_path / "files"
        d.mkdir(exist_ok=True)
        return d
    monkeypatch.setattr("app.api.files.get_files_dir", files_dir)

    run_migrations(db_path)
    flask_app = create_app()
    flask_app.testing = True
    with flask_app.test_client() as c:
        yield c
