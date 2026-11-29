# Improvement backlog

## Before deployment (high priority)
- Authenticate all vehicle mutation endpoints and socket connections; restrict origins and validate camera IDs.
- Replace hardcoded CV login with a dedicated configurable service identity; enforce active-user checks.
- Separate exit detection from payment confirmation; remove or make auto-confirm optional.
- Correct shift attribution and prevent concurrent duplicate active entries with database constraints/transactions.
- Validate positive rates, nonnegative cash, roles and normalized plate formats consistently.
- Move paths, endpoints and GPU settings to environment/configuration; document model provenance and checksum.
- Protect plate logs and snapshots with access control, retention and deletion procedures; avoid sensitive logging.

## Maintainability
Add migrations, automated tests, CI, dependency locking, consistent app versions (desktop package 0.1.0 vs Tauri 1.0.0), structured logging, error handling and backup/restore verification. Consider configurable CPU mode, pagination, explicit pending state and snapshot linkage. Evaluate accuracy and latency before adding optional occupancy or reservation features.
