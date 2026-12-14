# Extension host compatibility: evidence and release gates

VS Code separates an extension manifest (identity, version, engine/API requirement and contributions), activation triggers, and the host that runs the extension. Browser-targeted packages use a browser entry point and a worker host; extensions that require the desktop Node runtime or native dependencies cannot be assumed to work in a browser host. Individual package tests are necessary even when the manifest appears compatible.

## Current Astra implementation
- Sixteen built-in tools execute bundled, reviewed code only when invoked by the user. Install/enable/disable/uninstall changes per-device state, not the APK payload. Current tools take selected text and produce output without changing the source.
- The 50,000-item blueprint catalog is design metadata, not executable packages. It does not count toward the inventory of working extensions.
- There is no VSIX loader, VS Code extension API host, arbitrary package execution, language server compatibility, debugger adapter compatibility, or extension marketplace access in this snapshot.

## Implementation and per-extension acceptance
1. Record ID, exact version, publisher, license, contribution points, activation event and required runtime/API; separate working, incompatible and not yet tested.
2. Prioritize declarative snippets, themes and bounded editing tools. A later compatible web extension host needs an isolated worker, a versioned API facade with bounded messages, permission checks for workspace operations, and no unrestricted shell/OS access.
3. For each supported item: install, enable/disable, activate using documented user action, compare exact input/output on a clean fixture, cover failure/restart/uninstall, verify state persists, and confirm no changes outside the approved workspace. Report host and Android runs separately.
4. Node/native-only, unavailable API, unlicensed, or unverified packages remain unavailable. Matching the visible Extensions panel alone does not prove compatibility.

## Primary references
- [VS Code extension manifest](https://code.visualstudio.com/api/references/extension-manifest)
- [VS Code activation events](https://code.visualstudio.com/api/references/activation-events)
- [VS Code extension hosts](https://code.visualstudio.com/api/advanced-topics/extension-host)
- [VS Code web extensions](https://code.visualstudio.com/api/extension-guides/web-extensions)
- [VS Code extension testing](https://code.visualstudio.com/api/working-with-extensions/testing-extension)
