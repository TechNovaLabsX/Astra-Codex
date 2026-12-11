# Astra Codex · Android editor preview source

An offline UTF‑8 code workspace. Portrait keeps the editor compact; landscape shows Explorer, editor tabs, and Output. Browser regression checks cover file opening, tab creation, edits and draft recovery, undo/redo, find/replace, and Save As download at 390×820, 844×390, and 1280×820. The screenshot is a Chromium test capture, not Android device evidence. The wide, violet reference layout has an icon rail, an open-file versus draft comparison, lower panel tabs, and an explicitly disconnected assistant frame.

## Android preview build (compiled; physical device unverified)

Requires JDK 17, Android SDK Platform 35, and Gradle 8.11.1 for the pinned Android Gradle Plugin. Use a matching Gradle install or Android Studio to run `gradle :app:assembleDebug`. The preview app ID is `io.technovalabsx.astracodex.preview`. The prior editor preview was compiled and signature-checked. This Astra branding integration is still a development build; run the Android install and storage checks before publishing an APK.

No Internet or broad storage permission is declared. The WebView serves only application-bundled assets. The Android file picker opens a user-selected document and Save As creates a user-selected copy. Imported text is edited as plain text. Drafts are local; remove-app and some OS storage resets may delete them. The current preview supports UTF‑8 up to 256 KiB and up to 12 tabs. Do not rely on this build as the only copy of your data.

Verify on Android before distributing: portrait/landscape with keyboard open, real picker open/cancel, UTF‑8 round-trip save and canceled or failed writes, touch selection and clipboard, process restart, and install/signature. The landscape Source Control panel stages and commits to an isolated browser/WebView-local Git repository. It does not edit the original opened file or connect to a remote. Run/debug, GitHub sync, extension/module installation, and actual AI chat are not implemented here. The assistant frame is display-only. Nova Orbit is a separate project, not bundled.

[Android Storage Access Framework](https://developer.android.com/training/data-storage/shared/documents-files) · [Android Gradle Plugin 8.9 compatibility](https://developer.android.com/build/releases/past-releases/agp-8-9-0-release-notes)

The app bundles all 120 SVG assets from the Astra design kit. Existing editor buttons use matching icons, and the offline design catalog can search all 120. An icon is not an implemented feature.
