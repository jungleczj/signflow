#!/usr/bin/env bash

set -euo pipefail

readonly REQUIRED_INPUTS=(
  G2_ALPHA_SESSION_COOKIE
  G2_BETA_SESSION_COOKIE
  G2_CONFIRMED_CONVERSION_PAYLOAD
  G2_CONVERSION_IDEMPOTENCY_KEY
  G2_RELATED_OPPORTUNITY_ID
  G2_PROJECT_VERSION
  G2_MANUAL_CREATE_PAYLOAD
  G2_MANUAL_IDEMPOTENCY_KEY
  G2_WORKFLOW_PROJECT_ID
  G2_WORKFLOW_PROJECT_VERSION
  G2_WORKFLOW_IDEMPOTENCY_PREFIX
  G2_SURVEY_MEASUREMENT_REFERENCE
  G2_SURVEY_CONDITIONS
  G2_CONCEPT_NAME
  G2_PROPOSAL_PRICE_CENTS
  G2_MAP_ASSET_FILE
  G2_MAP_ASSET_MIME
  G2_MAP_ASSET_CREATE_PAYLOAD
  G2_MAP_ASSET_IDEMPOTENCY_KEY
)

clear_sensitive_environment() {
  unset RUN_G2_REAL G2_REAL_GATE_CONFIRMATION
  for name in "${REQUIRED_INPUTS[@]}"; do
    unset "$name"
  done
}

trap clear_sensitive_environment EXIT HUP INT TERM

prompt_if_missing() {
  local name="$1"
  local current="${!name:-}"
  local value
  if [[ -n "$current" ]]; then
    export "$name"
    return
  fi
  if [[ ! -t 0 ]]; then
    printf '%s is required; rerun interactively or provide it in the current process environment.\n' "$name" >&2
    exit 2
  fi
  printf 'Enter %s (input hidden): ' "$name" >&2
  IFS= read -r -s value
  printf '\n' >&2
  if [[ -z "$value" ]]; then
    printf '%s is required.\n' "$name" >&2
    exit 2
  fi
  printf -v "$name" '%s' "$value"
  export "$name"
}

printf '%s\n' \
  'SignFlow G2 real gate will create/replay real Project commands and upload one authorized floor plan.' \
  'No entered value is written to disk or echoed by this runner.'

prompt_if_missing G2_REAL_GATE_CONFIRMATION
if [[ "$G2_REAL_GATE_CONFIRMATION" != "I_AM_THE_PRODUCT_OWNER" ]]; then
  printf 'G2_REAL_GATE_CONFIRMATION must equal I_AM_THE_PRODUCT_OWNER.\n' >&2
  exit 2
fi

for name in "${REQUIRED_INPUTS[@]}"; do
  prompt_if_missing "$name"
done

case "$G2_MAP_ASSET_MIME" in
  image/png|image/jpeg|image/webp) ;;
  *)
    printf 'G2_MAP_ASSET_MIME must be image/png, image/jpeg, or image/webp.\n' >&2
    exit 2
    ;;
esac

if [[ ! -f "$G2_MAP_ASSET_FILE" ]]; then
  printf 'G2_MAP_ASSET_FILE must point to one existing authorized file.\n' >&2
  exit 2
fi

readonly map_asset_bytes="$(wc -c < "$G2_MAP_ASSET_FILE" | tr -d ' ')"
if [[ "$map_asset_bytes" -le 0 || "$map_asset_bytes" -gt 6291456 ]]; then
  printf 'G2_MAP_ASSET_FILE must be non-empty and no larger than 6291456 bytes.\n' >&2
  exit 2
fi

for name in G2_PROJECT_VERSION G2_WORKFLOW_PROJECT_VERSION G2_PROPOSAL_PRICE_CENTS; do
  value="${!name}"
  if [[ ! "$value" =~ ^[1-9][0-9]*$ ]]; then
    printf '%s must be a positive integer.\n' "$name" >&2
    exit 2
  fi
done

node -e '
for (const name of process.argv.slice(1)) {
  try {
    const parsed = JSON.parse(process.env[name]);
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error();
  } catch {
    console.error(`${name} must contain one valid JSON object.`);
    process.exit(2);
  }
}
' \
  G2_CONFIRMED_CONVERSION_PAYLOAD \
  G2_MANUAL_CREATE_PAYLOAD \
  G2_MAP_ASSET_CREATE_PAYLOAD

export RUN_G2_REAL=I_AM_THE_PRODUCT_OWNER
export E2E_BASE_URL="${E2E_BASE_URL:-http://127.0.0.1:3018}"
if [[ -z "${PLAYWRIGHT_EXECUTABLE_PATH:-}" && -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ]]; then
  export PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
fi

pnpm exec playwright test tests/e2e/g2-project-workflows.spec.ts \
  --grep G2-CLOUD \
  --workers=1

printf 'G2 real behavior gate finished; inspect only the redacted Playwright aggregate attachments.\n'
