# Build and verify Astra Codex RC5

**Development/testing preview — approximately 50% complete by the owner's estimate. A stable release is not ready.**

The current Android source snapshot is in [android/](android/), imported from the owner's RC5 archive. The older [editor/](editor/) folder is retained only as historical preview source. Some documents inside the imported source refer to historical versions; the actual RC5 identity is in [android/app/build.gradle](android/app/build.gradle).

- Version: 1.5.0-rc5 (versionCode 12)
- Package: io.technovalabsx.astracodex.preview
- compile/target SDK: 36; min SDK: 26
- Bundled Gradle wrapper; JDK 17-compatible Java compilation (JDK 17 or compatible newer JDK with Android Gradle Plugin support), Android SDK Platform 36, Node.js 22+ for source checks.
- RC5 requests INTERNET for optional AI provider requests and POST_NOTIFICATIONS for optional notifications. Offline editor functionality does not require an AI account.

## Source tests

From the repo root:

```sh
cd android
node --test *.test.mjs
```

The owner-provided RC5 source snapshot produced 288 passing Node checks during the repository update. This is not a guarantee of all Android behavior. The device acceptance checklist must be executed separately.

## Android build (local development)

With Android SDK Platform 36 installed and Android build tools configured:

```sh
cd android
./gradlew :app:assembleDebug
```

On Windows use gradlew.bat. A local debug APK is for testing only. Preserve signing identity if upgrading an existing app; do not uninstall or clear data to work around a signature mismatch. Never commit signing keys, credentials or API keys.

No stable release is published by this import. Test on actual Android (both landscape rotations, navigation and keyboard insets, file save/grants, autocomplete, recommendations, clipboard, zoom, extension detail examples, photo and document picking, actual provider transport, offline Python and virtual console). Record failures and report reproducible issues.

## Known limitations

- MicroPython WASM is not full CPython and does not establish pip or NumPy compatibility.
- Terminal is a virtual workspace console, not a native PTY.
- AI image/file capability depends on the selected provider and actual tested transport.
- 227 extension module definitions (77 newer developer modules). Source fixtures are not full device acceptance.
- Public reach and download metrics are not yet established.
