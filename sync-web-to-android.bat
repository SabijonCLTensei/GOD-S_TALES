@echo off
setlocal
title GOD'S TALES - Sync Web to Capacitor Android

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "WEB_DIR=%ROOT%\web"
set "WEB_DIST=%WEB_DIR%\dist"
set "CAP_DIR=%ROOT%\capacitor-android"
set "CAP_WWW=%CAP_DIR%\www"

if not defined VITE_API_URL set "VITE_API_URL=https://api.godstales.dpdns.org"

echo ================================================================
echo  GOD'S TALES - Mirror Sync: web/dist/ -^> capacitor-android/www/
echo  VITE_API_URL=%VITE_API_URL%
echo  REMINDER: NEVER edit capacitor-android/www/ directly!
echo ================================================================

echo [1/3] Building web app (React + Vite)...
pushd "%WEB_DIR%"
call npm run build
if errorlevel 1 (
  popd
  echo [ERROR] Web build failed. Sync aborted.
  exit /b 1
)
popd

if not exist "%WEB_DIST%\index.html" (
  echo [ERROR] Missing %WEB_DIST%\index.html after build.
  exit /b 1
)

echo [2/3] Mirroring web/dist/ -^> capacitor-android/www/ (copies new/changed, DELETES extras)...
if not exist "%CAP_WWW%" mkdir "%CAP_WWW%"
robocopy "%WEB_DIST%" "%CAP_WWW%" /MIR /NFL /NDL /NJH /NJS /NC /NS
if errorlevel 8 (
  echo [ERROR] robocopy mirror failed with code %errorlevel%.
  exit /b 1
)

echo [3/3] Syncing Capacitor Android assets...
pushd "%CAP_DIR%"
call npx cap sync android
if errorlevel 1 (
  popd
  echo [ERROR] npx cap sync android failed.
  exit /b 1
)
popd

echo.
echo [DONE] Web synced 1:1 to capacitor-android/www/ and Android assets updated.
echo Always edit web/, then re-run sync-web-to-android.bat.
exit /b 0
