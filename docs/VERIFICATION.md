# Verification record — 12 December 2026

## Baseline and delivery

Original checkout `cce805a` contained only the academic README and empty folders. Implemented on `feat/safeeat-v1` in `D:\safe_eat\safe-eat`. No previous application/data was replaced. Source proposal was read locally; development-prompt decisions govern Android-first scope, deterministic verdicts, offline manual analysis and deferred barcode scanning.

Added an Expo Android application; Express REST API; PostgreSQL migration and seed; shared schemas/rules and provenance; encrypted device vault and sync queue; product/OCR/chat adapters; tests, browser screenshots and CI definition; Windows/Unix setup, APK instructions, architecture/schema/API references, evaluation/UAT/report templates.

## Actual checks

| Check                                                    | Actual outcome                                                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                                 | **Passed** from lockfile; postinstall compatibility patch reapplied successfully                                |
| `npm run typecheck`                                      | **Passed** for API/core/scripts/tests and mobile                                                                |
| `npm test`                                               | **40 passed, 0 failed** (12 API/provider/database integration, 26 rule cases, 2 evaluation metric cases)        |
| `npm run test:browser`                                   | **3 passed** using installed Chrome and the explicitly synthetic fixture API                                    |
| `npx expo prebuild --platform android --no-install`      | **Passed**; generated Android project inspected                                                                 |
| `npx expo export --platform android --platform web`      | **Passed**; Android Hermes bundle about 2.75 MB and web bundle about 1.05 MB                                    |
| Expo dependency compatibility check                      | Passed for the selected SDK; lockfile records exact versions                                                    |
| `npm run test:live-products -- "oat biscuits"`           | **Live OFF call passed**: 12 products returned, all 12 with ingredient text, fetched `2026-12-12T09:51:53.166Z` |
| `npm run evaluate -- evaluation/labels.template.json`    | Correctly reports **0 observations, no measured research results**                                              |
| `npm ls --depth=0`                                       | Passed; no invalid direct dependency tree                                                                       |
| `git diff --check` and credential-pattern scan of source | No whitespace errors or matching private-key/provider-token patterns found                                      |

Runtime used: Windows PowerShell, portable Node **22.16.0**, npm **10.9.2**, TypeScript **5.9.3**, Expo **54.0.38**, React Native **0.81.5**, React **19.1.0**. Use `npm.cmd` / `npx.cmd` if PowerShell blocks the `.ps1` launchers. Restricted sandbox Node tooling initially failed at OS user-info lookup; tests/Metro ran under normal user execution. This was not an application test failure.

API tests use **PGlite's actual embedded PostgreSQL engine** with the migration, not a stub repository. They do not verify a separately installed PostgreSQL 17 TCP service or Docker daemon. Providers are mocked in these tests. Tests cover auth validation/password hashing, rotation/replay/logout, user isolation, profile conflicts, server/offline rule parity, immutable persistence/idempotency, product caching/missing values, OCR parsing/signatures, provider failure, chat consent/context/fallback, chat and account deletion.

Browser flows cover:

1. Signed-in manual analysis while offline, reconnect/sync without duplication, gallery upload through the image-preprocessing path, synthetic OCR extraction and editable correction preview.
2. Guest offline Danger evidence, history reopening without duplication, profile-change warning, no horizontal overflow at 320/390/768/1024 widths.
3. Account creation → submitted product search → preview → confirmed analysis → fixed-verdict synthetic chat → conversation deletion → account deletion.

All browser runs assert no page JavaScript errors. `screenshots/home-browser.png` and `screenshots/result-browser.png` are browser-rendered screenshots, **not Android emulator screenshots**. Native manifest inspection confirmed `allowBackup=false`, camera permission, blocked microphone permission and development HTTP configuration. No runtime Android behavior is inferred from manifest generation.

## Problems found and fixed during verification

- Metro required a TypeScript-resolvable shared dataset import rather than an unresolved `.js` source path.
- Selected checkboxes now retain a stable accessible name instead of including the checkmark.
- Headline newline rendering corrected.
- Offline pending checks protected against silent cache eviction; session renewal and profile-conflict reload exposed in Settings/Profile.
- Negative free-from claims cannot hide separately declared allergens; plant milk is distinguished from dairy; dietary cross-contact warnings and unreadable input retain caution.
- High-severity leaf-dependency advisories patched. Expo SDK 54's tar extraction call needed a version-checked adaptation to tar 8; native prebuild and a clean reinstall verified it. See `scripts/patch-expo-tar.cjs` and troubleshooting.

## Remaining external verification and limits

- **No real Android device/emulator, adb, Java/Android SDK build or installable signed APK was available/produced.** Complete [Android checklist](ANDROID_CHECKLIST.md), especially camera permissions, native secure storage, process restart, hardware back, font scaling and physical-device networking.
- **Live Google Vision and live Claude were not called.** Supply server ADC and Anthropic key/model, then execute the README's live OCR/chat walkthroughs. Synthetic fixtures and deterministic fallback are visibly labeled and are not live-provider evidence.
- **PostgreSQL 17 service/Docker deployment not run.** Migration and transactional application queries passed against PGlite; verify `db:migrate`, `db:seed`, `/health` against your configured PostgreSQL deployment.
- **No EAS account/build, production deployment, remote push or CI execution claimed.** CI configuration was added but has not run on GitHub. Build paths are documented and native prebuild works locally.
- Final install audit reports **16 moderate advisories, zero high/critical**, in transitive Expo/React Native build tooling. An evaluated SDK upgrade is still needed before public production release. Overrides and compatibility patch are documented rather than hidden.
- The curated alias seed is intentionally limited. Devanagari warning grammar/inflections, unnamed derivatives, unlisted cross-contact and source errors remain limitations. AI guardrails/filters cannot prove semantic correctness. Safe is not a guarantee. No clinical validation or measured accuracy is claimed.
- No 100-image evaluation, volunteer study, research publication or new university approval has been conducted. Protocols/templates are ready; proposal benchmarks remain targets.

Version 2 should feed camera barcode values into `Products.byCode`; later iOS requires separate native permission/storage/build testing.
