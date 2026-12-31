@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 and reopen Play.cmd.
  popd
  if "%~1"=="" pause
  exit /b 1
)
node "infra\play.mjs" %*
set "status=%ERRORLEVEL%"
popd
if not "%status%"=="0" if "%~1"=="" pause
exit /b %status%
