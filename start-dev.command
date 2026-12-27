#!/bin/bash
# 맥용 개발 서버 실행 파일. Finder에서 두 번 누르거나 터미널에서 ./start-dev.command로 연다.
url="http://localhost:5183/"

cd "$(dirname "$0")/prototypes/pwa" || exit 1

if ! command -v npm >/dev/null; then
  echo "[오류] Node.js가 없습니다. https://nodejs.org 에서 설치한 뒤 다시 실행하세요."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "의존성 패키지를 설치합니다..."
  npm install || { echo "[오류] npm install에 실패했습니다."; exit 1; }
fi

if curl -fs -m 1 -o /dev/null "$url"; then
  echo "이미 개발 서버가 실행 중입니다. 브라우저를 엽니다..."
  open "$url"
  exit 0
fi

echo "내 기록 개발 서버를 시작합니다: $url (종료: Ctrl+C)"
exec npx vite --host 0.0.0.0 --port 5183 --strictPort --open
