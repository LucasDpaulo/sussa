#!/usr/bin/env bash
set -eu
dir=$(dirname -- "$0")
pid=$1
exe=$2
export SUSSA_VERSION=latest SUSSA_FORMAT=deb
if [[ -n ${3:-} ]]; then
  export SUSSA_FORMAT=appimage
  exe=$HOME/.local/bin/sussa
fi
trap 'rm -f -- "$dir/ready" "$dir/install.sh" "$dir/update.sh"; rmdir -- "$dir"' EXIT
touch "$dir/ready"
while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done
if bash "$dir/install.sh"; then
  nohup "$exe" </dev/null >/dev/null 2>&1 &
else
  read -rp 'Falha na atualização. Pressione Enter para fechar.' || true
  exit 1
fi
