@echo off
chcp 65001 >nul
echo ============================================
echo   Muse 音乐 - 手机连接检查
echo ============================================
set ADB=D:\app\Android\platform-tools\adb.exe
echo.
echo [1] adb 版本：
"%ADB%" version
echo.
echo [2] 已连接的设备（要看到一行 device，不能是 unauthorized / offline）：
"%ADB%" devices
echo.
echo [3] 设备型号 / 系统版本：
"%ADB%" shell getprop ro.product.model 2>nul
"%ADB%" shell getprop ro.build.version.release 2>nul
echo.
echo 如果上面第 [2] 步是空的：
echo   - 手机没开「开发者选项 / USB 调试」
echo   - 或没在手机上点「允许 USB 调试」
echo   - 或数据线只能充电，换一根能传数据的线
echo.
pause
