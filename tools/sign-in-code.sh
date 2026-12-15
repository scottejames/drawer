#!/usr/bin/env bash
# Prints the newest sign-in code emailed to a test address (<name>@<the test mail domain>), for
# agents testing the hosted sandbox. Mail to that domain lands in an S3 bucket (SES receiving) and is
# deleted after 7 days. Needs AWS credentials and DRAWER_TEST_INBOX=<bucket name>.
# Usage: tools/sign-in-code.sh jo.test@<domain> [wait-seconds]
set -euo pipefail
to="$1"; wait="${2:-60}"; bucket="${DRAWER_TEST_INBOX:?Set DRAWER_TEST_INBOX to the test inbox bucket}"
since=$(date -u -d '-10 minutes' +%Y-%m-%dT%H:%M:%S)
for _ in $(seq 1 $((wait / 5))); do
  for key in $(aws s3api list-objects-v2 --bucket "$bucket" --prefix inbox/ \
      --query "reverse(sort_by(Contents[?LastModified>='$since'],&LastModified))[].Key" --output text); do
    [ "$key" = None ] && continue
    mail=$(aws s3 cp "s3://$bucket/$key" - 2>/dev/null)
    if grep -qi "^To:.*$to" <<<"$mail"; then
      grep -oE '\b[0-9]{8}\b' <<<"$mail" | tail -1 && exit 0
    fi
  done
  sleep 5
done
echo "No code for $to in the last 10 minutes" >&2; exit 1
