#!/bin/sh
set -eu

if [ "$S3_ACCESS_KEY" = "$MINIO_ROOT_USER" ]; then
  printf 'Application S3_ACCESS_KEY must differ from MINIO_ROOT_USER\n' >&2
  exit 1
fi
if [ "$S3_SECRET_KEY" = "$MINIO_ROOT_PASSWORD" ]; then
  printf 'Application S3_SECRET_KEY must differ from MINIO_ROOT_PASSWORD\n' >&2
  exit 1
fi
if [ "${#MINIO_ROOT_USER}" -lt 3 ] || [ "${#MINIO_ROOT_PASSWORD}" -lt 8 ]; then
  printf 'Silo root credentials must be at least 3 and 8 characters long\n' >&2
  exit 1
fi
if [ "${#S3_ACCESS_KEY}" -lt 3 ] || [ "${#S3_SECRET_KEY}" -lt 8 ]; then
  printf 'Application S3 credentials must be at least 3 and 8 characters long\n' >&2
  exit 1
fi
case "$S3_BUCKET" in
  ""|*[!a-z0-9.-]*)
    printf 'S3_BUCKET must contain only lowercase letters, digits, dots and hyphens\n' >&2
    exit 1
    ;;
esac
if [ "${#S3_BUCKET}" -gt 63 ]; then
  printf 'S3_BUCKET must not exceed 63 characters\n' >&2
  exit 1
fi

attempt=0
until mc alias set messenger http://object-storage:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 60 ]; then
    printf 'Silo did not become available after 120 seconds\n' >&2
    exit 1
  fi
  sleep 2
done

mc mb --ignore-existing "messenger/$S3_BUCKET"
cors_origins=${S3_CORS_ORIGINS:-$S3_CORS_ORIGIN}
if [ -z "$cors_origins" ]; then
  printf 'S3_CORS_ORIGIN or S3_CORS_ORIGINS must be configured\n' >&2
  exit 1
fi

# SILO expects the S3 CORS XML namespace. Build the rules in the current
# shell (not a pipeline subshell) so we can reject empty/invalid input before
# sending a document that would contain zero rules.
printf '%s' "$cors_origins" | tr ',' '\n' | tr -d '\r' > /tmp/messenger-cors-origins.txt
: > /tmp/messenger-cors-rules.xml
rule_count=0
while IFS= read -r origin || [ -n "$origin" ]; do
  origin=$(printf '%s' "$origin" | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
  [ -n "$origin" ] || continue

  case "$origin" in
    http://?*|https://?*) ;;
    *)
      printf 'Invalid S3 CORS origin (expected an http(s) origin): %s\n' "$origin" >&2
      exit 1
      ;;
  esac
  case "$origin" in
    *[!A-Za-z0-9*._:/\[\]-]*)
      printf 'Invalid character in S3 CORS origin: %s\n' "$origin" >&2
      exit 1
      ;;
  esac

  rule_count=$((rule_count + 1))
  if [ "$rule_count" -gt 100 ]; then
    printf 'S3 CORS supports at most 100 origins/rules\n' >&2
    exit 1
  fi

  printf '%s\n' \
    '  <CORSRule>' \
    "    <AllowedOrigin>$origin</AllowedOrigin>" \
    '    <AllowedMethod>GET</AllowedMethod>' \
    '    <AllowedMethod>HEAD</AllowedMethod>' \
    '    <AllowedMethod>PUT</AllowedMethod>' \
    '    <AllowedMethod>POST</AllowedMethod>' \
    '    <AllowedHeader>*</AllowedHeader>' \
    '    <ExposeHeader>ETag</ExposeHeader>' \
    '    <MaxAgeSeconds>3600</MaxAgeSeconds>' \
    '  </CORSRule>' >> /tmp/messenger-cors-rules.xml
done < /tmp/messenger-cors-origins.txt

if [ "$rule_count" -eq 0 ]; then
  printf 'No valid S3 CORS origins were provided; set S3_CORS_ORIGIN or S3_CORS_ORIGINS\n' >&2
  exit 1
fi

{
  printf '%s\n' '<CORSConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">'
  cat /tmp/messenger-cors-rules.xml
  printf '%s\n' '</CORSConfiguration>'
} > /tmp/messenger-cors.xml

mc cors set "messenger/$S3_BUCKET" /tmp/messenger-cors.xml
printf 'Configured S3 CORS for: %s\n' "$cors_origins"

printf '%s\n' \
  '{' \
  '  "Version": "2012-10-17",' \
  '  "Statement": [' \
  '    {' \
  '      "Effect": "Allow",' \
  '      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],' \
  "      \"Resource\": [\"arn:aws:s3:::$S3_BUCKET/*\"]" \
  '    }' \
  '  ]' \
  '}' > /tmp/messenger-policy.json
mc admin policy rm messenger messenger-bucket-access >/dev/null 2>&1 || true
mc admin policy create messenger messenger-bucket-access /tmp/messenger-policy.json
if mc admin user info messenger "$S3_ACCESS_KEY" >/dev/null 2>&1; then
  mc admin user rm messenger "$S3_ACCESS_KEY"
fi
mc admin user add messenger "$S3_ACCESS_KEY" "$S3_SECRET_KEY"
mc admin policy attach messenger messenger-bucket-access --user "$S3_ACCESS_KEY"
mc anonymous set none "messenger/$S3_BUCKET"
