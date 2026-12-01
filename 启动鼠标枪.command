#!/bin/bash
set -u
cd -- "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

fail() {
  echo "$1" >&2
  if [[ -t 0 ]]; then read -r -p "按回车关闭窗口…" _; fi
  exit 1
}
usable_node() {
  [[ -x "$1" ]] && "$1" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' 2>/dev/null
}
[[ -f server.js && -f public/index.html ]] || fail "请先完整解压游戏，再双击启动文件。"
runtime=$(command -v node || true)
if ! usable_node "$runtime"; then
  version=v24.22.3
  case "$(uname -m)" in
    arm64) arch=arm64; sha=ff6e17d4874b76d272212b908cc020d6e815fba5a6c7eaaa06add725840307fd ;;
    x86_64) arch=x64; sha=977614af0504c81045e7fd85596dbca0e5f951b96681516dadafedcca8c447f7 ;;
    *) fail "此电脑需要先安装 Node.js 18 或更新版本。" ;;
  esac
  cache="${XDG_CACHE_HOME:-$HOME/Library/Caches}/MouseGun/$version-$arch"
  runtime="$cache/node"
  if ! usable_node "$runtime"; then
    mkdir -p "$cache" || fail "无法写入游戏运行环境缓存。"
    staging=$(mktemp -d "$cache/download.XXXXXX") || fail "无法创建下载目录。"
    cleanup() { rm -f "$staging/node.tgz" "$staging/node"; rmdir "$staging"; }
    trap cleanup EXIT
    package="node-$version-darwin-$arch"
    echo "首次启动，正在从 nodejs.org 下载游戏运行环境…"
    curl -fL --retry 2 --connect-timeout 12 -o "$staging/node.tgz" \
      "https://nodejs.org/download/release/$version/$package.tar.gz" || fail "下载失败。请检查网络后重新双击。"
    digest=$(shasum -a 256 "$staging/node.tgz") || fail "无法校验下载的文件。"
    [[ "${digest%% *}" == "$sha" ]] || fail "文件校验失败，请重新启动以重试。"
    tar -xzf "$staging/node.tgz" -C "$staging" --strip-components 2 "$package/bin/node" || fail "运行环境解压失败。"
    usable_node "$staging/node" || fail "此 macOS 无法运行下载的版本，请安装兼容的 Node.js 18 或更新版本。"
    mv -f "$staging/node" "$runtime" || fail "无法保存游戏运行环境。"
    cleanup
    trap - EXIT
  fi
fi
"$runtime" server.js --open || fail "鼠标枪启动失败，请查看上方提示。"
