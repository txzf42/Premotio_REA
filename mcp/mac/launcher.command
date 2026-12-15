#!/bin/zsh
set -eu
umask 077
cd "${0:A:h}/payload"
unset NODE_OPTIONS NODE_PATH
if ! /usr/bin/codesign --verify --strict --all-architectures -R='anchor apple generic and certificate leaf[subject.OU] = "HX7739G8FX"' ./node; then
  echo "无法验证随包运行环境的签名。请重新获取完整安装包。"
  exit 1
fi
exec ./node ./setup.mjs __ACTION__
