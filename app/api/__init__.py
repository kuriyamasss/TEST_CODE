"""API blueprint 注册。

用显式 import（而不是 importlib 动态导入），让 PyInstaller 静态分析能发现所有模块。
新增领域模块时在这里 import 并加入 _BLUEPRINTS。
"""
from . import (entries, export, files, health, notes, print_pages, prices,
               projects, reports, tasks)

_BLUEPRINTS = [
    health.bp,
    projects.bp,
    tasks.bp,
    notes.bp,
    files.bp,
    entries.bp,
    prices.bp,
    export.bp,
    reports.bp,
    print_pages.bp,
]


def register_blueprints(app):
    for bp in _BLUEPRINTS:
        app.register_blueprint(bp)
