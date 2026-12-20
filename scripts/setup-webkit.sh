#!/usr/bin/env bash
# Installs Playwright's WebKit (the engine inside Safari) for the Safari evals (spec 014), without sudo.
# The browser goes in Playwright's normal cache (~/.cache/ms-playwright). Any system libraries it
# needs that this machine lacks are fetched with `apt-get download` (no root), unpacked under
# ~/.cache/portfolio-site/webkit-libs, and copied next to WebKit's own bundled libraries, where its
# launcher looks. Safe to run again.
set -euo pipefail
npx playwright-core install webkit >/dev/null 2>&1 || true # it warns about missing host libraries; fixed below
dir=$(ls -d "$HOME"/.cache/ms-playwright/webkit-*/minibrowser-wpe | sort -V | tail -1)
libs="$HOME/.cache/portfolio-site/webkit-libs"
mkdir -p "$libs/debs" "$libs/root"
for round in 1 2 3; do
  missing=$(for f in "$dir"/bin/* "$dir"/lib/*.so*; do LD_LIBRARY_PATH="$dir/lib:$dir/sys/lib" ldd "$f" 2>/dev/null; done | awk '/not found/ {print $1}' | sort -u)
  [ -z "$missing" ] && break
  pkgs=""
  for so in $missing; do
    pkg=$(apt-file search -l "/$so" 2>/dev/null | head -1 || true)
    [ -z "$pkg" ] && pkg=$(apt-cache search --names-only "^$(echo "$so" | sed -E 's/^lib//; s/\.so\.?([0-9]+).*/\1/; s/-([0-9.]+)$/\1/')" 2>/dev/null | awk '{print $1}' | head -1 || true)
    case "$so" in # names that don't follow the soname -> package pattern
      libevent-2.1.so.7) pkg=$(apt-cache search --names-only '^libevent-2.1-7' | awk '{print $1}' | head -1) ;;
      libmanette-0.2.so.0) pkg=libmanette-0.2-0 ;;
      libhidapi-hidraw.so.0) pkg=libhidapi-hidraw0 ;;
      libavif.so.*) pkg=$(apt-cache search --names-only '^libavif[0-9]+$' | awk '{print $1}' | head -1) ;;
      libyuv.so.0) pkg=libyuv0 ;;
      libgav1.so.*) pkg=$(apt-cache search --names-only '^libgav1-[0-9]+$' | awk '{print $1}' | head -1) ;;
    esac
    [ -n "$pkg" ] && pkgs="$pkgs $pkg" || echo "setup-webkit: no package found for $so" >&2
  done
  (cd "$libs/debs" && apt-get download $pkgs >/dev/null)
  for deb in "$libs"/debs/*.deb; do dpkg-deb -x "$deb" "$libs/root"; done
  cp -a "$libs"/root/usr/lib/x86_64-linux-gnu/*.so* "$dir/sys/lib/"
done
[ -z "${missing:-}" ] && echo "WebKit ready: $dir" || { echo "setup-webkit: still missing: $missing" >&2; exit 1; }
