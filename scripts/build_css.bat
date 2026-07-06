@echo off
rem 预编译 Tailwind CSS（开发机执行，产物提交 git；公司电脑不需要跑）
rem 前置：scripts\bin\tailwindcss.exe（v3.4.17 standalone，见 README）
cd /d "%~dp0.."
scripts\bin\tailwindcss.exe -c tailwind.config.js -i scripts\tailwind_input.css -o app\static\vendor\tailwind.css --minify
echo done: app\static\vendor\tailwind.css
