@echo off
setlocal
chcp 65001 >nul
title 내 기록 - 개발 서버 (http://localhost:5183/)

cd /d "%~dp0prototypes\pwa"
if errorlevel 1 (
  echo [오류] prototypes\pwa 폴더를 찾을 수 없습니다.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo 의존성 패키지를 설치합니다...
  call npm install
  if errorlevel 1 (
    echo [오류] npm install에 실패했습니다.
    pause
    exit /b 1
  )
)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5183/' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 (
  echo 이미 개발 서버가 실행 중입니다. 브라우저를 엽니다...
  start "" "http://localhost:5183/"
  timeout /t 2 >nul
  exit /b 0
)

echo.
echo ============================================
echo   내 기록 개발 서버를 시작합니다.
echo   주소: http://localhost:5183/
echo         http://127.0.0.1:5183/
echo   종료하려면 이 창을 닫거나 Ctrl+C를 누르세요.
echo ============================================
echo.

call npx vite --host 0.0.0.0 --port 5183 --strictPort --open
if errorlevel 1 (
  echo.
  echo [안내] 서버가 종료되었거나 실행 중 오류가 발생했습니다.
  pause
)
