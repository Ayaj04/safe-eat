# SafeEat

## Problem Statement

SafeEat is an Android-first food-label assistant with personalized allergy/intolerance/dietary profiles, Open Food Facts product-name search, Google Vision label OCR, manual entry, offline deterministic analysis, history and Claude-assisted explanations. Camera barcode scanning is deferred to version 2; iOS is planned later.

The shared rule engine produces Safe / Caution / Danger with label evidence. **Safe means no selected allergen detected in the available information, never a guarantee.** AI explains a fixed result; it does not compute or override the verdict. Nutrition remains separate from allergy risk.

The application uses a React Native/Expo mobile frontend, Node.js/Express REST API, PostgreSQL database, OCR processing, barcode lookup, allergen-matching logic, and LLM-based AI assistance to provide an integrated food-safety solution.

## Team Members

- Ayaj Shaikh (PRN: 2125PCAM1020) — Team Lead
- Ghansham Nikam (PRN: 2125PCAM1040)
- Rohit shewale (PRN: 2125PCAM1051)

## Guide

Mr Yogesh Modhe

## Department

MCA

## Academic Year

2026-2027

## Technology Stack

TypeScript npm workspaces: `src/mobile` (Expo SDK 54 / React Native 0.81), `src/api` (Express 5 / PostgreSQL 17), `src/core` (shared deterministic rules, schemas and curated dataset). The initial repository contained only the academic README and empty folders; no existing application or database was replaced. See [audit](docs/AUDIT.md), [architecture](docs/ARCHITECTURE.md), [API contracts](docs/API.md), [schema](docs/SCHEMA.md), [knowledge provenance](docs/KNOWLEDGE_BASE.md) and [verification](docs/VERIFICATION.md).

## Steps to Run the Project

Install Node.js **22.16+** with npm, and Docker Desktop or PostgreSQL 17. Use an Android phone/emulator. `package-lock.json` locks the dependencies. Use an SDK-54-compatible Expo Go Android build or a development build; the current store Expo Go may not support the pinned SDK.

PowerShell, from the repository directory:

```powershell
npm ci
Copy-Item src/api/.env.example src/api/.env
Copy-Item src/mobile/.env.example src/mobile/.env
docker compose -f deployment/compose.yaml up -d
npm run db:migrate
npm run db:seed
npm run dev:api
# Another terminal:
npm run dev:mobile
```

Unix/macOS:

```sh
npm ci
cp src/api/.env.example src/api/.env
cp src/mobile/.env.example src/mobile/.env
docker compose -f deployment/compose.yaml up -d
npm run db:migrate
npm run db:seed
npm run dev:api
# Another terminal:
npm run dev:mobile
```

For an existing PostgreSQL installation, create a dedicated user/database and update `DATABASE_URL` instead of using Docker. Never use the Compose example password outside local development. Migrations are transactional and versioned; seed is idempotent.

Set `src/mobile/.env` to `EXPO_PUBLIC_API_URL=http://10.0.2.2:4000` for an emulator, or the computer's LAN IP for a physical phone on the same Wi-Fi. API `HOST=0.0.0.0` permits LAN development. Browser preview uses `http://localhost:4000`, with API `CORS_ORIGIN=http://localhost:8081`. Restart Metro after changing environment variables. Production requires HTTPS; production Android configuration rejects an HTTP API URL.

On the implementation machine, portable Node/npm live outside Git at `D:\safe_eat\.tools`. If they are still absent from PATH:

```powershell
$env:PATH = 'D:\safe_eat\.tools;' + $env:PATH
```

If PowerShell blocks `npm.ps1`, use `npm.cmd` and `npx.cmd` in the commands below; no execution-policy change is needed.

## Local mode without cloud credentials

Choose **Try offline on this device**, select your profile, enter ingredients and review results/history. Android caches are encrypted; browser preview uses memory only and resets on reload.

An explicitly synthetic development API uses a temporary embedded PostgreSQL engine and fixture product/OCR/chat responses:

```powershell
npm run dev:fixtures
# Another terminal; set mobile API URL to http://localhost:4000:
npm run web -w @safeeat/mobile
```

This binds localhost and resets its database on restart. All provider results are labeled **SYNTHETIC**. For the regular PostgreSQL API, `PROVIDER_MODE=fixture` replaces only OCR/chat; product search remains live. Fixture mode is refused in production. Fixtures do not verify live providers or Android hardware.

## Provider setup

- **Open Food Facts:** no key. `OFF_USER_AGENT` identifies this repository. Explicit submissions only, maximum 12 results, 15-minute bounded cache, 12-second timeout and 8 outbound requests/minute/process. Read the [official API usage](https://openfoodfacts.github.io/openfoodfacts-server/api/). Community records may be sparse, stale or multilingual; always compare with the package.
- **Google Vision:** enable Cloud Vision API and billing; configure server Application Default Credentials. Locally, `GOOGLE_APPLICATION_CREDENTIALS` points to a restricted service-account JSON file **outside Git**. The provider uses document text detection with en/hi/mr hints. Images are processed in API memory, not permanently stored. See [OCR](https://cloud.google.com/vision/docs/ocr) and [languages](https://cloud.google.com/vision/docs/languages). Confidence is not measured accuracy.
- **Claude:** set `ANTHROPIC_API_KEY` and an available `ANTHROPIC_MODEL` in the API `.env`; select a real model ID from [current model documentation](https://platform.claude.com/docs/en/models/overview). No hard-coded model availability is assumed. Only reviewed evidence and necessary restrictions are sent after consent. Missing credentials, errors or rejected prose produce a labeled deterministic fallback. Never put keys in `EXPO_PUBLIC_` variables.

## Four flow walkthroughs

1. **Offline manual:** select Milk allergy → enter `rice, whey powder` → confirm the complete text against the label → Danger with whey evidence → reopen History. Disable network before the check, then restore it and sync. Guest history remains scoped to the guest vault.
2. **Online products:** sign in → Search → explicitly submit product/brand → preview source/time → review ingredients/declarations → confirm against the physical package → Analyze. Missing records can use manual entry/OCR.
3. **Online OCR:** camera/gallery → crop/rotate/retake → consent to upload → extract → correct original text, declarations and uncertain spans → Analyze. Current package text takes priority and any database conflict stays visible. Offline OCR is not implemented; manual transcription is available.
4. **Online chat:** open a synced result → Ask → consent → submit a question about evidence or nutrition. The verdict stays fixed. Load/delete the saved conversation. Fallback text is not proof of a successful Claude call.

## Tests and Android builds

```powershell
npm run typecheck
npm test
npm run export:android -w @safeeat/mobile
npm run evaluate -- evaluation/labels.template.json
npm run test:live-products -- "oat biscuits"
```

Browser interaction tests require the fixture API plus an exported preview:

```powershell
$env:EXPO_PUBLIC_API_URL='http://localhost:4000'
cd src/mobile
npx expo export --platform web
cd ../..
npm run dev:fixtures
# Another terminal:
npm run preview
# Another terminal; or install Playwright Chromium with npx playwright install chromium:
$env:CHROME_PATH='C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:browser
```

Unix uses `export EXPO_PUBLIC_API_URL=http://localhost:4000` and optional `export CHROME_PATH=/path/to/chrome`; other commands are identical. These tests render React Native in the browser, not Android native hardware.

A JS/Hermes export is **not an APK**. To build an installable APK with your Expo account:

```powershell
cd src/mobile
npx eas-cli login
npx eas-cli build:configure
npx eas-cli build --platform android --profile preview
```

`eas.json` preview outputs APK; production outputs AAB. Set `EXPO_PUBLIC_API_URL` to an endpoint reachable by the phone in the build environment. EAS requires an account/network and may have quotas. Keep signing credentials in your account, not Git.

Local native alternative with Android Studio/SDK and JDK 17: `npx expo prebuild --platform android`, then `npx expo run:android`. `android\gradlew.bat -p android assembleDebug` builds `android/app/build/outputs/apk/debug/app-debug.apk`; on Unix use `cd android && ./gradlew assembleDebug`. Recheck [SDK 54 ImagePicker documentation](https://docs.expo.dev/versions/v54.0.0/sdk/imagepicker/) when upgrading.

## Limitations and academic work

The knowledge seed is not exhaustive; Devanagari inflections/warning phrases and other languages need further review. OCR, unlisted cross-contact, community records, and AI prose can be wrong. Passing tests do not establish clinical accuracy. Account deletion removes server data; an offline second device cannot be remotely wiped. See [troubleshooting](docs/TROUBLESHOOTING.md) for session, sync and deployment details.

The [evaluation harness/protocol](evaluation/README.md), [UAT form](reports/UAT.md), [project report outline](reports/PROJECT_REPORT_OUTLINE.md), and [paper outline](reports/RESEARCH_PAPER_OUTLINE.md) await real observations. **90% OCR accuracy, 92% allergen precision and 4/5 AI ratings are targets, not achieved results.** No volunteer study, publication, signed APK, production deployment, or university approval was performed by this implementation.

For v2, connect camera barcode capture to `Products.byCode`. Later iOS requires its own permissions, storage and build verification.
