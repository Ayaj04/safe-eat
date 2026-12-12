# PostgreSQL schema

Migration: `src/api/migrations/001_initial.sql`. `schema_migrations` records applied versions. The migration runner applies a new migration in one transaction; there is no destructive reset command. `db:seed` inserts the bundled curated dataset by version without overwriting prior versions.

```mermaid
erDiagram
  users ||--|| profiles : owns
  users ||--o{ auth_sessions : owns
  users ||--o{ analyses : owns
  users ||--o{ chat_messages : owns
  product_snapshots |o--o{ analyses : referenced_by
  analyses ||--o{ chat_messages : has
```

| Table             | Key fields and ownership                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| users             | UUID PK, unique normalized email, salted password_hash, created_at                                              |
| profiles          | user_id PK/FK cascade, integer version, validated profile JSONB, updated_at                                     |
| auth_sessions     | UUID, user_id FK cascade, unique access_hash / refresh_hash, separate expiries                                  |
| product_snapshots | UUID, external_id, fetched_at, full normalized product JSONB                                                    |
| analyses          | client UUID PK, user_id FK cascade, optional snapshot FK, created_at, payload_hash, full immutable result JSONB |
| chat_messages     | UUID, user_id FK cascade, analysis_id FK cascade, constrained role, text, explanation source, created_at        |
| ingredient_rules  | immutable version PK, dataset JSONB, seeded_at                                                                  |

Input, evidence, profile and version records are embedded in the immutable analysis JSONB to preserve reproducibility. Product snapshots are also retained separately from analyses, so a later OFF edit does not mutate a historical result. Shared schema validation happens before persistence. Indices support user+created_at history, external product+fetched_at lookup, session owner and per-analysis conversation.

All application queries bind parameters. API ownership predicates apply to every user-data operation; cross-user UUID collisions cannot overwrite or disclose results. Deploy with a dedicated application role limited to DML on these tables; use a separate migration role with DDL rights. The Docker Compose password is exclusively a local-development default. Use a secret manager for production database/provider credentials and do not commit environment files.
