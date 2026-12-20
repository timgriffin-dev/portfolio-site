#!/usr/bin/env bash
# Installs the pinned gitleaks and trufflehog that scripts/publish.mjs scans with (spec 026)
# into ~/.cache/scan-tools/bin. Each archive is checked against the SHA-256 pinned below
# (GitHub's own digest of the release asset) before anything is unpacked.
# Safe to run again: a tool already in place at the pinned version is left alone.
set -euo pipefail

GITLEAKS_VERSION=8.30.1
TRUFFLEHOG_VERSION=3.100.1
DEST="${HOME}/.cache/scan-tools"

case "$(uname -s)" in Linux) os=linux ;; Darwin) os=darwin ;; *) echo "unsupported OS: $(uname -s)" >&2; exit 1 ;; esac
case "$(uname -m)" in x86_64|amd64) arch=amd64 ;; arm64|aarch64) arch=arm64 ;; *) echo "unsupported CPU: $(uname -m)" >&2; exit 1 ;; esac

# Pinned digests, from the GitHub API's `digest` for each release asset.
sum() {
  case "$1" in
    gitleaks_8.30.1_linux_x64.tar.gz) echo 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
    gitleaks_8.30.1_linux_arm64.tar.gz) echo e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
    gitleaks_8.30.1_darwin_x64.tar.gz) echo dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
    gitleaks_8.30.1_darwin_arm64.tar.gz) echo b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
    trufflehog_3.100.1_linux_amd64.tar.gz) echo b2460688116f29ce33f1afe16d14fef3fa3db928e74ba55a6c9fed392c60ad69 ;;
    trufflehog_3.100.1_linux_arm64.tar.gz) echo 017b4f2124199c164579caff85c07839be1c79f6e5908b0f1dd3bccc775c6452 ;;
    trufflehog_3.100.1_darwin_amd64.tar.gz) echo 928cb350c72861077e1e05cca1570513418c54ad22a4fd61141f9fc97634c62f ;;
    trufflehog_3.100.1_darwin_arm64.tar.gz) echo baf7600403c029adcaabbc7efd262c5e26b7c654fb88d7334eb56682aaa2f000 ;;
    *) echo "no pinned digest for $1" >&2; return 1 ;;
  esac
}

sha() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }

fetch() { # name version url archive
  local dir="${DEST}/$1-$2"
  if [[ ! -x "${dir}/$1" ]]; then
    local want work
    want="$(sum "$4")"
    work="$(mktemp -d "${DEST}/.dl-XXXXXX")"
    curl -fsSL -o "${work}/$4" "$3"
    [[ "$(sha "${work}/$4")" == "${want}" ]] || { echo "checksum mismatch for $4" >&2; rm -rf "${work}"; exit 1; }
    mkdir -p "${dir}"
    tar -xzf "${work}/$4" -C "${dir}" "$1"
    rm -rf "${work}"
  fi
  ln -sfn "${dir}/$1" "${DEST}/bin/$1"
}

mkdir -p "${DEST}/bin"
gl_arch=$([[ "${arch}" == amd64 ]] && echo x64 || echo arm64)
gl="gitleaks_${GITLEAKS_VERSION}_${os}_${gl_arch}.tar.gz"
fetch gitleaks "${GITLEAKS_VERSION}" "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/${gl}" "${gl}"
th="trufflehog_${TRUFFLEHOG_VERSION}_${os}_${arch}.tar.gz"
fetch trufflehog "${TRUFFLEHOG_VERSION}" "https://github.com/trufflesecurity/trufflehog/releases/download/v${TRUFFLEHOG_VERSION}/${th}" "${th}"
echo "${DEST}/bin"
