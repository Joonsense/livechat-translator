#!/bin/zsh
# 더블클릭하면 라이브 채팅을 켜고 브라우저를 연다. 하는 일은 tools/launch.mjs 에 있다.
cd "${0:A:h}" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin"
hold() { [[ -t 0 ]] && read -r "?엔터를 누르면 끝납니다. "; exit 1; }
if ! command -v node >/dev/null 2>&1; then
  echo "Node가 없습니다. https://nodejs.org 에서 LTS 버전을 받아 설치한 뒤 다시 더블클릭하세요."
  hold
fi
if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)'; then
  echo "Node가 오래됐습니다($(node --version)). https://nodejs.org 에서 LTS 버전을 받아 설치한 뒤 다시 더블클릭하세요."
  hold
fi
node tools/launch.mjs || hold
