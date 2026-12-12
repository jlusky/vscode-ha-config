#!/usr/bin/env bash
# The "Extension result" check: passes only if every job it depends on succeeded or was
# skipped (docs-only PR). The one exception is for pull requests and dev pushes: a macOS
# Build & Test job that GitHub cancelled because no hosted runner picked it up passes with a
# warning, so a full macOS queue doesn't block merging. Releases still need every job to pass.
#
# Environment (set by the workflow):
#   RESULTS        the results of the jobs it depends on, space-separated
#   CHANGES        the result of the changes job
#   BUILD_JOB      the Build & Test job's name, without the matrix suffix
#   EVENT          the event that started the run (GITHUB_EVENT_NAME)
#   RUN_ATTEMPT    the run attempt (github.run_attempt)
#   GITHUB_REPOSITORY, GITHUB_RUN_ID, GH_TOKEN
#
# scripts/ci-result.test.sh tests it with a stand-in for gh.
set -euo pipefail

echo "Job results: $RESULTS"

ok=true
for result in $RESULTS; do
  case "$result" in
    success | skipped) ;;
    *) ok=false ;;
  esac
done
if [ "$ok" = true ]; then
  exit 0
fi

fail() {
  echo "${1:-A required job did not succeed}"
  exit 1
}

case "$EVENT" in
  pull_request | push) ;;
  *) fail ;;
esac

if [ "$CHANGES" != "success" ]; then
  fail
fi

# Each Build & Test job of this attempt, as "id<TAB>conclusion<TAB>name". Jobs kept from an
# earlier attempt are listed too.
jobs=$(gh api --paginate \
  "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$RUN_ATTEMPT/jobs" \
  --jq ".jobs[] | select(.name | startswith(\"$BUILD_JOB (\")) | \"\(.id)\t\(.conclusion)\t\(.name)\"")
if [ -z "$jobs" ]; then
  fail "No '$BUILD_JOB' jobs found in this run; check BUILD_JOB matches the job's name"
fi

while IFS=$'\t' read -r id conclusion name; do
  if [ "$conclusion" = "success" ]; then
    continue
  fi
  case "$name" in
    *macos*)
      if [ "$conclusion" = "cancelled" ]; then
        # GitHub's annotation reads "The job was not acquired by Runner of type hosted even
        # after multiple attempts". The wording isn't documented, so it's shown either way.
        messages=$(gh api "repos/$GITHUB_REPOSITORY/check-runs/$id/annotations" --jq '.[].message')
        printf '%s annotations:\n%s\n' "$name" "${messages:-(none)}"
        if grep -qi "not acquired by runner" <<<"$messages"; then
          echo "::warning::No macOS runner picked up '$name', so it didn't run. Only the other platforms were tested."
          continue
        fi
      fi
      ;;
  esac
  fail "$name: $conclusion"
done <<<"$jobs"
