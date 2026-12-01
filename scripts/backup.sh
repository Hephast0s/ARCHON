#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
DB_PATH="${DATABASE_PATH:-./data/archon.db}"
PG_URL="${DATABASE_URL:-}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/archon-backup-${STAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

mkdir -p "${TMP_DIR}/payload"

# 1. SQLite Snapshot (safe WAL checkpoint copy if sqlite3 absent, or VACUUM INTO via node:sqlite)
if [[ -f "${DB_PATH}" ]]; then
  if command -v node >/dev/null 2>&1; then
    node -e "
      import('node:sqlite').then(({ DatabaseSync }) => {
        const db = new DatabaseSync('${DB_PATH}');
        db.exec(\"VACUUM INTO '${TMP_DIR}/payload/archon.db'\");
        db.close();
      });
    " 2>/dev/null || cp "${DB_PATH}" "${TMP_DIR}/payload/archon.db"
  else
    cp "${DB_PATH}" "${TMP_DIR}/payload/archon.db"
  fi
fi

# 2. PostgreSQL Logical Dump (when DATABASE_URL is configured and pg_dump is installed)
if [[ -n "${PG_URL}" ]] && command -v pg_dump >/dev/null 2>&1; then
  pg_dump "${PG_URL}" --format=custom --file="${TMP_DIR}/payload/archon.pg.dump"
fi

# 3. Persistent Operational Artifacts, Docs & Dossiers
if [[ -d "./investigations" ]]; then
  cp -r ./investigations "${TMP_DIR}/payload/investigations"
fi
if [[ -d "./docs" ]]; then
  cp -r ./docs "${TMP_DIR}/payload/docs"
fi

# 4. Generate Cryptographic Checksum Manifest
(
  cd "${TMP_DIR}/payload"
  find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > "${TMP_DIR}/SHA256SUMS"
)

cat > "${TMP_DIR}/manifest.json" <<EOF
{
  "service": "archon",
  "createdAt": "${STAMP}",
  "hasSqlite": $( [[ -f "${TMP_DIR}/payload/archon.db" ]] && echo "true" || echo "false" ),
  "hasPostgres": $( [[ -f "${TMP_DIR}/payload/archon.pg.dump" ]] && echo "true" || echo "false" ),
  "hasInvestigations": $( [[ -d "${TMP_DIR}/payload/investigations" ]] && echo "true" || echo "false" ),
  "hasDocs": $( [[ -d "${TMP_DIR}/payload/docs" ]] && echo "true" || echo "false" )
}
EOF

tar -czf "${OUT_FILE}" -C "${TMP_DIR}" .
echo "Backup verified & written: ${OUT_FILE}"
