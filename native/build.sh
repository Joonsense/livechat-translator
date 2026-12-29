#!/bin/sh
# 화면 구역 읽기 도구를 만든다. 결과: .build/region
set -e
cd "$(dirname "$0")/.."
if [ "$(uname)" != Darwin ]; then echo "맥에서만 만들 수 있습니다." >&2; exit 1; fi
if ! command -v swiftc >/dev/null 2>&1; then echo "swiftc가 없습니다. 터미널에서 xcode-select --install 을 실행한 뒤 다시 하세요." >&2; exit 1; fi
mkdir -p .build
swiftc -O -swift-version 5 native/region.swift -o .build/region.new
mv -f .build/region.new .build/region
echo "만들었습니다: .build/region"
