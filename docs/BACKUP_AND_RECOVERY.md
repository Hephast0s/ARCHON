# Backup & Disaster Recovery — ARCHON

## 1. Covered State & Artifacts
Every ARCHON snapshot archives:
1. **Primary Database**:
   - SQLite binary database (`data/archon.db` + `.wal`/`.shm` consistency via `sqlite3 .backup` or Node SQLite online backup when available).
   - PostgreSQL logical dump (`pg_dump --format=custom --no-owner`) when `DATABASE_URL` points to PostgreSQL.
2. **Investigation Series & Artifacts**: `investigations/` dossiers, evidence packs, companion lab manifests, and `MASTER_CASE_INDEX.pdf`.
3. **Documentation & Manifest**: `docs/`, backup `manifest.json` (timestamp, hostname, component inventory), and cryptographic integrity file `SHA256SUMS`.

## 2. Running a Backup (`scripts/backup.sh`)
```bash
# Default destination: ./backups/archon-backup-<UTC-TIMESTAMP>.tar.gz
./scripts/backup.sh

# Custom output directory
BACKUP_DIR=/var/backups/archon ./scripts/backup.sh
```
The script verifies non-zero archive creation, records exact artifact sizes and SHA-256 checksums inside the bundle, and exits non-zero if database capture fails.

## 3. Verifying & Restoring (`scripts/restore.sh`)
```bash
# Restore safely into a staging directory or live workspace
./scripts/restore.sh ./backups/archon-backup-20261201T000000Z.tar.gz

# Non-destructive restore verification to a separate target dir
RESTORE_TARGET=/tmp/archon-restore-drill ./scripts/restore.sh ./backups/archon-backup-20261201T000000Z.tar.gz
```
`restore.sh` automatically:
1. Extracts the archive into an isolated temp workspace.
2. Runs `sha256sum -c SHA256SUMS` and aborts immediately on any tampered or corrupted artifact.
3. Restores SQLite (`archon.db`) and/or PostgreSQL (`pg_restore`), `investigations/`, and `docs/`.

## 4. Automated Verification
Executed automatically inside `npm test` via `server/tests/backup_restore.test.ts`:
- Provisions synthetic SQLite state + investigation dossier fixtures.
- Invokes `scripts/backup.sh` cleanly.
- Mutates/corrupts working directory state.
- Runs `scripts/restore.sh` and asserts bit-for-bit restoration of database rows and investigation files.
- Tests checksum tamper detection by corrupting an archived file and asserting restore aborts cleanly.
