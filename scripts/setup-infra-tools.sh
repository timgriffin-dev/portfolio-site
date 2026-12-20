#!/usr/bin/env bash
# Installs the pinned Terraform and TFLint used by the infra evals (spec 023) into
# ~/.cache/infra-tools, checking each download against the release's SHA-256 sums.
# Safe to run again: a tool already in place is left alone.
set -euo pipefail

TERRAFORM_VERSION=1.17.3
TFLINT_VERSION=0.66.0
DEST="${HOME}/.cache/infra-tools"

case "$(uname -s)" in Linux) os=linux ;; Darwin) os=darwin ;; *) echo "unsupported OS: $(uname -s)" >&2; exit 1 ;; esac
case "$(uname -m)" in x86_64|amd64) arch=amd64 ;; arm64|aarch64) arch=arm64 ;; *) echo "unsupported CPU: $(uname -m)" >&2; exit 1 ;; esac

sha() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }

fetch() { # name version zip-url sums-url zip-name
  local dir="${DEST}/$1-$2"
  [[ -x "${dir}/$1" ]] && return 0
  local work; work="$(mktemp -d "${DEST}/.dl-XXXXXX")"
  curl -fsSL -o "${work}/$5" "$3"
  curl -fsSL -o "${work}/sums" "$4"
  local want; want="$(grep " $5\$" "${work}/sums" | cut -d' ' -f1)"
  [[ -n "${want}" && "$(sha "${work}/$5")" == "${want}" ]] || { echo "checksum mismatch for $5" >&2; rm -rf "${work}"; exit 1; }
  mkdir -p "${dir}"
  unzip -oq "${work}/$5" -d "${dir}"
  rm -rf "${work}"
}

mkdir -p "${DEST}"
tf_zip="terraform_${TERRAFORM_VERSION}_${os}_${arch}.zip"
fetch terraform "${TERRAFORM_VERSION}" \
  "https://releases.hashicorp.com/terraform/${TERRAFORM_VERSION}/${tf_zip}" \
  "https://releases.hashicorp.com/terraform/${TERRAFORM_VERSION}/terraform_${TERRAFORM_VERSION}_SHA256SUMS" "${tf_zip}"
tl_zip="tflint_${os}_${arch}.zip"
fetch tflint "${TFLINT_VERSION}" \
  "https://github.com/terraform-linters/tflint/releases/download/v${TFLINT_VERSION}/${tl_zip}" \
  "https://github.com/terraform-linters/tflint/releases/download/v${TFLINT_VERSION}/checksums.txt" "${tl_zip}"
echo "${DEST}/terraform-${TERRAFORM_VERSION}/terraform"
echo "${DEST}/tflint-${TFLINT_VERSION}/tflint"
