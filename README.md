<p align="center"><img src="docs/assets/branding/astra-logo.png" width="100" alt="Astra Codex logo"></p>
<h1 align="center">Astra Codex</h1>
<p align="center"><strong>Code anywhere. Build on your phone.</strong></p>
<p align="center">Android-first · Offline development preview · MIT</p>
<p align="center">
<a href="https://technovalabsx.github.io/Astra-Codex/"><strong>🌐 Project Website</strong></a> ·
<a href="https://github.com/TechNovaLabsX/Astra-Codex/tree/main/android"><strong>Android Source</strong></a> ·
<a href="https://github.com/TechNovaLabsX/Astra-Codex/issues"><strong>Report a bug</strong></a> ·
<a href="CONTRIBUTING.md"><strong>Contribute</strong></a> ·
<a href="LICENSE"><strong>MIT License</strong></a>
</p>

> **Development / testing preview — not a complete or production-ready application.**
> The owner estimates **50% development complete and 50% pending**. This is a project estimate, not test coverage.

## Project mission
Astra Codex is being developed to make programming more accessible to Android users, especially students and independent developers without regular access to a computer. The project combines a compact landscape workspace, editor tools, offline runtime capabilities, local Git and optional AI assistance. It is an independent project, maintained by E Hemanathan (TechNovaLabsX).

## Latest development status

| Item | Status |
|---|---|
| Latest owner source snapshot | v1.5.0-rc5 (versionCode 12; Android target SDK 36) |
| Source test checks | 288 passed on the RC5 snapshot |
| Android device testing | Ongoing; feature issues and full acceptance pending |
| Project completion | ~50% owner estimate · ~50% remaining |
| Release | Testing purpose only; no stable production release claimed |
| Reach | Early stage; verified download/adoption statistics not established |

The RC5 source and owner-provided debug APK's editor asset hash match. Source tests are not evidence that every UI, runtime, or AI provider works on a physical device. The screenshots below show an earlier development build (RC4 is visible in Settings).

## Development capabilities and limitations
- Android-first landscape workspace, file explorer, tabs, syntax and editing tools, language-aware recommendations and autocomplete (device acceptance pending).
- Bundled MicroPython WASM, JavaScript / TypeScript transpilation, SQLite and local previews. Full CPython, pip and native compilers are not confirmed.
- 227 opt-in module definitions, including 77 new developer modules that ran bounded source fixtures; in-app integration testing remains ongoing.
- Virtual workspace console and local Git; not a native OS PTY.
- Astra AI Ask/Agent UI, attachment controls and optional provider configuration; end-to-end image/file/provider testing remains pending.
- Storage/clipboard, zoom, UI responsiveness, accessibility and stable release readiness remain key testing priorities.

<p align="center"><img src="docs/assets/screenshots/editor.jpg" alt="Actual Android development preview screenshot" width="900"></p>
<p align="center"><sub>Owner-supplied development screenshot; not a final-release claim.</sub></p>

## Website and project links

- [Project website and screenshot gallery](https://technovalabsx.github.io/Astra-Codex/)
- [Source repository](https://github.com/TechNovaLabsX/Astra-Codex)
- [Current Android RC5 source](android/) · [Build and test guide](BUILDING.md) · [Legacy editor preview](editor/README.md)
- [Release page](https://github.com/TechNovaLabsX/Astra-Codex/releases) — no stable release promised
- [Contribution guide](CONTRIBUTING.md)
- [Security reporting](SECURITY.md)

## Roadmap
Complete Android acceptance testing for core editing, language recommendations, system clipboard, zoom, photo and document input, runtime accuracy, and individual developer modules. Fix failures, verify on device, improve documentation, and prepare a stable release when ready.

## License
The project-owned original code is available under the [MIT License](LICENSE). Third-party libraries and assets retain their original licenses and notices. The Astra Codex name and logo are project branding; no third-party trademark rights are granted.
