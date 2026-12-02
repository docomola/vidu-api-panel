@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo   正在启动 Vidu API 调试台...
echo.
start "" /min cmd /c "timeout /t 2 >nul & start http://127.0.0.1:8931"
python server.py
if errorlevel 1 (
  echo.
  echo   启动失败：请确认已安装 Python 3，并可用 python 命令调用。
  echo   也可手动执行：python server.py
  pause
)
