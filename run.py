"""PMTool 入口。

启动序列：
1. 解析数据目录并执行数据库迁移
2. 探测端口范围内是否已有本应用实例在跑 —— 有则直接打开浏览器并退出（单实例）
3. 否则绑定第一个空闲端口启动 waitress，就绪后自动打开默认浏览器
"""
import json
import socket
import sys
import threading
import time
import urllib.request
import webbrowser

from app import create_app
from app.config import APP_ID, APP_NAME, PORT_RANGE, get_data_dir, get_db_path
from app.db import backup_db, run_migrations

HOST = "127.0.0.1"


def probe_instance(port: int) -> bool:
    """该端口上是否已有本应用实例。"""
    try:
        with urllib.request.urlopen(f"http://{HOST}:{port}/api/health", timeout=0.5) as resp:
            return json.load(resp).get("app") == APP_ID
    except Exception:
        return False


def find_free_port() -> int:
    for port in PORT_RANGE:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex((HOST, port)) != 0:
                return port
    print(f"错误：{PORT_RANGE.start}-{PORT_RANGE.stop - 1} 端口均被占用")
    sys.exit(1)


def open_browser_when_ready(port: int):
    url = f"http://{HOST}:{port}/"
    for _ in range(50):
        if probe_instance(port):
            webbrowser.open(url)
            return
        time.sleep(0.2)
    print(f"服务启动超时，请手动访问 {url}")


def main():
    print(f"{APP_NAME} 正在启动...")
    print(f"数据目录: {get_data_dir()}")
    had_db = get_db_path().exists()
    run_migrations()
    if had_db:
        try:
            backup_db()  # 启动自动备份，保留最近 10 份
        except Exception as e:
            print(f"启动备份失败（不影响使用）: {e}")

    for port in PORT_RANGE:
        if probe_instance(port):
            print(f"检测到已在运行的实例，打开浏览器: http://{HOST}:{port}/")
            webbrowser.open(f"http://{HOST}:{port}/")
            return

    port = find_free_port()
    app = create_app()
    threading.Thread(target=open_browser_when_ready, args=(port,), daemon=True).start()

    print(f"服务地址: http://{HOST}:{port}/")
    print("关闭此窗口即退出程序。")
    from waitress import serve
    serve(app, host=HOST, port=port, threads=8)


if __name__ == "__main__":
    main()
