#!/usr/bin/env bash
# Push to GitHub using the repo-local deploy key (see README).
# Requires: Deploy key added at https://github.com/sunyatas/appweb/settings/keys
#           with "Allow write access" enabled.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export GIT_SSH_COMMAND="ssh -F /dev/null -i ${ROOT}/.github_deploy_key -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
cd "$ROOT"
git remote set-url origin git@github.com:sunyatas/appweb.git
git push -u origin main "$@"
