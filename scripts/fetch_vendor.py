"""一次性脚本：在有网络的机器上下载锁定版本的前端库到 app/static/vendor/。

所有版本号锁死。运行后把 vendor/ 提交进 git，之后完全离线。
注意：tailwind.css 不在此列——它由 scripts/build_css.bat 本地编译生成。
用法: python scripts/fetch_vendor.py
"""
import sys
import urllib.request
from pathlib import Path

VENDOR_DIR = Path(__file__).resolve().parent.parent / "app" / "static" / "vendor"

CDN = "https://cdn.jsdelivr.net/npm"

# (URL, 本地文件名)
FILES = [
    # Vue 3 —— 必须是 vue.global.prod.js 全量构建（含运行时模板编译器），
    # 不能用 vue.runtime.global.prod.js（无编译器，字符串模板会静默白屏）
    (f"{CDN}/vue@3.5.13/dist/vue.global.prod.js", "vue.global.prod.js"),
    (f"{CDN}/vue-router@4.5.0/dist/vue-router.global.prod.js", "vue-router.global.prod.js"),
    # Markdown 渲染 + 消毒
    (f"{CDN}/marked@15.0.4/marked.min.js", "marked.min.js"),
    (f"{CDN}/dompurify@3.2.3/dist/purify.min.js", "purify.min.js"),
    # 日期
    (f"{CDN}/dayjs@1.11.13/dayjs.min.js", "dayjs.min.js"),
    (f"{CDN}/dayjs@1.11.13/locale/zh-cn.js", "dayjs.zh-cn.js"),
    (f"{CDN}/dayjs@1.11.13/locale/vi.js", "dayjs.vi.js"),
    (f"{CDN}/dayjs@1.11.13/plugin/isoWeek.js", "dayjs.isoWeek.js"),
    # 文件预览：Word(.docx) 与 Excel(.xlsx) 解析（前端懒加载，不进 index.html）
    (f"{CDN}/mammoth@1.9.0/mammoth.browser.min.js", "mammoth.browser.min.js"),
    (f"{CDN}/xlsx@0.18.5/dist/xlsx.full.min.js", "xlsx.full.min.js"),
]

# Tailwind standalone CLI（开发机编译 CSS 用，不进 git）
TAILWIND_CLI = ("https://github.com/tailwindlabs/tailwindcss/releases/download/"
                "v3.4.17/tailwindcss-windows-x64.exe")


def main():
    VENDOR_DIR.mkdir(parents=True, exist_ok=True)
    failed = []
    for url, name in FILES:
        dest = VENDOR_DIR / name
        try:
            print(f"下载 {url}")
            with urllib.request.urlopen(url, timeout=30) as resp:
                dest.write_bytes(resp.read())
            print(f"  -> {dest.name} ({dest.stat().st_size:,} bytes)")
        except Exception as e:
            failed.append((url, str(e)))
            print(f"  失败: {e}")

    cli = Path(__file__).resolve().parent / "bin" / "tailwindcss.exe"
    if not cli.exists():
        try:
            print(f"下载 Tailwind CLI {TAILWIND_CLI}")
            cli.parent.mkdir(parents=True, exist_ok=True)
            with urllib.request.urlopen(TAILWIND_CLI, timeout=120) as resp:
                cli.write_bytes(resp.read())
            print(f"  -> {cli}")
        except Exception as e:
            failed.append((TAILWIND_CLI, str(e)))

    if failed:
        print(f"\n{len(failed)} 个文件下载失败:")
        for url, err in failed:
            print(f"  {url}: {err}")
        sys.exit(1)
    print(f"\n完成 -> {VENDOR_DIR}")


if __name__ == "__main__":
    main()
