# Troubleshooting and deployment boundaries

| Symptom                                         | Check / resolution                                                                                                                             |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| API cannot connect to database                  | Start Docker/PostgreSQL, check DATABASE_URL, run migrations before starting API. `/health` executes a database query.                          |
| Phone cannot reach API                          | `localhost` is the phone itself. Use `10.0.2.2` on emulator or host LAN IP; same Wi-Fi; API bound to 0.0.0.0; private-network firewall rule.   |
| Browser CORS failure                            | API `CORS_ORIGIN` must match actual browser origin. Browser uses localhost API.                                                                |
| Expo Go rejects project                         | Use an SDK-54-compatible Expo Go Android build or a development build. Do not mix native module major versions.                                |
| Camera denied                                   | Use gallery/manual entry or device Settings to grant permission. Native picker supplies crop; rotate and retake are available.                 |
| OCR unavailable                                 | Configure ADC on server, enable Vision/billing, inspect access without printing credentials. Use manual transcription. JPEG/PNG, maximum 5 MB. |
| Empty/misread OCR                               | Better lighting/crop, preserve warnings, retake; correct every uncertain word. Confidence is not measured accuracy.                            |
| Product search empty / 429 / 503                | Retry after a minute, try another name, or use manual/OCR. Check OFF User-Agent, quota and availability.                                       |
| Chat gives deterministic fallback               | Configure API key and valid model ID; check quota/network. Invalid/unsafe responses also fall back. No model response changes the verdict.     |
| Profile conflict 409                            | Reload server profile in Profile, then reapply edits. Old results retain original snapshots.                                                   |
| Session expired                                 | Settings → Sign in / renew online session. Local checks remain usable offline. Logout clears pending checks after confirmation.                |
| Remote deletion not reflected on another device | Clear its cache. v1 has no cross-device deletion event stream; offline devices cannot be wiped remotely.                                       |
| Browser reload loses data                       | Web is a preview with memory-only credentials/cache. Android is the persistent target.                                                         |
| Sandbox Node uv_os_get_passwd ENOMEM            | Test/Metro tools in the implementation environment needed normal user execution outside the restricted sandbox.                                |

Production prerequisites: HTTPS reverse proxy; deliberate trusted-proxy configuration; dedicated least-privilege database role; separate migration role; secret manager/ADC; provider budget alerts; backups with retention/deletion policy; logs without request bodies/tokens; real Android verification; independent allergy-domain review and evaluation. Development is one process with in-memory limits; multi-replica deployments need coordinated limiting. No production deployment is included.

Dependency audit is recorded in `VERIFICATION.md`. Overrides patch affected leaf dependencies and are checked by tests/bundle export; native Android generation still needs SDK/JDK verification. Remaining moderate toolchain advisories require an evaluated Expo/React Native upgrade before public release. Do not force-upgrade native dependencies without rebuilding device flows.

Metro 0.83's asset loader passes image file paths to the `image-size` 1 API. The patched `image-size` 2 API requires `imageSizeFromFile` for paths. `npm ci` also runs the version-checked `scripts/patch-metro-image-size.cjs`; the Android development launch bundle was fetched successfully after this fix. Remove this patch when upgrading Metro and verify device loading again.

The project uses Expo SDK 54. A phone with Expo Go SDK 58 reports an incompatible-project error before SafeEat opens. Install the matching [Expo Go SDK 54 Android build](https://expo.dev/go?device=true&platform=android&sdkVersion=54), then scan the development QR code again.

`npm ci` runs `scripts/patch-expo-tar.cjs`: a narrow, idempotent patch for Expo CLI **54.0.28**. Expo expects tar 7's writable extractor; tar 8 security fixes require an explicit input stream and `onEntry`. The script adapts only that call, preserves path protections and hash computation, and refuses unfamiliar CLI versions. Native prebuild was exercised after the patch. Remove this compatibility patch when upgrading to an Expo CLI with native tar 8 support; don't silently bypass its version check.
