# -*- mode: python ; coding: utf-8 -*-
# PyInstaller onedir 构建：python -m PyInstaller pmtool.spec --noconfirm
# 产物在 dist/PMTool/，整个文件夹 zip 后分发；数据存放在 exe 同级 data/ 目录

a = Analysis(
    ['run.py'],
    pathex=[],
    binaries=[],
    datas=[
        ('app/static', 'app/static'),
        ('app/migrations', 'app/migrations'),
        ('app/templates', 'app/templates'),
    ],
    hiddenimports=[
        'openpyxl.cell._writer',  # openpyxl 写模式的已知隐藏依赖
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['tkinter', 'unittest', 'pydoc_data'],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='PMTool',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,           # UPX 压缩易触发杀毒误报，公司电脑环境禁用
    console=True,        # 保留控制台窗口："关闭此窗口即退出程序"
    icon=None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name='PMTool',
)
