@echo off
chcp 65001 >nul
pushd "%~dp0"
set ELECTRON_RUN_AS_NODE=
if not exist "node_modules\electron\dist\electron.exe" (
  echo 首次使用请先在本目录打开终端执行: npm install
  pause
  exit /b 1
)
start "" "node_modules\electron\dist\electron.exe" .
popd
