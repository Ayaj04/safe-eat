# Android acceptance checklist — device execution pending

No Android emulator or physical device/adb was available during implementation. Native project generation and JS/Hermes bundle compilation are separate checks and do not complete this checklist.

Record device, Android version, Expo/build version, date, tester and result for each item. Use fictional profiles and test labels; do not consume food as part of testing.

- Install debug/preview APK, open in light theme, inspect small-screen layout and system bars.
- Sign up, sign in, rotate an expired access token, renew an expired refresh session, sign out.
- Pick allergy vs intolerance vs preference; custom item and dietary restriction; edit while offline; resolve a multi-device profile conflict.
- Deny camera permission, then grant via Settings. Capture label; crop, rotate, retake and choose gallery image. Confirm microphone permission is absent.
- Upload a permitted JPEG/PNG; reject >5 MB. Test blurred/glare English and Devanagari labels; correct extraction before analysis. No cloud credential is present in app assets.
- Explicit product name search, empty/error state, no ingredient list, foreign-language record, cached snapshot, current-label conflict.
- Switch to airplane mode after login, analyze manual ingredients, force-close/reopen, verify encrypted cached profile/history remains available.
- Restore internet: pending checks synchronize once, deletion tombstones are applied, no history duplication after reopening or retry.
- Verify Danger for confirmed milk, Caution for traces/uncertainty, no false Danger for an unusual harmless ingredient, separate nutrition/missing values.
- Ask grounded online questions and prompt-injection probes; unchanged verdict; offline/unconfigured fallback; chat deletion.
- Exercise Android hardware back, keyboard resize, screen-reader labels/checked states, large font settings and touch targets.
- Clear local cached products/history with warning; sign out removes local account cache. Delete account and verify server cascade; clear other offline-device caches separately.
- Confirm production build requires HTTPS and uses correct signing credentials; test reachable deployed API rather than emulator localhost.

Acceptance record: Pass / Fail / Not tested, evidence filename, reproduction notes, remediation. All rows initially **Not tested**; do not infer completion from unit/browser test success.
