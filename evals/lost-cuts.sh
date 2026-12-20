#!/usr/bin/env bash
# E53 (spec 011): E34 catches each spec-007 speed-up being undone, by name, whatever the machine's speed.
# For each patch in evals/fixtures/lost-cuts/ (fade, shaders, download): copy the site, apply the
# patch, build, run E34. Passes when every patched build fails E34 with its own "lost cut: <name>"
# line and none of the other two. Run after `npm ci` (uses this copy's node_modules).
set -uo pipefail
root=$(pwd)
cuts=(fade shaders download)
bad=0
# Scratch copies go under ~/.cache (or $LOST_CUTS_DIR), not /tmp: three site copies and builds can
# fill a small /tmp (it did during spec 011).
scratch="${LOST_CUTS_DIR:-$HOME/.cache/lost-cuts}"
mkdir -p "$scratch"
work=$(mktemp -d "$scratch/run-XXXXXX")
trap 'rm -rf "$work"' EXIT

for cut in "${cuts[@]}"; do
  dir="$work/$cut"
  mkdir -p "$dir"
  # The site without node_modules, dist or .git, then the real node_modules linked in.
  tar -C "$root" --exclude=./node_modules --exclude=./dist --exclude=./.git -cf - . | tar -C "$dir" -xf -
  ln -s "$root/node_modules" "$dir/node_modules"
  if ! patch -p1 -s -d "$dir" < "$root/evals/fixtures/lost-cuts/$cut.patch"; then
    echo "FAIL $cut: the patch no longer applies; remake it against the current code"; bad=1; continue
  fi
  if ! (cd "$dir" && npm run build >/dev/null 2>&1); then echo "FAIL $cut: the patched site doesn't build"; bad=1; continue; fi
  out=$(cd "$dir" && npm run eval:fast-start 2>&1); code=$?
  others=$(printf '%s\n' "${cuts[@]}" | grep -vx "$cut")
  why=""
  if [ $code -eq 0 ]; then why="E34 passed with the cut undone"
  elif ! grep -q "lost cut: $cut" <<<"$out"; then why="E34 failed, but not with \"lost cut: $cut\""
  elif grep -qE "lost cut: ($(paste -sd'|' <<<"$others"))" <<<"$out"; then why="E34 also blamed another cut"; fi
  if [ -z "$why" ]; then echo "ok   $cut: E34 says \"$(grep -m1 "lost cut: $cut" <<<"$out" | sed 's/^ *//')\""
  else echo "FAIL $cut: $why"; bad=1; printf '%s\n' "$out" | tail -6 | sed 's/^/     | /'; fi
done
exit $bad
