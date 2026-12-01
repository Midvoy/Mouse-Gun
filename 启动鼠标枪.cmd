@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title 鼠标枪
pushd "%~dp0" || exit /b 1
if not exist "server.js" goto missing
if not exist "public\index.html" goto missing
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 18 ? 0 : 1)" >nul 2>&1
if not errorlevel 1 goto system_node

set "NODE_VERSION=v24.22.3"
set "CPU=%PROCESSOR_ARCHITECTURE%"
if defined PROCESSOR_ARCHITEW6432 set "CPU=%PROCESSOR_ARCHITEW6432%"
if /i "%CPU%"=="ARM64" goto arm64
if /i "%CPU%"=="AMD64" goto x64
echo 此电脑需要先安装 Node.js 18 或更新版本。
goto fail

:arm64
set "ARCH=arm64"
set "MOUSEGUN_SHA=172e320db179ce416fc012b96b9917dacfb442beb081de57c4deaed7b5a24644"
goto runtime
:x64
set "ARCH=x64"
set "MOUSEGUN_SHA=86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6"

:runtime
set "CACHE=%LOCALAPPDATA%\MouseGun\%NODE_VERSION%-%ARCH%"
set "NODE_BIN=%CACHE%\node.exe"
if exist "%NODE_BIN%" goto run
if not exist "%CACHE%" mkdir "%CACHE%"
if not exist "%CACHE%" goto fail
set "MOUSEGUN_PART=%CACHE%\download-%RANDOM%-%RANDOM%.tmp"
echo 首次启动，正在从 nodejs.org 下载游戏运行环境…
curl.exe -fL --retry 2 --connect-timeout 12 -o "%MOUSEGUN_PART%" "https://nodejs.org/download/release/%NODE_VERSION%/win-%ARCH%/node.exe"
if errorlevel 1 goto download_failed
powershell.exe -NoProfile -NonInteractive -Command "if ((Get-FileHash -LiteralPath $env:MOUSEGUN_PART -Algorithm SHA256).Hash -ne $env:MOUSEGUN_SHA) { exit 1 }"
if errorlevel 1 goto download_failed
if exist "%NODE_BIN%" goto use_cached
move /y "%MOUSEGUN_PART%" "%NODE_BIN%" >nul
if exist "%NODE_BIN%" goto use_cached
goto download_failed

:use_cached
if exist "%MOUSEGUN_PART%" del /q "%MOUSEGUN_PART%"
goto run
:system_node
set "NODE_BIN=node.exe"
:run
"%NODE_BIN%" server.js --open
if errorlevel 1 goto fail
popd
exit /b 0

:download_failed
if exist "%MOUSEGUN_PART%" del /q "%MOUSEGUN_PART%"
echo 下载或校验失败，请检查网络后重新双击。
goto fail
:missing
echo 请先完整解压游戏，再双击启动文件。
:fail
popd
pause
exit /b 1
