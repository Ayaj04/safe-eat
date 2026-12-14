# SafeEat

**An Android-first food allergy and ingredient safety assistant.** SafeEat helps people compare packaged-food labels with their own allergies, intolerances, and dietary preferences. It combines a reviewable label check with product-name search, optional cloud OCR, and an AI assistant that explains the recorded evidence.

> **Food safety notice:** “Safe” means the current rules did not find a selected allergen in the available, reviewed label text. It is never a guarantee. Check the physical package every time, especially for severe allergies or uncertain labels.

This is an MCA major project at Sanjivani University for academic year 2026–2027. The source is hosted in the [Ayaj04/safe-eat repository](https://github.com/Ayaj04/safe-eat). Android is the version 1 target. Camera barcode scanning is planned for version 2, and iOS support follows later.

## What is implemented

| Area                      | Behavior                                                                                                                                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account and profile       | Sign up, sign in, rotating sessions, editable allergy/intolerance/preference selections, custom items, and dietary restrictions. Each saved result keeps the profile version used to produce it.                        |
| Product search            | Explicit name/brand search through the backend's Open Food Facts adapter, product preview, source timestamp, cached snapshots, and an Analyze action. Sparse records remain visibly incomplete.                         |
| Label capture             | Android camera or gallery, crop/rotate/retake, Google Vision text extraction, and a screen to correct ingredients, Contains declarations, and May contain warnings before assessment.                                   |
| Manual and offline checks | Type/paste ingredients, review warnings, and get a local verdict using the same shared TypeScript rule engine as the server. An encrypted Android cache retains profile, products, history, and checks waiting to sync. |
| Results and history       | Safe / Caution / Danger with matching terms, trace/uncertainty reasons, nutrition when supplied, package comparison, profile-change notice, reopening, and deletion.                                                    |
| AI chat                   | Backend Claude adapter with consent, a compact context from the saved analysis, request limits, chat history/deletion, and a labeled deterministic fallback. AI prose cannot change the rule verdict.                   |
| Data controls             | Local cache clear, sign out, and account deletion. Images are processed in API memory and are not permanently saved by SafeEat.                                                                                         |

The curated ingredient dataset is intentionally small and versioned. Its aliases and limitations are described in [Knowledge Base](docs/KNOWLEDGE_BASE.md). No medical-grade accuracy or complete allergen coverage is claimed.

## Repository layout

| Path                                             | Purpose                                                              |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| [`src/mobile`](src/mobile)                       | Expo SDK 54 / React Native Android app                               |
| [`src/api`](src/api)                             | Express 5 API, PostgreSQL migration/seed, external-provider adapters |
| [`src/core`](src/core)                           | Shared schemas, ingredient aliases, deterministic analysis           |
| [`tests`](tests)                                 | Unit, API/database integration, and browser flow tests               |
| [`deployment`](deployment)                       | Local PostgreSQL Compose file                                        |
| [`docs`](docs)                                   | API, architecture, schema, privacy/operational notes, verification   |
| [`evaluation`](evaluation), [`reports`](reports) | Evaluation protocol, UAT form, project-report and paper outlines     |

## Prerequisites and configuration

- Node.js **22.16+** and npm; use `npm ci` with the committed lockfile.
- PostgreSQL 17, or Docker Desktop for the supplied local Compose configuration.
- An Android emulator or phone for the mobile app. A native APK build additionally needs an Android SDK/JDK or an Expo EAS account.
- Cloud credentials only for live OCR/chat. Manual offline checks work without them.

Copy both environment examples before starting services:

```powershell
# PowerShell, from the repository root
Copy-Item src/api/.env.example src/api/.env
Copy-Item src/mobile/.env.example src/mobile/.env
```

```sh
# Unix/macOS, from the repository root
cp src/api/.env.example src/api/.env
cp src/mobile/.env.example src/mobile/.env
```

The API example includes `DATABASE_URL`, `HOST`, `PORT`, `CORS_ORIGIN`, `OFF_USER_AGENT`, `GOOGLE_APPLICATION_CREDENTIALS`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, and `PROVIDER_MODE`. Put credentials in `src/api/.env` or a secret manager; never commit them. The mobile example contains `EXPO_PUBLIC_API_URL`, which is public. Set it to `http://10.0.2.2:4000` for the Android emulator, or the computer's LAN IP for a phone on the same Wi-Fi. Production builds require an **HTTPS** API URL. Restart Metro when environment values change.

## Run the API, database, and Android app

From the repository root, run the following in PowerShell or a Unix shell:

```sh
npm ci
docker compose -f deployment/compose.yaml up -d
npm run db:migrate
npm run db:seed
npm run dev:api
```

In a second terminal:

```sh
npm run dev:mobile
```

The local Compose password is an example for development only. To use an existing PostgreSQL service, create a dedicated database/user and change `DATABASE_URL`; skip Compose. The API's `HOST=0.0.0.0` supports private LAN phone testing; restrict the exposed port to that network. `/health` checks database connectivity. If PowerShell blocks the `npm.ps1` launcher, use `npm.cmd` and `npx.cmd` in the same commands.

### Try it without PostgreSQL or cloud credentials

The welcome screen offers **Try offline on this device**. Set a profile, enter ingredients, confirm the reviewed text, analyze, and reopen History. Guest checks stay on that device.

For a full demonstration with **synthetic** product, OCR, and chat responses:

```sh
npm run dev:fixtures
# In another terminal, set EXPO_PUBLIC_API_URL to http://localhost:4000
# for the browser preview, or your reachable host address for Android:
npm run web -w @safeeat/mobile
```

The fixture API uses an embedded temporary PostgreSQL engine, resets on restart, and labels provider output as synthetic. With the regular PostgreSQL API, `PROVIDER_MODE=fixture` switches only OCR and chat to fixtures; product lookup remains live. Fixture mode is refused in production.

For a phone on the same private Wi-Fi, set `FIXTURE_HOST` to your PC's LAN address before `npm run dev:fixtures`, and set the mobile `EXPO_PUBLIC_API_URL` to `http://<that-address>:4000`. This opts into LAN access and enables the normal API rate limits. Keep this temporary service on a trusted network; its in-memory accounts disappear when it stops.

## Configure live providers

**Open Food Facts:** No API key is needed. Search submits only when the user presses Search. The backend sends the identifying `OFF_USER_AGENT`, limits outbound requests, caches responses briefly, and shows source/fetch time. A database record with no ingredient text does not establish safety. See [Open Food Facts API guidance](https://openfoodfacts.github.io/openfoodfacts-server/api/).

**Google Cloud Vision:** Enable the Vision API and billing in your Google Cloud project. Set server-side Application Default Credentials; for local development, point `GOOGLE_APPLICATION_CREDENTIALS` to a restricted service-account JSON file outside this repository. The app asks before sending a label image. The provider receives image bytes, not the user's profile. Review and correct OCR output before analyzing. See [Vision OCR](https://cloud.google.com/vision/docs/ocr) and [language support](https://cloud.google.com/vision/docs/languages).

**Anthropic Claude:** Set `ANTHROPIC_API_KEY` and an available `ANTHROPIC_MODEL` on the API. Choose the current model ID from [Anthropic's model documentation](https://platform.claude.com/docs/en/models/overview). Chat sends the question plus only the relevant selected restrictions and saved label evidence after consent. If unavailable or unconfigured, the response is a labeled deterministic fallback. The fixed verdict remains visible.

## Example walkthroughs

1. **Offline manual:** Select Milk allergy. Go offline, enter `rice, whey powder`, confirm the complete label text, and analyze. The result is Danger with `whey` evidence. Reopen it from History. For a signed-in account, reconnect and sync the queued check.
2. **Online product:** Sign in, submit a product name or brand, preview its Open Food Facts record, compare it with the current package, confirm/correct the ingredients, and analyze. If the record differs from the package, the package text is preferred and the conflict is shown.
3. **Online OCR:** Photograph or choose a packaged-food label, crop/rotate it, consent to upload, extract text, correct ingredients and warnings, and analyze. Cloud OCR is unavailable offline; manual transcription remains available.
4. **Online chat:** Open a synchronized analysis, consent, ask about a cited ingredient or verified nutrition field, and optionally delete the conversation. Chat does not decide the verdict.

## Tests and Android build

```sh
npm run typecheck
npm test
npm run export:android -w @safeeat/mobile
npm run evaluate -- evaluation/labels.template.json
```

For the browser flow tests, set `EXPO_PUBLIC_API_URL=http://localhost:4000`, run `npx expo export --platform web` from `src/mobile`, then run `npm run dev:fixtures` and `npm run preview` in separate root terminals. Run `npm run test:browser` in a third. Playwright can use its installed Chromium; on this Windows setup it used `CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe`. Browser tests exercise React Native Web and cannot validate native camera, Android secure storage, or hardware back behavior.

To build an installable preview APK with your Expo account:

```sh
cd src/mobile
npx eas-cli login
npx eas-cli build:configure
npx eas-cli build --platform android --profile preview
```

The preview EAS profile creates an APK; production creates an AAB. Configure a reachable API URL for the build and keep signing credentials out of Git. With Android Studio/SDK and JDK 17, `npx expo prebuild --platform android` followed by `npx expo run:android` is a local alternative. An Expo JS/Hermes export alone is **not** an APK. See the [Android acceptance checklist](docs/ANDROID_CHECKLIST.md).

## Status, limitations, and academic materials

The last recorded implementation checks passed: **40 automated tests**, **3 browser flows**, TypeScript checks, Android native-project generation, Android/browser bundle exports, and one live Open Food Facts name search. See the dated [verification record](docs/VERIFICATION.md) for exact conditions and results. Live Google Vision and Claude calls, a standalone PostgreSQL deployment, an Android device run, and an APK build still need separate verification. The evaluation template contains zero real observations.

The proposal's ≥90% OCR character accuracy, ≥92% allergen precision, and ≥4/5 AI response rating are **targets, not achieved measurements**. Unknown ingredients, OCR mistakes, unlisted cross-contact, multilingual wording, incomplete community records, and AI prose remain possible error sources. Use [evaluation instructions](evaluation/README.md), the [UAT form](reports/UAT.md), [project report outline](reports/PROJECT_REPORT_OUTLINE.md), and [research-paper outline](reports/RESEARCH_PAPER_OUTLINE.md) when collecting real evidence. No volunteer study, publication, production deployment, or new university approval is claimed here.

Version 2 can connect camera barcode capture to the existing `Products.byCode` adapter. iOS will require its own permissions, storage, and build tests.

## Project team

Sanjivani University · MCA · 2026–2027. Guide: Mr Yogesh Modhe.

- Ayaj Shaikh (PRN: 2125PCAM1020), Team Lead
- Ghansham Nikam (PRN: 2125PCAM1040)
- Rohit shewale (PRN: 2125PCAM1051)
