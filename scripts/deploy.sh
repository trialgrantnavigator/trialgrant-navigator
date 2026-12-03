#!/usr/bin/env bash
# Deploy main to production, stopping at the first failed step.
#
# Run as a script (bash scripts/deploy.sh hosting|functions|all), never as
# pasted lines: in Claude Code's shell `set -e` is ignored, which let a
# failed checkout (2026-10-08) and a failed typecheck (2026-10-09) slip
# through to a deploy. Here bash enforces it.
set -euo pipefail
cd "$(dirname "$0")/.."

what="${1:-hosting}"
case "$what" in
  hosting) targets="hosting" ;;
  functions) targets="functions,firestore:rules" ;;
  all) targets="functions,hosting,firestore:rules" ;;
  *) echo "usage: bash scripts/deploy.sh hosting|functions|all"; exit 1 ;;
esac

branch="$(git branch --show-current)"
[ "$branch" = "main" ] || { echo "Not on main (on $branch)."; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Uncommitted changes."; exit 1; }

echo "1/6 typecheck";  npx tsc --noEmit; (cd functions && npx tsc --noEmit)
echo "2/6 tests";      npm test --silent > /tmp/tgn-test.log 2>&1 || { tail -30 /tmp/tgn-test.log; exit 1; }
grep -E "Tests " /tmp/tgn-test.log
echo "3/6 build";      npm run build > /tmp/tgn-build.log 2>&1 || { tail -30 /tmp/tgn-build.log; exit 1; }
echo "4/6 deploy $targets"; npx firebase deploy --only "$targets"
echo "5/6 push";       git push -q origin main
echo "6/6 verify served bundle"
if [[ "$targets" == *hosting* ]]; then
  sleep 15
  for d in https://trialgrantnavigator.org https://www.trialgrantnavigator.org https://trialgrant-navigator.web.app; do
    js="$(curl -s "$d/?nc=$RANDOM" | grep -oE '/assets/index-[^"]+\.js' | head -1)"
    [ -n "$js" ] || { echo "$d: no bundle found"; exit 1; }
    curl -s "$d$js" | cmp -s - "dist$js" || { echo "$d serves something other than dist$js"; exit 1; }
    echo "  $d matches dist$js"
  done
fi
echo "Deployed $(git log --oneline -1)"
