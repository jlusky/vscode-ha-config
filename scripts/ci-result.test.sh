#!/usr/bin/env bash
# Tests scripts/ci-result.sh with a stand-in for gh that returns canned API output.
#   bash scripts/ci-result.test.sh
set -uo pipefail

script="$(cd "$(dirname "$0")" && pwd)/ci-result.sh"
stub=$(mktemp -d)
trap 'rm -rf "$stub"' EXIT

# The stand-in prints FAKE_JOBS for the jobs listing, and FAKE_ANNOTATIONS for annotations.
# The real gh applies --jq; the canned output is already in that shape.
cat >"$stub/gh" <<'EOF'
#!/usr/bin/env bash
case "$*" in
  *"/jobs"*) printf '%s' "${FAKE_JOBS:-}" ;;
  *"/annotations"*) printf '%s' "${FAKE_ANNOTATIONS:-}" ;;
  *) echo "unexpected gh call: $*" >&2; exit 1 ;;
esac
EOF
chmod +x "$stub/gh"

no_runner=$'The job was not acquired by Runner of type hosted even after multiple attempts\nDue to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.'
linux_ok=$'1\tsuccess\tBuild & Test (ubuntu-latest)'
mac_cancelled=$'2\tcancelled\tBuild & Test (macos-latest)'
mac_failed=$'2\tfailure\tBuild & Test (macos-latest)'
linux_failed=$'1\tfailure\tBuild & Test (ubuntu-latest)'

failures=0
# check <name> <expected exit> <expect warning: yes|no> <event> <results> <changes> <jobs> [annotations]
check() {
  local name=$1 expected=$2 warning=$3
  local output status
  output=$(PATH="$stub:$PATH" EVENT=$4 RESULTS=$5 CHANGES=$6 FAKE_JOBS=$7 FAKE_ANNOTATIONS=${8:-} \
    BUILD_JOB="Build & Test" RUN_ATTEMPT=1 GITHUB_REPOSITORY=owner/repo GITHUB_RUN_ID=1 \
    bash "$script" 2>&1)
  status=$?
  local has_warning=no
  if grep -q "::warning::" <<<"$output"; then
    has_warning=yes
  fi
  if [ "$status" -eq "$expected" ] && [ "$has_warning" = "$warning" ]; then
    echo "ok   - $name"
  else
    echo "FAIL - $name (exit $status, warning $has_warning)"
    sed 's/^/       /' <<<"$output"
    failures=$((failures + 1))
  fi
}

check "all jobs succeeded" 0 no pull_request "success success" success ""
check "docs-only PR skips the build" 0 no pull_request "success skipped" success ""
check "PR: no macOS runner" 0 yes pull_request "success failure" success \
  "$linux_ok"$'\n'"$mac_cancelled" "$no_runner"
check "dev push: no macOS runner" 0 yes push "success cancelled" success \
  "$linux_ok"$'\n'"$mac_cancelled" "$no_runner"
check "release: no macOS runner still fails" 1 no release "success failure" success \
  "$linux_ok"$'\n'"$mac_cancelled" "$no_runner"
check "manual run: no macOS runner still fails" 1 no workflow_dispatch "success failure" success \
  "$linux_ok"$'\n'"$mac_cancelled" "$no_runner"
check "macOS cancelled for another reason" 1 no pull_request "success cancelled" success \
  "$linux_ok"$'\n'"$mac_cancelled" ""
check "macOS ran and failed" 1 no pull_request "success failure" success \
  "$linux_ok"$'\n'"$mac_failed" ""
check "Linux failed, macOS not picked up" 1 no pull_request "success failure" success \
  "$linux_failed"$'\n'"$mac_cancelled" "$no_runner"
check "changes job failed" 1 no pull_request "failure skipped" failure ""
check "no Build & Test jobs found" 1 no pull_request "success failure" success ""

if [ "$failures" -gt 0 ]; then
  echo "$failures failed"
  exit 1
fi
echo "All passed"
