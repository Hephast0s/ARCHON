#!/usr/bin/env bash
set -euo pipefail

ARCHIVE="${1:-}"
DB_PATH="${DATABASE_PATH:-./data/archon.db}"
PG_URL="${DATABASE_URL:-}"
RESTORE_ROOT="${RESTORE_TARGET_ROOT:-.}"

if [[ -z "${ARCHIVE}" || ! -f "${ARCHIVE}" ]]; then
  echo "Usage: $0 <backup-archive.tar.gz>" >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT
tar -xzf "${ARCHIVE}" -C "${TMP_DIR}"

if [[ ! -f "${TMP_DIR}/SHA256SUMS" || ! -d "${TMP_DIR}/payload" ]]; then
  echo "ERROR: Invalid backup archive structure (missing SHA256SUMS or payload)" >&2
  exit 1
fi

# Verify integrity before touching live files
(
  cd "${TMP_DIR}/payload"
  sha256sum -c "${TMP_DIR}/SHA256SUMS" >/dev/null
)

if [[ -f "${TMP_DIR}/payload/archon.db" ]]; then
  mkdir -p "$(dirname "${DB_PATH}")"
  cp "${TMP_DIR}/payload/archon.db" "${DB_PATH}"
  echo "Restored SQLite database to ${DB_PATH}"
fi

if [[ -f "${TMP_DIR}/payload/archon.pg.dump" && -n "${PG_URL}" ]]; then
  if command -v pg_restore >/dev/null 2>&1; then
    pg_restore --clean --if-exists --dbname="${PG_URL}" "${TMP_DIR}/payload/archon.pg.dump"
    echo "Restored PostgreSQL database from pg_dump archive"
  else
    echo "WARNING: pg_restore unavailable; skipped PostgreSQL restore." >&2
  fi
fi

if [[ -d "${TMP_DIR}/payload/investigations" ]]; then
  mkdir -p "${RESTORE_ROOT}/investigations"
  cp -r "${TMP_DIR}/payload/investigations/." "${RESTORE_ROOT}/investigations/"
  echo "Restored investigations dossiers to ${RESTORE_ROOT}/investigations"
fi

if [[ -d "${TMP_DIR}/payload/docs" ]]; then
  mkdir -p "${RESTORE_ROOT}/docs"
  cp -r "${TMP_DIR}/payload/docs/." "${RESTORE_ROOT}/docs/"
  echo "Restored docs to ${RESTORE_ROOT}/docs"
fi

echo "Restore completed and checksums verified cleanly."
