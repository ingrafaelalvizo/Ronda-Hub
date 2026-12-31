@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo Share games only on a trusted private network. Closing this window ends hosting.
node "infra\play.mjs" --lan
set "status=%ERRORLEVEL%"
popd
if not "%status%"=="0" pause
exit /b %status%
