"""应用配置：数据目录解析、打包资源路径。

数据目录策略（便携式优先）：
- 打包后：exe 同级的 data/ 目录；不可写则退到 %APPDATA%\\PMTool
- 开发时：仓库根目录下的 data/
"""
import os
import sys
from pathlib import Path

APP_NAME = "PMTool"
APP_ID = "pmtool"  # /api/health 返回的身份标识，用于单实例检测
PORT_RANGE = range(8765, 8776)

IS_FROZEN = getattr(sys, "frozen", False)


def resource_path(relative: str) -> Path:
    """打包内只读资源（static/templates/migrations）的绝对路径。"""
    if IS_FROZEN:
        base = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
    else:
        base = Path(__file__).resolve().parent.parent
    return base / relative


def _is_writable(directory: Path) -> bool:
    try:
        directory.mkdir(parents=True, exist_ok=True)
        probe = directory / ".write_test"
        probe.write_text("", encoding="utf-8")
        probe.unlink()
        return True
    except OSError:
        return False


def get_data_dir() -> Path:
    if IS_FROZEN:
        portable = Path(sys.executable).resolve().parent / "data"
        if _is_writable(portable):
            return portable
        appdata = Path(os.environ.get("APPDATA", Path.home())) / APP_NAME
        appdata.mkdir(parents=True, exist_ok=True)
        return appdata
    dev = Path(__file__).resolve().parent.parent / "data"
    dev.mkdir(parents=True, exist_ok=True)
    return dev


def get_db_path() -> Path:
    return get_data_dir() / "app.db"


def get_files_dir() -> Path:
    d = get_data_dir() / "files"
    d.mkdir(parents=True, exist_ok=True)
    return d


def get_backups_dir() -> Path:
    d = get_data_dir() / "backups"
    d.mkdir(parents=True, exist_ok=True)
    return d
