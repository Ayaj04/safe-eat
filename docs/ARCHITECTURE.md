# Architecture and data lifecycle

```mermaid
flowchart TD
  Phone[Android Expo app] --> Review[Editable label review]
  Phone --> Search[Explicit name search]
  Phone --> Camera[Camera / gallery crop and rotate]
  Camera --> API[Authenticated Express API]
  API --> Vision[Google Vision OCR]
  Vision --> Review
  Search --> API
  API --> OFF[Open Food Facts adapter and bounded cache]
  OFF --> Review
  Review --> Rules[Shared deterministic TypeScript rules]
  Profile[Versioned local profile] --> Rules
  Knowledge[Bundled curated aliases] --> Rules
  Rules --> Vault[Encrypted local history and sync queue]
  Vault --> Sync[UUID idempotent synchronization]
  Sync --> API
  API --> PG[(PostgreSQL)]
  API --> ServerRules[Same rules recompute result]
  PG --> Context[Minimal structured result context]
  Context --> Claude[Claude explanation / questions]
  Claude --> Advisory[Advisory prose + unchanged rule verdict]
```

`src/core` is the single rule and schema implementation, imported by both Metro and the API. There is no LLM safety classifier. Every analysis stores the input, original/corrected text, product snapshot, profile/version, evidence, source, timestamp, dataset/rule version, deterministic explanation and verdict. UI rerenders and history reopening do not create analyses; only explicit analysis actions create UUIDs.

**Offline:** Manual checks use the last cached profile and bundled dataset. Recently fetched products can be reopened; fresh search, OCR and AI chat require a connection. Device history and queues are encrypted using AES-256-GCM, with unique random nonces and a key in Expo SecureStore. Refresh tokens live in SecureStore; access tokens only in memory. Browser preview is intentionally memory-only. Android backups are disabled.

**Sync:** Each queued analysis sends its original UUID, time, profile snapshot and input. The API ignores any supplied verdict and recomputes the result. Identical IDs and payload hashes return the existing analysis; changed payloads or other owners yield 409. Database unique constraints and retry after concurrent insertion enforce uniqueness. Locally deleted records become deletion tombstones until the server acknowledges them. Locally pending records take priority over the 200-item cache bound. Cache clearing explicitly discards pending records.

**Profile edits:** Local edits increment the local version. Sync submits the last server base version; SQL compares it atomically and returns 409 on multi-device conflicts. The UI can reload the server profile and let the user reapply edits. Past analyses retain the exact profile snapshot; any changed snapshot triggers a re-analysis notice. Several offline edits can be consolidated into a single server revision, so version numbers alone are not used to decide equivalence.

**Sessions:** Passwords use salted scrypt and constant-time verification. Access tokens are opaque random 256-bit credentials expiring in 15 minutes; refresh tokens are random 384-bit credentials expiring in 30 days. Only SHA-256 token hashes are stored server-side. Refresh deletes the old session and inserts new credentials in a transaction. Reuse fails. Logout revokes the current session and clears the local vault. Offline logout cannot immediately revoke a server token; the local credential is erased and the server session expires. Sign-in in Settings renews an expired session without deliberately discarding queued checks.

**Deletion:** Account deletion cascades profiles, sessions, analyses and chat. Orphaned product snapshots are removed. Other devices cannot be remotely wiped while offline; sign out or clear local data on those devices. Deleted server analyses can persist in an already-offline cache until its local cache is cleared; the v1 API has no cross-device deletion event feed.

**Provider boundaries:** OFF receives only a submitted query and an identifying User-Agent. OCR receives only image bytes and language hints, with no profile. Claude receives the question, selected restriction names, reviewed ingredients, declaration text, nutrition, provenance and rule evidence. OCR/product text is serialized as untrusted JSON data, never system instructions. Model prose is advisory, schema-checked and filtered; this does not prove semantic safety. The fixed verdict is always rendered separately.

**Deployment boundary:** One API process holds the bounded OFF cache and rate-limit counters. For multiple replicas, add a shared limiter/cache or route all provider traffic through one replica. Do not claim per-IP in-memory limits work globally across a cluster. Configure TLS and a trusted proxy deliberately; the API does not blindly trust forwarded IP headers.
