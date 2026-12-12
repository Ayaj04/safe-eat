# Repository audit and execution plan

Audited the authenticated Git checkout at `cce805a` on 2026-12-12. The public GitHub API returned 404, but the installed Git credential manager successfully accessed the repository. Branch: `feat/safeeat-v1`.

Existing files: README with project scope/team/guide and `.gitkeep` in deployment, docs, presentation, references, reports, screenshots, src, tests. No manifests, application, database, migrations, secrets, tests, or AGENTS.md. No working behavior or data to migrate. Preserve the academic folders and team attribution. README's barcode feature conflicts with the development prompt; camera barcodes are deferred to v2.

Implementation slices, corresponding to the proposed six weekly review milestones:

1. npm workspaces; Express/PostgreSQL schema; password/session authentication and versioned profile.
2. Shared TypeScript rules and curated dataset; offline profile/input/history and deterministic evidence.
3. Explicit Open Food Facts search; snapshot preview; saved history and idempotent synchronization.
4. Android camera/gallery with editing; server Vision adapter; editable OCR review.
5. Grounded Claude chat, deterministic fallback, deletion/privacy, integration checks.
6. Android export/build path, evaluation harness, UAT and research templates, honest verification record.

Environment initially has no Node/npm/PostgreSQL/adb on PATH. Git is bundled with GitHub Desktop. Portable tools are kept outside the repository in `D:\safe_eat\.tools`. No commits or publication are implied by this audit.

The proposal PDF was extracted and read locally. Its JWT/bcrypt/AsyncStorage suggestions are adapted to opaque short-lived rotating sessions, salted scrypt and encrypted device caching under the development prompt's stronger data-handling requirements. Academic targets and approximately 20-volunteer UAT remain unevaluated. The PDF's own approval text is not treated as approval obtained by this implementation.
