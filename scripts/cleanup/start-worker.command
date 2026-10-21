#!/bin/zsh
# User-operated local launcher. No keys or identities belong in this file.
set -euo pipefail
task_script_dir=${0:A:h}
cd "$task_script_dir/../.."
if ! command -v node >/dev/null 2>&1; then
  print -u2 'Node.js is not available in this Terminal. No worker was started.'
  exit 1
fi
print 'Checking the scoped Cleanup queue. No task is claimed by this check.'
node --env-file=apps/web/.env.local scripts/cleanup/run-worker.mjs --check-queue --evaluation
print 'Starting your scoped Cleanup worker. Keep this Terminal open; Ctrl-C stops it.'
print 'Only your previously authorized tasks may run. Existing budget and model gates remain enforced.'
exec node --env-file=apps/web/.env.local scripts/cleanup/run-worker.mjs --run --evaluation
