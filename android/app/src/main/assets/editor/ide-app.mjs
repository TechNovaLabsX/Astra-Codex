import {
  EXT_ICON_INFO, extOf, detectLanguage, sanitizeRelPath, baseName, dirName,
  buildFileTree, createSampleWorkspace, handleAutoIndent, handleBracketPair,
  getCompletions, getRichCompletions, tokenizeLine, BUILTIN_EXTENSIONS, validateExtensionManifest,
  lineColFromOffset, validateEntryName
} from './ide-state.mjs';
import { diagnose } from './diagnostics.mjs';
import { detectPreviewKind, parseMarkdownBlocks, parseInlineTokens, parseDelimited, summarizeJson } from './preview.mjs';
import { runConsoleCommand } from './console.mjs';
import { tools, useTool } from './toolkit.mjs';
import { archive, readArchive, matchTabs, locateBookmark, previewDifference } from './lab-core.mjs';
import {
  runPythonOffline, runSqlOffline, resetSqlDatabase,
  transpileTypeScriptOffline, runJsSandboxed, cancelActiveRun, bundleHtmlForPreview
} from './runtime-runner.mjs';
import {
  toggleLineComment, duplicateCurrentLine, moveSelectedLines, deleteCurrentLine,
  formatDocument, extractSymbols, wordAtCursor, findDefinition,
  parseRuntimeErrorLocations, rowsToCsv, rowsToJson, buildZipBytes, parseZipBytes,
  sortLines, trimTrailingSpaces, convertTextCase
} from './editor-tools.mjs';
import { extensionIconPath } from './extensions-50.mjs';
import { EXTENSIONS_ALL_RC4, EXTENSION_CATEGORIES_RC4 } from './extensions-dev.mjs';
import {
  clampPanels, clampBottomHeight, closeTabState, completeOpen,
  DEFAULT_NOTIFICATION_PREFS, makeEventBus
} from './astra-events.mjs';
import {
  AI_PROVIDER_PRESETS, hostFromEndpoint, buildSystemPrompt,
  buildContextBundle, parseAgentProposal, computeCompactDiff, splitMarkdownCodeBlocks
} from './ai-agent.mjs';
import { createStudioController, loadQuickKeys, renderMobileKeybar } from './astra-studio-ui.mjs';

const EXTENSIONS_ALL = EXTENSIONS_ALL_RC4;
let studio = null;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const LS_WS = 'astra-codex-ws-v2';
const LS_LEGACY = 'nova-codex-drafts-v1';
const LS_RECENTS = 'astra-codex-recents-v2';
const LS_SETTINGS = 'astra-codex-settings-v2';
const LS_PROFILE = 'astra-codex-profile-v2';
const LS_EXT = 'astra-codex-ext-v2';
const LS_EXT100 = 'astra-codex-ext100-v1';
const LS_EXT100_V2 = 'astra-codex-ext100-v2';
const LS_LAB = 'nova-codex-workspace-lab-v1';
const LS_LAYOUT = 'astra-codex-layout-v1';
const LS_NOTIFS = 'astra-codex-notifs-v1';
const LS_ABOUT = 'astra-codex-about-v1';
const MAX_BYTES = 256 * 1024;
const WELCOME_ID = '__welcome__';
const SETTINGS_TAB_ID = '__settings__';
const EXT_TAB_PREFIX = '__ext__:';
const isExtTab = (id) => typeof id === 'string' && id.startsWith(EXT_TAB_PREFIX);
const extIdFromTab = (id) => isExtTab(id) ? id.slice(EXT_TAB_PREFIX.length) : '';
const extTabId = (extId) => `${EXT_TAB_PREFIX}${extId}`;

const uid = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const byteLen = s => new TextEncoder().encode(s).length;
const isPortrait = () => window.matchMedia('(max-width: 680px), (orientation: portrait)').matches;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

/* --- STATE --- */
const state = {
  rootName: 'AstraCodeX',
  treeUri: null,
  folders: [],
  collapsed: new Set(),
  inlineEdit: null, // { mode: 'new-file'|'new-folder'|'rename', parentPath, fileId, initial, error }
  files: [],        // { id, path, name, text, baseline, safUri, writable, past[], future[] }
  openTabs: [WELCOME_ID],
  activeTab: WELCOME_ID,
  welcomeDismissed: false,
  activeView: 'explorer',
  activePanel: 'output',
  sidebarOpen: true,
  panelOpen: false,
  aiOpen: false,
  settingsSection: 'editor',
  extDetailTab: 'details',
  openPopover: null,
  layoutSizes: { sidebarW: null, aiW: null, bottomH: null },
  notifPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
  aboutMe: {
    name: 'E Hemanathan',
    bio: 'B.Sc. Computer Science · Software Developer · Cybersecurity Researcher',
  },
  splitOpen: false,
  splitMode: 'diff',
  focusMode: false,
  aiMode: 'ask',
  aiMessages: [],
  aiConfig: {
    nativeVault: false,
    provider: 'gemini',
    endpoint: AI_PROVIDER_PRESETS.gemini.endpoint,
    model: AI_PROVIDER_PRESETS.gemini.defaultModel,
    hasKey: false,
    keyHint: '',
    connected: false,
  },
  aiTrustedHosts: new Set(),
  aiPendingConsent: null,
  aiInFlight: false,
  isRunning: false,
  previewBlobUrl: null,
  outputRaw: '',
  outputWrap: true,
  outputAutoScroll: true,
  execHistory: [],
  lastDiagnostics: [],
  tsDiagnostics: { fileId: null, items: [] },
  lab: { snippets: [], bookmarks: [], checkpoints: [], scratchpad: '' },
  settings: {
    density: 'compact',
    zoom: 1,
    autoSave: true,
    wrap: true,
    lineNums: true,
    minimap: true,
    brackets: true,
    contrast: false,
    fontSize: 12,
    tabSize: 4,
    pyStdin: '',
    sqlKeepDb: false,
  },
  profile: { name: 'Developer', email: 'dev@local.invalid' },
  recents: [],
  extensions: BUILTIN_EXTENSIONS.map(e => ({ ...e })),
  ext100Prefs: {}, // { [extId]: { installed: boolean, enabled: boolean } }
  customExtensions: [],
  gitState: { files: [], log: [] },
  suggestItems: [],
  suggestIdx: 0,
  suggestPrefix: '',
  findMatches: [],
  findIdx: -1,
};

const EXT_ALIAS_MAP = {
  'astra.python-wasm': 'astra.01.py-lang',
  'astra.ts-compiler': 'astra.03.ts-lang',
  'astra.sqlite-wasm': 'astra.06.sql-lang',
  'astra.html-preview': 'astra.51.live-html',
  'astra.offline-toolkit': 'astra.61.base64-tool',
  'astra.local-git': 'astra.74.git-status',
  'astra.icon-kit': 'astra.85.lang-icons',
};

const isExt100Enabled = (id) => {
  const pref = state.ext100Prefs[id];
  return !!(pref && pref.installed && pref.enabled);
};

const isExt100DisabledByUser = (id) => {
  const pref = state.ext100Prefs[id];
  return !!(pref && pref.installed && !pref.enabled);
};

const isExtEnabled = (id) => {
  const mapped = EXT_ALIAS_MAP[id];
  if (mapped) {
    if (isExt100DisabledByUser(mapped)) return false;
    const ext = state.extensions.find(x => x.id === id);
    return ext ? !!ext.enabled : true;
  }
  if (id.startsWith('astra.') && EXTENSIONS_ALL.some(x => x.id === id)) return isExt100Enabled(id);
  const ext = state.extensions.find(x => x.id === id);
  return ext ? !!ext.enabled : true;
};

const safPending = new Map();
const clipPending = new Map();
window.astraClipboardResult = (res) => {
  if (!res?.reqId) return;
  const cb = clipPending.get(res.reqId);
  clipPending.delete(res.reqId);
  if (cb) cb(res);
};
async function astraCopyText(text, label = 'Copied to clipboard.') {
  const safe = String(text ?? '');
  if (globalThis.NovaAndroid?.copyToClipboard) {
    return new Promise((resolve) => {
      const reqId = nextReq('clipw');
      clipPending.set(reqId, (res) => {
        if (res.ok) setStatus(label);
        else setStatus(`Copy failed: ${res.error || 'denied'}`);
        resolve(!!res.ok);
      });
      globalThis.NovaAndroid.copyToClipboard(reqId, safe);
    });
  }
  try {
    if (!navigator.clipboard?.writeText) throw Error('Clipboard API unavailable');
    await navigator.clipboard.writeText(safe);
    setStatus(label);
    return true;
  } catch (e) {
    setStatus(`Copy failed: ${e?.message || 'permission denied'}`);
    return false;
  }
}
function adjustEditorFontSize(delta) {
  const next = delta === 0 ? 12 : Math.max(10, Math.min(28, Math.round((Number(state.settings.fontSize) || 12) + delta)));
  state.settings.fontSize = next;
  persistSettings();
  applySettings();
  if (typeof renderGutter === 'function' && activeFile()) renderGutter(activeFile());
  setStatus(`Editor font size: ${next}px`);
}
const nextReq = (prefix = 'r') => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/* --- PERSISTENCE --- */
function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem(LS_SETTINGS) || 'null');
    if (s && typeof s === 'object') Object.assign(state.settings, s);
  } catch {}
  try {
    const p = JSON.parse(localStorage.getItem(LS_PROFILE) || 'null');
    if (p && typeof p === 'object') Object.assign(state.profile, p);
  } catch {}
  try {
    const r = JSON.parse(localStorage.getItem(LS_RECENTS) || '[]');
    if (Array.isArray(r)) state.recents = r.slice(0, 8);
  } catch {}
  try {
    const e100v2 = JSON.parse(localStorage.getItem(LS_EXT100_V2) || 'null');
    if (e100v2 && typeof e100v2 === 'object') {
      state.ext100Prefs = e100v2;
    } else {
      // Fresh v1.4 install starts at 100 AVAILABLE / 0 INSTALLED.
      // Preserve only explicit user-disabled overrides from v1.3 storage if present.
      const legacyE100 = JSON.parse(localStorage.getItem(LS_EXT100) || 'null');
      if (legacyE100 && typeof legacyE100 === 'object') {
        const migrated = {};
        for (const [k, v] of Object.entries(legacyE100)) {
          if (v && typeof v === 'object' && v.installed && v.enabled === false) {
            migrated[k] = { installed: true, enabled: false };
          }
        }
        state.ext100Prefs = migrated;
      }
    }
  } catch {}
  try {
    const ex = JSON.parse(localStorage.getItem(LS_EXT) || 'null');
    if (Array.isArray(ex) && ex.length) {
      for (const custom of ex) {
        if (custom?.id && !BUILTIN_EXTENSIONS.some(b => b.id === custom.id)) state.customExtensions.push(custom);
      }
    }
  } catch {}
  try {
    const lab = JSON.parse(localStorage.getItem(LS_LAB) || 'null');
    if (lab && typeof lab === 'object') {
      state.lab = {
        snippets: Array.isArray(lab.snippets) ? lab.snippets.slice(0, 40) : [],
        bookmarks: Array.isArray(lab.bookmarks) ? lab.bookmarks.slice(0, 60) : [],
        checkpoints: Array.isArray(lab.checkpoints) ? lab.checkpoints.slice(0, 20) : [],
        scratchpad: typeof lab.scratchpad === 'string' ? lab.scratchpad.slice(0, 65536) : '',
      };
    }
  } catch {}
  try {
    const lay = JSON.parse(localStorage.getItem(LS_LAYOUT) || 'null');
    if (lay && typeof lay === 'object') {
      if (typeof lay.sidebarOpen === 'boolean') state.sidebarOpen = lay.sidebarOpen;
      if (typeof lay.panelOpen === 'boolean') state.panelOpen = lay.panelOpen;
      if (typeof lay.aiOpen === 'boolean') state.aiOpen = lay.aiOpen;
      if (lay.sizes && typeof lay.sizes === 'object') {
        state.layoutSizes = {
          sidebarW: Number.isFinite(lay.sizes.sidebarW) ? lay.sizes.sidebarW : null,
          aiW: Number.isFinite(lay.sizes.aiW) ? lay.sizes.aiW : null,
          bottomH: Number.isFinite(lay.sizes.bottomH) ? lay.sizes.bottomH : null,
        };
      }
    }
  } catch {}
  try {
    const np = JSON.parse(localStorage.getItem(LS_NOTIFS) || 'null');
    if (np && typeof np === 'object') Object.assign(state.notifPrefs, np);
  } catch {}
  try {
    const ab = JSON.parse(localStorage.getItem(LS_ABOUT) || 'null');
    if (ab && typeof ab === 'object') {
      if (typeof ab.name === 'string' && ab.name.trim()) state.aboutMe.name = ab.name.trim().slice(0, 80);
      if (typeof ab.bio === 'string' && ab.bio.trim()) state.aboutMe.bio = ab.bio.trim().slice(0, 160);
    }
  } catch {}
  try {
    const ws = JSON.parse(localStorage.getItem(LS_WS) || 'null');
    if (ws && Array.isArray(ws.files)) {
      state.rootName = ws.rootName || 'AstraCodeX';
      state.treeUri = ws.treeUri || null;
      state.welcomeDismissed = !!ws.welcomeDismissed;
      state.folders = Array.isArray(ws.folders) ? ws.folders : [];
      state.files = ws.files.slice(0, 150).map(f => ({
        id: f.id || uid(),
        path: sanitizeRelPath(f.path || f.name),
        name: baseName(f.path || f.name),
        text: typeof f.text === 'string' ? f.text : '',
        baseline: f.baseline ?? null,
        safUri: f.safUri || null,
        writable: !!f.writable,
        past: [],
        future: [],
      }));
      state.openTabs = Array.isArray(ws.openTabs)
        ? ws.openTabs.filter(t => t === WELCOME_ID || t === SETTINGS_TAB_ID || (isExtTab(t) && EXTENSIONS_ALL.some(x => x.id === extIdFromTab(t))) || state.files.some(f => f.id === t))
        : (state.welcomeDismissed ? [] : [WELCOME_ID]);
      if (!state.openTabs.length && !state.welcomeDismissed) state.openTabs = [WELCOME_ID];
      state.activeTab = state.openTabs.includes(ws.activeTab) ? ws.activeTab : (state.openTabs[0] || null);
      return;
    }
  } catch {}
  // Migrate legacy v1 drafts cleanly so zero user data is ever lost
  try {
    const leg = JSON.parse(localStorage.getItem(LS_LEGACY) || 'null');
    if (leg && Array.isArray(leg.docs) && leg.docs.length) {
      state.files = leg.docs.map(d => ({
        id: d.id || uid(),
        path: sanitizeRelPath(d.name || 'Untitled.txt'),
        name: baseName(d.name || 'Untitled.txt'),
        text: typeof d.text === 'string' ? d.text : '',
        baseline: d.baseline ?? null,
        safUri: null,
        writable: false,
        past: [],
        future: [],
      }));
      state.openTabs = [WELCOME_ID, ...state.files.map(f => f.id)];
      state.activeTab = leg.active && state.files.some(f => f.id === leg.active) ? leg.active : WELCOME_ID;
    }
  } catch {}
}

let saveTimer = null;
function schedulePersist() {
  if (!state.settings.autoSave) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persistWorkspace, 280);
}

function persistWorkspace() {
  try {
    const payload = {
      rootName: state.rootName,
      treeUri: state.treeUri,
      folders: state.folders,
      files: state.files.map(({ id, path, name, text, baseline, safUri, writable }) => ({
        id, path, name, text, baseline, safUri, writable
      })),
      openTabs: state.openTabs,
      activeTab: state.activeTab,
      welcomeDismissed: !!state.welcomeDismissed,
    };
    localStorage.setItem(LS_WS, JSON.stringify(payload));
    return true;
  } catch {
    setStatus('Storage nearly full — save important files via Save As.');
    return false;
  }
}

function persistSettings() {
  try { localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings)); } catch {}
}

function persistNotifPrefs() {
  try { localStorage.setItem(LS_NOTIFS, JSON.stringify(state.notifPrefs)); } catch {}
}

function persistLab() {
  try { localStorage.setItem(LS_LAB, JSON.stringify(state.lab)); } catch {}
}

/* --- BRANDED CONFIRM / INPUT DIALOGS (replaces WebView prompt/confirm, UI-03) --- */
function astraConfirm(message, title = 'Astra Codex', okLabel = 'Confirm') {
  return new Promise((resolve) => {
    const dlg = $('#dlg-confirm');
    if (!dlg) { resolve(false); return; }
    $('#dlg-confirm-title').textContent = title;
    $('#dlg-confirm-msg').textContent = String(message || '');
    $('#dlg-confirm-ok').textContent = okLabel;
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      dlg.close();
      resolve(val);
    };
    $('#dlg-confirm-ok').onclick = () => finish(true);
    $('#dlg-confirm-cancel').onclick = () => finish(false);
    $('#dlg-confirm-x').onclick = () => finish(false);
    dlg.oncancel = (e) => { e.preventDefault(); finish(false); };
    dlg.showModal();
    $('#dlg-confirm-cancel').focus();
  });
}

window.astraConfirm = astraConfirm;

function astraPrompt(label, initial = '', { title = 'Astra Codex', okLabel = 'OK', multiline = false, validate = null, previewName = false, placeholder = '' } = {}) {
  return new Promise((resolve) => {
    const dlg = $('#dlg-input');
    if (!dlg) { resolve(null); return; }
    const field = $('#dlg-input-field');
    const area = $('#dlg-input-area');
    const err = $('#dlg-input-err');
    const active = multiline ? area : field;
    $('#dlg-input-title').textContent = title;
    $('#dlg-input-label').textContent = label;
    $('#dlg-input-ok').textContent = okLabel;
    field.hidden = multiline;
    area.hidden = !multiline;
    active.value = initial;
    active.placeholder = placeholder;
    const preview = $('#dlg-input-preview');
    const refreshPreview = () => {
      preview.hidden = !previewName;
      preview.replaceChildren();
      if (previewName) preview.append(makeExtBadge(active.value.trim()), el('span', '', active.value.trim() ? detectLanguage(active.value.trim()) : 'Enter a file name'));
    };
    active.oninput = refreshPreview;
    refreshPreview();
    err.hidden = true;
    err.textContent = '';
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      dlg.close();
      resolve(val);
    };
    $('#dlg-input-form').onsubmit = (e) => {
      e.preventDefault();
      const val = active.value;
      if (validate) {
        const msg = validate(val);
        if (msg) { err.textContent = msg; err.hidden = false; active.focus(); return; }
      }
      finish(val);
    };
    $('#dlg-input-cancel').onclick = () => finish(null);
    $('#dlg-input-x').onclick = () => finish(null);
    dlg.oncancel = (e) => { e.preventDefault(); finish(null); };
    dlg.showModal();
    active.focus();
    active.select?.();
  });
}

/* --- DEDUPLICATED EVENT BUS & NOTIFICATIONS (UI-10) --- */
function showToast(ev) {
  const host = $('#toast-host');
  if (!host) return;
  const card = el('div', `astra-toast${ev.severity === 'error' ? ' is-error' : ev.severity === 'ok' ? ' is-ok' : ''}`);
  card.setAttribute('role', 'status');
  card.append(el('span', '', ev.message));
  const x = el('button', '', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'Dismiss');
  x.onclick = () => card.remove();
  card.append(x);
  host.append(card);
  while (host.children.length > 3) host.firstElementChild?.remove();
  setTimeout(() => card.remove(), 3400);
}

const eventBus = makeEventBus({
  onToast: showToast,
  onSystem: (ev) => {
    try {
      globalThis.NovaAndroid?.postSystemNotification?.(ev.id, ev.category, 'Astra Codex', ev.message);
    } catch {}
  },
  systemAllowed: () => {
    try {
      const raw = globalThis.NovaAndroid?.getNotificationStatus?.();
      if (!raw) return false;
      return !!JSON.parse(raw).granted;
    } catch { return false; }
  },
  enabled: (cat, type) => {
    if (!state.notifPrefs.inApp) return false;
    if (type === 'app-open') return !!state.notifPrefs.welcomeToast;
    return state.notifPrefs[cat] !== false;
  },
});

function emitAstraEvent(type, publicMessage, category = 'workspace', severity = 'info', explicitId = null) {
  const id = explicitId || `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return eventBus.emit({ id, type, category, severity, publicMessage });
}

function renderNotifSettings() {
  if ($('#notif-inapp')) $('#notif-inapp').checked = !!state.notifPrefs.inApp;
  if ($('#notif-welcome')) $('#notif-welcome').checked = !!state.notifPrefs.welcomeToast;
  if ($('#notif-ai')) $('#notif-ai').checked = !!state.notifPrefs.ai;
  if ($('#notif-runtime')) $('#notif-runtime').checked = !!state.notifPrefs.runtime;
  if ($('#notif-ext')) $('#notif-ext').checked = !!state.notifPrefs.extensions;
  if ($('#notif-workspace')) $('#notif-workspace').checked = !!state.notifPrefs.workspace;

  const osLabel = $('#notif-os-status');
  const enBtn = $('#notif-enable-btn');
  const osBtn = $('#notif-os-settings-btn');
  if (osLabel) {
    if (!globalThis.NovaAndroid?.getNotificationStatus) {
      osLabel.textContent = 'Browser preview (in-app only)';
      if (enBtn) enBtn.disabled = true;
      if (osBtn) osBtn.hidden = true;
    } else {
      try {
        const st = JSON.parse(globalThis.NovaAndroid.getNotificationStatus());
        osLabel.textContent = st.granted ? 'Granted' : 'Permission not granted';
        osLabel.style.color = st.granted ? 'var(--green)' : 'var(--text-muted)';
        if (enBtn) { enBtn.disabled = !!st.granted; enBtn.textContent = st.granted ? 'Notifications enabled' : 'Enable notifications'; }
        if (osBtn) osBtn.hidden = !st.granted;
      } catch {
        osLabel.textContent = 'Unavailable';
      }
    }
  }
  const safLabel = $('#notif-saf-status');
  if (safLabel) {
    safLabel.textContent = state.treeUri ? `Granted (${state.rootName})` : 'Select folder once';
  }
}

function openNotifHistory() {
  const dlg = $('#dlg-notif-history');
  const list = $('#notif-hist-list');
  const filter = $('#notif-hist-filter');
  if (!dlg || !list) return;
  const draw = () => {
    const f = filter?.value || 'all';
    list.replaceChildren();
    const items = eventBus.history.filter(h => f === 'all' || h.category === f);
    if (!items.length) {
      list.append(el('p', 'muted-small', 'No notifications recorded in this session.'));
      return;
    }
    for (const it of items) {
      const card = el('div', 'notif-hist-item');
      const head = el('div', 'notif-hist-head');
      head.append(el('span', '', it.category.toUpperCase()), el('span', '', new Date(it.time).toLocaleTimeString()));
      card.append(head, el('div', '', it.message));
      list.append(card);
    }
  };
  if (filter) filter.onchange = draw;
  $('#notif-hist-clear').onclick = () => { eventBus.clear(); draw(); };
  draw();
  dlg.showModal();
}

function renderAboutMe() {
  const n = $('#about-dev-name');
  const b = $('#about-dev-bio');
  const en = $('#about-edit-name');
  const eb = $('#about-edit-bio');
  if (n) n.textContent = state.aboutMe.name;
  if (b) b.textContent = state.aboutMe.bio;
  if (en && document.activeElement !== en) en.value = state.aboutMe.name;
  if (eb && document.activeElement !== eb) eb.value = state.aboutMe.bio;
}

window.astraNotificationPermissionResult = (res) => {
  renderNotifSettings();
  if (res?.granted) {
    emitAstraEvent('notif-granted', 'System notifications enabled.', 'workspace', 'ok');
  } else {
    emitAstraEvent('notif-denied', 'Notifications stay in-app. You can enable later in App Settings.', 'workspace', 'info');
    if ($('#notif-os-settings-btn')) $('#notif-os-settings-btn').hidden = false;
  }
};

function recordRecent(name, mode, treeUri = null) {
  state.recents = [{ name, mode, treeUri, ts: Date.now() }, ...state.recents.filter(r => !(r.name === name && r.treeUri === treeUri))].slice(0, 6);
  try { localStorage.setItem(LS_RECENTS, JSON.stringify(state.recents)); } catch {}
  renderRecents();
}

/* --- STATUS & LOGGING --- */
function setStatus(msg) {
  const n = $('#st-msg');
  if (n) n.textContent = msg;
}

function renderOutputView() {
  const out = $('#output-log');
  if (!out) return;
  const q = ($('#output-filter')?.value || '').trim().toLowerCase();
  if (!q) {
    out.textContent = state.outputRaw;
  } else {
    out.textContent = state.outputRaw.split('\n').filter(l => l.toLowerCase().includes(q)).join('\n');
  }
  out.classList.toggle('nowrap', !state.outputWrap);
  if (state.outputAutoScroll) out.scrollTop = out.scrollHeight;
}

function logOutput(text, reset = false) {
  state.outputRaw = reset ? String(text) : (state.outputRaw + (state.outputRaw ? '\n' : '') + text);
  renderOutputView();
}

function appendOutputStream(chunk) {
  const s = String(chunk);
  state.outputRaw += s + (s.endsWith('\n') ? '' : '\n');
  renderOutputView();
}

function recordExecHistory(runtime, target, ok, exitCode, elapsedMs) {
  const entry = `${new Date().toLocaleTimeString()} · ${runtime} · ${target} · exit ${exitCode} · ${elapsedMs} ms${ok ? '' : ' (ERR)'}`;
  state.execHistory.unshift(entry);
  state.execHistory = state.execHistory.slice(0, 20);
  const box = $('#output-history');
  if (box) {
    box.replaceChildren(...state.execHistory.map(line => el('div', '', line)));
  }
}

function logDebug(text, reset = false) {
  const out = $('#debug-log');
  if (!out) return;
  out.textContent = reset ? text : (out.textContent + (out.textContent ? '\n' : '') + text);
  out.scrollTop = out.scrollHeight;
}

function logTerm(text, reset = false) {
  const out = $('#term-log');
  if (!out) return;
  out.textContent = reset ? text : (out.textContent + (out.textContent ? '\n' : '') + text);
  out.scrollTop = out.scrollHeight;
}

/* --- ACTIVE FILE HELPERS --- */
const activeFile = () => state.files.find(f => f.id === state.activeTab) || null;
const isDirty = f => f.baseline === null ? f.text.length > 0 : f.text !== f.baseline;

const DEVICON_BASENAME_MAP = {
  'package.json': 'nodejs',
  'androidmanifest.xml': 'android',
  'dockerfile': 'docker',
  '.dockerignore': 'docker',
  'build.gradle': 'gradle',
  'settings.gradle': 'gradle',
  'build.gradle.kts': 'gradle',
  'settings.gradle.kts': 'gradle',
  '.gitignore': 'git',
  '.gitattributes': 'git',
};

const DEVICON_EXT_MAP = {
  py: 'python', pyw: 'python',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  jsx: 'react',
  ts: 'typescript', tsx: 'typescript',
  java: 'java',
  c: 'c', h: 'c',
  cpp: 'cplusplus', cc: 'cplusplus', hpp: 'cplusplus', cxx: 'cplusplus',
  cs: 'csharp',
  html: 'html5', htm: 'html5',
  css: 'css3', scss: 'css3',
  json: 'json',
  sql: 'sqlite', sqlite: 'sqlite', sqlite3: 'sqlite', db: 'sqlite',
  psql: 'postgresql',
  go: 'go', rs: 'rust', rb: 'ruby', php: 'php',
  swift: 'swift', kt: 'kotlin', kts: 'kotlin',
  dart: 'dart', r: 'r',
  sh: 'bash', bash: 'bash',
  md: 'markdown', markdown: 'markdown',
  yml: 'yaml', yaml: 'yaml',
  ipynb: 'jupyter',
};

const DARK_DEVICONS = new Set(['markdown', 'rust', 'gradle', 'github']);

function iconNameForFile(name) {
  const lower = baseName(String(name || '')).toLowerCase();
  if (DEVICON_BASENAME_MAP[lower]) return DEVICON_BASENAME_MAP[lower];
  const ext = extOf(lower);
  return DEVICON_EXT_MAP[ext] || null;
}

function makeExtBadge(name) {
  const iconName = iconNameForFile(name);
  const img = document.createElement('img');
  img.alt = '';
  if (iconName) {
    img.src = `icons/languages/${iconName}.svg`;
    img.className = 'file-svg-icon' + (DARK_DEVICONS.has(iconName) ? ' svg-invert-dark' : '');
  } else {
    img.src = 'icons/action/file-code.svg';
    img.className = 'file-svg-icon svg-action-icon';
  }
  return img;
}

const EXT_DEVICON_MAP = {
  python: 'python', javascript: 'javascript', typescript: 'typescript',
  html: 'html5', css: 'css3', sql: 'sqlite', database: 'sqlite',
  json: 'json', markdown: 'markdown', java: 'java', cpp: 'cplusplus',
  git: 'git', react: 'react', jupyter: 'jupyter', numpy: 'numpy', pandas: 'pandas',
};

function makeExtCatalogIcon(ext, cls = 'ext-row-icon') {
  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  img.src = extensionIconPath(ext);
  img.className = cls;
  return img;
}

function persistLayout() {
  try {
    localStorage.setItem(LS_LAYOUT, JSON.stringify({
      sidebarOpen: !!state.sidebarOpen,
      panelOpen: !!state.panelOpen,
      aiOpen: !!state.aiOpen,
      sizes: state.layoutSizes,
    }));
  } catch {}
}

/* --- LAYOUT & RESPONSIVE --- */
function applyLayout() {
  document.body.classList.toggle('focus-mode', !!state.focusMode);
  const root = document.documentElement;
  const railW = Math.round($('.activity-bar')?.getBoundingClientRect().width || 32);
  const zoom = Number(state.settings.zoom || 1) || 1;
  const vw = Math.round(window.innerWidth / zoom);
  const vh = Math.round(window.innerHeight / zoom);
  const clamped = clampPanels({
    width: vw,
    rail: railW,
    left: state.layoutSizes?.sidebarW || 172,
    right: state.layoutSizes?.aiW || 192,
    editorMin: 300,
    leftOpen: !!state.sidebarOpen,
    rightOpen: !!state.aiOpen,
  });
  if (state.layoutSizes?.sidebarW) root.style.setProperty('--sidebar-w', `${Math.max(130, Math.min(380, state.layoutSizes.sidebarW))}px`);
  if (state.layoutSizes?.aiW) root.style.setProperty('--ai-w', `${Math.max(140, Math.min(380, state.layoutSizes.aiW))}px`);
  if (state.layoutSizes?.bottomH) {
    const bh = clampBottomHeight(vh, state.layoutSizes.bottomH);
    root.style.setProperty('--bottom-h', `${bh}px`);
  }
  const sb = $('#sidebar');
  const bp = $('#bottom-panel');
  const ai = $('#ai-panel');
  sb.classList.toggle('is-collapsed', !state.sidebarOpen);
  sb.classList.toggle('is-overlay', !isPortrait() && !!clamped.leftOverlay);
  bp.classList.toggle('is-collapsed', !state.panelOpen);
  ai.classList.toggle('is-collapsed', !state.aiOpen);
  ai.classList.toggle('is-overlay', !isPortrait() && !!clamped.rightOverlay);
  $('#toggle-sidebar').classList.toggle('is-active', state.sidebarOpen);
  $('#toggle-panel').classList.toggle('is-active', state.panelOpen);
  $('#toggle-ai').classList.toggle('is-active', state.aiOpen);
  $('#toggle-split').classList.toggle('is-active', state.splitOpen);
  $('#secondary-code-pane').hidden = !state.splitOpen;
  $('#resizer-split').hidden = !state.splitOpen;
  const backdrop = $('#drawer-backdrop');
  backdrop.hidden = !(!state.focusMode && ((isPortrait() && (state.sidebarOpen || state.aiOpen)) || clamped.leftOverlay || clamped.rightOverlay));
  if (state.splitOpen) renderSplitPane();
  persistLayout();
}

function applySettings() {
  const root = document.documentElement;
  root.setAttribute('data-density', state.settings.density || 'compact');
  root.style.setProperty('--ui-zoom', String(state.settings.zoom || 1));
  root.style.setProperty('--editor-font-size', `${state.settings.fontSize}px`);
  root.classList.toggle('high-contrast', !!state.settings.contrast);
  const hl = $('#code-highlight');
  const ta = $('#code-input');
  hl.classList.toggle('nowrap', !state.settings.wrap);
  ta.classList.toggle('nowrap', !state.settings.wrap);
  ta.wrap = state.settings.wrap ? 'soft' : 'off';
  ta.style.tabSize = String(state.settings.tabSize);
  hl.style.tabSize = String(state.settings.tabSize);
  $('#line-gutter').hidden = !state.settings.lineNums;
  $('#code-minimap').hidden = !state.settings.minimap;
  $('#st-wrap').textContent = state.settings.wrap ? 'Wrap on' : 'Wrap off';
  if ($('#st-indent')) $('#st-indent').textContent = `Spaces: ${state.settings.tabSize}`;
  // Sync controls
  if ($('#set-density')) $('#set-density').value = state.settings.density || 'compact';
  if ($('#set-zoom')) $('#set-zoom').value = String(state.settings.zoom || 1);
  $('#set-autosave').checked = !!state.settings.autoSave;
  $('#set-wrap').checked = !!state.settings.wrap;
  $('#set-linenums').checked = !!state.settings.lineNums;
  $('#set-minimap').checked = !!state.settings.minimap;
  $('#set-brackets').checked = !!state.settings.brackets;
  $('#set-contrast').checked = !!state.settings.contrast;
  $('#set-fontsize').value = String(state.settings.fontSize);
  $('#set-tabsize').value = String(state.settings.tabSize);
  if ($('#py-stdin') && $('#py-stdin').value !== (state.settings.pyStdin || '')) $('#py-stdin').value = state.settings.pyStdin || '';
  if ($('#sql-keep-db')) $('#sql-keep-db').checked = !!state.settings.sqlKeepDb;
  renderEditor();
}

function selectSettingsSection(section = 'editor') {
  state.settingsSection = section;
  $$('.settings-nav-btn').forEach(b => b.classList.toggle('is-active', b.dataset.setNav === section));
  const q = ($('#center-settings-search')?.value || '').trim().toLowerCase();
  $$('[data-settings-section]').forEach(g => {
    if (q) {
      g.hidden = !g.textContent.toLowerCase().includes(q);
    } else {
      g.hidden = g.dataset.settingsSection !== section;
    }
  });
  const safInfo = $('#set-saf-status');
  if (safInfo) {
    safInfo.textContent = state.treeUri
      ? `Linked SAF workspace: ${state.rootName} (${state.treeUri.slice(0, 64)}${state.treeUri.length > 64 ? '…' : ''}). Reopens automatically on restart.`
      : 'No persistent SAF folder linked yet. Tap Open Folder to grant read/write access once — Astra Codex reopens it automatically on restart.';
  }
  const extSum = $('#set-ext-summary');
  if (extSum) {
    let inst = 0;
    for (const ex of EXTENSIONS_ALL) if (getExt100State(ex).installed) inst++;
    extSum.textContent = `${EXTENSIONS_ALL.length - inst} available · ${inst} installed. Built-in MicroPython, TypeScript 5.8, SQLite 3, JS Sandbox, Live Preview, and Local Git stay ready out of the box.`;
  }
  renderNotifSettings();
  renderAboutMe();
}

function openSettingsTab(section = 'editor') {
  if (!state.openTabs.includes(SETTINGS_TAB_ID)) state.openTabs.push(SETTINGS_TAB_ID);
  state.activeTab = SETTINGS_TAB_ID;
  if ($('#center-settings-search')) $('#center-settings-search').value = '';
  state.settingsSection = section;
  renderAll();
  selectSettingsSection(section);
  schedulePersist();
  if (section === 'ai') renderAiStatus();
}

function openExtDetailTab(extId) {
  if (!EXTENSIONS_ALL.some(x => x.id === extId)) return;
  const tid = extTabId(extId);
  if (!state.openTabs.includes(tid)) state.openTabs.push(tid);
  state.activeTab = tid;
  state.extDetailTab = 'details';
  renderAll();
  renderExtensions();
  schedulePersist();
}

function switchView(view) {
  if (view === 'settings') { openSettingsTab('editor'); return; }
  if (view === 'account') { openSettingsTab('accounts'); return; }
  state.activeView = view;
  $$('.act-btn[data-view]').forEach(b => b.classList.toggle('is-active', b.dataset.view === view));
  $$('.side-view').forEach(s => { s.hidden = s.id !== `view-${view}`; });
  if (!state.sidebarOpen) state.sidebarOpen = true;
  if (isPortrait()) state.aiOpen = false;
  applyLayout();
  if (view === 'scm') refreshGit();
  if (view === 'extensions') renderExtensions();
}

function switchPanel(panel) {
  state.activePanel = panel;
  $$('.ptab').forEach(b => b.classList.toggle('is-active', b.dataset.panel === panel));
  $$('.pview').forEach(v => { v.hidden = v.id !== `pview-${panel}`; });
  if (!state.panelOpen) { state.panelOpen = true; applyLayout(); }
  if (panel === 'problems') renderProblems();
}

/* --- FILE TREE & EXPLORER (with inline create/rename input, UI-03) --- */
function createInlineInputNode(ie, depth = 0) {
  const wrap = el('div', 'tree-inline-wrap');
  wrap.style.paddingLeft = `${10 + depth * 12}px`;
  const row = el('div', 'tree-inline-row');
  if (ie.mode === 'new-folder') row.append(el('span', 'folder-dot'));
  else row.append(makeExtBadge(ie.initial || ''));
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'tree-inline-input';
  inp.value = ie.initial || '';
  inp.placeholder = ie.mode === 'new-folder' ? 'folder-name' : 'File name (include extension)';
  inp.setAttribute('aria-label', ie.mode === 'rename' ? 'Rename file' : (ie.mode === 'new-folder' ? 'New folder name' : 'New file name'));
  inp.autocomplete = 'off';
  inp.spellcheck = false;
  const x = el('button', 'mini-btn', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'Cancel');
  x.onclick = (e) => { e.stopPropagation(); state.inlineEdit = null; renderTree(); };
  row.append(inp, x);
  wrap.append(row);
  if (ie.error) wrap.append(el('div', 'tree-inline-err', ie.error));

  let cancelled = false;
  inp.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      cancelled = true;
      state.inlineEdit = null;
      renderTree();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commitInlineEdit(inp.value);
    }
  };
  inp.onblur = () => {
    if (cancelled || !state.inlineEdit) return;
    setTimeout(() => { if (state.inlineEdit && document.activeElement !== inp) { state.inlineEdit = null; renderTree(); } }, 140);
  };
  queueMicrotask(() => {
    inp.focus();
    const dot = inp.value.lastIndexOf('.');
    if (ie.mode === 'rename' && dot > 0) inp.setSelectionRange(0, dot);
    else inp.select();
  });
  return wrap;
}

let fileClip = null;
function dismissFileMenu() { $('#file-context-menu').hidden = true; }
function showFileMenu(item, x, y) {
  const menu = $('#file-context-menu');
  menu.replaceChildren();
  const parent = item.type === 'folder' ? item.path : dirName(item.file.path);
  const add = (label, glyph, action, disabled = false) => {
    const b = el('button','file-menu-item'); b.type = 'button'; b.disabled = disabled;
    b.append(el('span','file-menu-glyph',glyph),el('span','',label));
    b.onclick = () => { dismissFileMenu(); action(); };
    menu.append(b);
  };
  if (item.type === 'file') {
    const f = item.file;
    add('Copy','⧉',() => { fileClip = { id:f.id, text:f.text, name:f.name, cut:false, tree:state.treeUri }; setStatus('File copied.'); });
    add('Cut','✂',() => { fileClip = { id:f.id, text:f.text, name:f.name, cut:true, tree:state.treeUri }; setStatus('File cut. Paste into a folder to move.'); }, !!f.safUri && !f.writable);
    add('Rename','✎',() => renameFile(f));
  } else {
    add('New File','+',() => promptNewFile(parent));
    add('New Folder','▣',() => promptNewFolder(parent));
  }
  add('Paste','▤',() => void pasteFile(parent), !fileClip);
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(4,Math.min(x,innerWidth-r.width-4))}px`;
  menu.style.top = `${Math.max(4,Math.min(y,innerHeight-r.height-4))}px`;
}
function bindFileMenu(row,item) {
  let timer, sx, sy, fired=false;
  const cancel = () => clearTimeout(timer);
  row.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.button !== 0) return;
    sx=e.clientX; sy=e.clientY; fired=false;
    timer=setTimeout(() => { fired=true; showFileMenu(item,sx,sy); }, 500);
  });
  row.addEventListener('pointermove',e=>{ if(Math.hypot(e.clientX-sx,e.clientY-sy)>8) cancel(); });
  ['pointerup','pointercancel','pointerleave'].forEach(k=>row.addEventListener(k,cancel));
  row.addEventListener('click',e=>{ if(fired){ e.stopImmediatePropagation(); e.preventDefault(); fired=false; } },true);
  row.addEventListener('contextmenu',e=>{e.preventDefault();cancel();fired=true;showFileMenu(item,e.clientX,e.clientY);});
}
async function pasteFile(parent) {
  const c = fileClip;
  if (!c || c.tree !== state.treeUri) { setStatus('Clipboard belongs to another workspace. Copy again.'); return; }
  const reason = validateEntryName(c.name,parent,state.files,state.folders);
  const name = reason ? await astraPrompt('Destination file name',c.name,{title:'Paste File',okLabel:'Paste',validate:v=>validateEntryName(v,parent,state.files,state.folders),previewName:true}) : c.name;
  if (!name) return;
  const path = parent ? parent+'/'+name.trim() : name.trim();
  const source = state.files.find(f=>f.id===c.id);
  if (c.cut && (!source || source.text!==c.text)) { setStatus('Source changed. Cut again.'); return; }
  if (state.treeUri) {
    if (!globalThis.NovaAndroid?.createEntry || (c.cut && (!source?.safUri || !source.writable || !globalThis.NovaAndroid?.deleteEntry))) { setStatus('Workspace write access unavailable.'); return; }
    const reqId=nextReq('paste');
    safPending.set(reqId,{kind:'paste-file',path,text:c.text,cut:c.cut,sourceId:c.id,tree:c.tree});
    globalThis.NovaAndroid.createEntry(reqId,state.treeUri,parent,baseName(path),false,c.text);
    return;
  }
  const f=createVirtualFile(path,c.text,{baseline:c.text});
  if (!f || !persistWorkspace()) { setStatus('Copy could not be saved; original retained.'); return; }
  if (c.cut) {
    state.files=state.files.filter(f=>f.id!==c.id);
    const next=closeTabState(state.openTabs,state.activeTab,c.id);
    state.openTabs=next.tabs;state.activeTab=next.active;fileClip=null;
    persistWorkspace();renderAll();
  }
  setStatus(`Pasted ${path}`);
}
function renderTree() {
  $('#workspace-name').textContent = state.rootName;
  $('#workspace-mode-badge').textContent = state.treeUri ? 'SAF' : 'LOCAL';
  const host = $('#file-tree');
  host.replaceChildren();
  const rootBtn = $('#tree-root-btn');
  rootBtn.oncontextmenu = e => {e.preventDefault();showFileMenu({type:'folder',path:''},e.clientX,e.clientY);};
  if (!rootBtn.dataset.longpressBound) {bindFileMenu(rootBtn,{type:'folder',path:''});rootBtn.dataset.longpressBound='1';}
  const rootExpanded = rootBtn.getAttribute('aria-expanded') !== 'false';
  if (!rootExpanded) return;

  if (state.inlineEdit && (state.inlineEdit.mode === 'new-file' || state.inlineEdit.mode === 'new-folder') && !state.inlineEdit.parentPath) {
    host.append(createInlineInputNode(state.inlineEdit, 0));
  }

  const tree = buildFileTree(state.folders, state.files);
  const drawNodes = (nodes, depth) => {
    for (const n of nodes) {
      const row = document.createElement('div');
      row.className = 'tree-row' + (n.type === 'file' && n.file.id === state.activeTab ? ' is-active' : '');
      row.style.paddingLeft = `${12 + depth * 12}px`;
      row.setAttribute('role', 'treeitem');
      bindFileMenu(row,n);
      if (n.type === 'folder') {
        const closed = state.collapsed.has(n.path);
        row.append(el('span', 'chev', closed ? '▸' : '▾'), el('span', 'folder-dot'), el('span', 'label', n.name));
        row.onclick = () => {
          if (closed) state.collapsed.delete(n.path);
          else state.collapsed.add(n.path);
          renderTree();
        };
        const acts = el('div', 'row-act');
        const addBtn = el('button', '', '+');
        addBtn.title = 'New file in folder';
        addBtn.onclick = (e) => { e.stopPropagation(); state.collapsed.delete(n.path); promptNewFile(n.path); };
        acts.append(addBtn);
        row.append(acts);
        host.append(row);
        if (state.inlineEdit && (state.inlineEdit.mode === 'new-file' || state.inlineEdit.mode === 'new-folder') && state.inlineEdit.parentPath === n.path) {
          host.append(createInlineInputNode(state.inlineEdit, depth + 1));
        }
        if (!closed) drawNodes(n.children, depth + 1);
      } else if (state.inlineEdit && state.inlineEdit.mode === 'rename' && state.inlineEdit.fileId === n.file.id) {
        host.append(createInlineInputNode(state.inlineEdit, depth));
      } else {
        row.append(makeExtBadge(n.name), el('span', 'label', n.name));
        if (isDirty(n.file)) row.append(el('span', 'dirty-dot'));
        const acts = el('div', 'row-act');
        const ren = el('button', '', '✎'); ren.title = 'Rename';
        ren.onclick = (e) => { e.stopPropagation(); renameFile(n.file); };
        const del = el('button', '', '×'); del.title = 'Delete';
        del.onclick = (e) => { e.stopPropagation(); deleteFile(n.file); };
        acts.append(ren, del);
        row.append(acts);
        row.onclick = () => { openTab(n.file.id); if (isPortrait()) { state.sidebarOpen = false; applyLayout(); } };
        host.append(row);
      }
    }
  };
  drawNodes(tree, 0);
}

/* --- TABS & WELCOME (canonical IDs + scroll into view, UI-04/UI-05) --- */
function renderTabs() {
  const list = $('#tabs-list');
  list.replaceChildren();
  let activeNode = null;
  for (const tid of state.openTabs) {
    const isAct = tid === state.activeTab;
    const item = document.createElement('div');
    item.className = 'tab-item' + (isAct ? ' is-active' : '');
    item.setAttribute('role', 'tab');
    item.setAttribute('aria-selected', String(isAct));
    item.dataset.tabId = tid;
    if (tid === WELCOME_ID) {
      item.append(el('span', 'tab-title', 'Welcome'));
    } else if (tid === SETTINGS_TAB_ID) {
      const si = document.createElement('img');
      si.src = 'icons/action/settings.svg'; si.alt = ''; si.className = 'file-svg-icon svg-action-icon';
      item.append(si, el('span', 'tab-title', 'Settings'));
    } else if (isExtTab(tid)) {
      const ext = EXTENSIONS_ALL.find(x => x.id === extIdFromTab(tid));
      if (!ext) continue;
      item.append(makeExtCatalogIcon(ext, 'file-svg-icon'), el('span', 'tab-title', ext.name));
    } else {
      const f = state.files.find(x => x.id === tid);
      if (!f) continue;
      item.append(makeExtBadge(f.name), el('span', 'tab-title', f.name));
      if (isDirty(f)) item.append(el('span', 'dirty-dot'));
    }
    const cls = el('button', 'tab-close', '×');
    cls.type = 'button';
    cls.setAttribute('aria-label', 'Close tab');
    cls.onclick = (e) => { e.stopPropagation(); closeTab(tid); };
    item.append(cls);
    item.onclick = () => {
      state.activeTab = tid;
      renderAll();
      if (state.activeView === 'extensions') renderExtensions();
      schedulePersist();
    };
    list.append(item);
    if (isAct) activeNode = item;
  }
  activeNode?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
}

function renderRecents() {
  const box = $('#recent-list');
  box.replaceChildren();
  if (!state.recents.length) {
    box.append(el('p', 'muted-small', 'No recent workspaces yet.'));
    return;
  }
  for (const r of state.recents.slice(0, 5)) {
    const b = el('button', 'recent-btn');
    b.type = 'button';
    const meta = el('div', 'recent-meta');
    meta.append(el('strong', '', r.name), el('small', '', r.mode === 'saf' ? `Documents / ${r.name}` : 'Sample workspace'));
    const fi = document.createElement('img');
    fi.src = 'icons/action/folder.svg'; fi.alt = ''; fi.className = 'file-svg-icon';
    fi.style.filter = 'brightness(0) saturate(100%) invert(61%) sepia(61%) saturate(1372%) hue-rotate(183deg) brightness(101%) contrast(94%)';
    b.append(fi, meta);
    b.onclick = () => {
      if (r.mode === 'sample') openSampleWorkspace();
      else if (r.treeUri && globalThis.NovaAndroid?.reopenFolder) {
        const reqId = nextReq('reopen');
        safPending.set(reqId, 'folder');
        globalThis.NovaAndroid.reopenFolder(reqId, r.treeUri);
      } else openFolder();
    };
    box.append(b);
  }
}

function dismissWelcomeIfOpen() {
  if (state.openTabs.includes(WELCOME_ID)) {
    state.openTabs = state.openTabs.filter(t => t !== WELCOME_ID);
  }
  state.welcomeDismissed = true;
}

function openTab(id) {
  const special = id === WELCOME_ID || id === SETTINGS_TAB_ID || (isExtTab(id) && EXTENSIONS_ALL.some(x => x.id === extIdFromTab(id)));
  if (!special && !state.files.some(f => f.id === id)) return;
  if (id === WELCOME_ID) {
    state.welcomeDismissed = false;
  } else if (!special) {
    // Opening a real file closes Welcome automatically (UI-05)
    dismissWelcomeIfOpen();
  }
  if (!state.openTabs.includes(id)) state.openTabs.push(id);
  state.activeTab = id;
  renderAll();
  schedulePersist();
  if (!special) $('#code-input').focus();
}

async function closeTab(id) {
  if (id !== WELCOME_ID && id !== SETTINGS_TAB_ID && !isExtTab(id)) {
    const f = state.files.find(x => x.id === id);
    if (f && isDirty(f) && f.text) {
      const ok = await astraConfirm(`Close "${f.name}"? Your unsaved draft remains safely in the workspace Explorer.`, 'Close Editor', 'Close');
      if (!ok) return;
    }
  }
  if (id === WELCOME_ID) state.welcomeDismissed = true;
  const next = closeTabState(state.openTabs, state.activeTab, id);
  state.openTabs = next.tabs;
  state.activeTab = next.active;
  renderAll();
  if (state.activeView === 'extensions') renderExtensions();
  persistWorkspace();
}

/* --- EDITOR, SYNTAX HIGHLIGHTING, GUTTER, AUTOCOMPLETE --- */
let diagTimer = null;
function renderEditor() {
  const isSettings = state.activeTab === SETTINGS_TAB_ID;
  const isExtView = isExtTab(state.activeTab);
  const isWelcome = state.activeTab === WELCOME_ID;
  const f = (isSettings || isExtView || isWelcome || !state.activeTab) ? null : activeFile();
  const isEmpty = !isSettings && !isExtView && !isWelcome && !f;

  $('#welcome-screen').hidden = !isWelcome;
  const emptyScr = $('#empty-editor-screen');
  if (emptyScr) emptyScr.hidden = !isEmpty;
  const setScr = $('#center-settings-screen');
  if (setScr) setScr.hidden = !isSettings;
  const extScr = $('#center-ext-detail');
  if (extScr) extScr.hidden = !isExtView;
  $('#editor-split').hidden = !f;
  $('#breadcrumbs').hidden = !f;
  if (!f && $('#lang-rec-banner')) $('#lang-rec-banner').hidden = true;

  if (isSettings) {
    selectSettingsSection(state.settingsSection || 'editor');
    $('#st-lang').textContent = 'Settings';
    $('#st-pos').textContent = 'Ln 1, Col 1';
    return;
  }
  if (isExtView) {
    renderExtDetailTab(extIdFromTab(state.activeTab));
    $('#st-lang').textContent = 'Extension';
    $('#st-pos').textContent = 'Ln 1, Col 1';
    return;
  }
  if (isWelcome || isEmpty) {
    $('#st-lang').textContent = 'Plain text';
    $('#st-pos').textContent = 'Ln 1, Col 1';
    $('#outline-badge').textContent = '0';
    $('#outline-list').replaceChildren(el('p', 'muted-small', 'Open a code file to view symbols.'));
    return;
  }
  $('#crumb-path').textContent = `${state.rootName} › ${f.path}`;
  $('#st-lang').textContent = detectLanguage(f.name);
  renderLangRecBanner(f);

  const ta = $('#code-input');
  if (ta.value !== f.text) ta.value = f.text;
  paintHighlight(f);
  renderGutter(f);
  renderMinimap(f);
  renderOutline(f);
  updateCursorStatus();
  if (state.splitOpen) renderSplitPane();
  clearTimeout(diagTimer);
  diagTimer = setTimeout(renderProblems, 200);
}

function paintHighlight(f) {
  const ext = extOf(f.name);
  const pre = $('#code-highlight');
  const lines = f.text.split('\n');
  const frag = document.createDocumentFragment();
  const cap = Math.min(lines.length, 1500);
  for (let i = 0; i < cap; i++) {
    const tokens = tokenizeLine(lines[i], ext);
    for (const tok of tokens) {
      if (tok.type === 'plain') frag.append(tok.value);
      else frag.append(el('span', `hl-${tok.type}`, tok.value));
    }
    if (i < lines.length - 1) frag.append('\n');
  }
  if (lines.length > cap) frag.append(lines.slice(cap).join('\n'));
  pre.replaceChildren(frag);
  syncScroll();
}

function renderGutter(f) {
  const gutter = $('#line-gutter');
  if (gutter.hidden) return;
  const count = f.text.split('\n').length;
  const curLine = lineColFromOffset(f.text, $('#code-input').selectionStart || 0).line;
  const lineSev = new Map();
  for (const it of state.lastDiagnostics) {
    if (!it || !it.line) continue;
    const prev = lineSev.get(it.line);
    if (it.severity === 'error') lineSev.set(it.line, 'has-err');
    else if (it.severity === 'warning' && prev !== 'has-err') lineSev.set(it.line, 'has-warn');
  }
  const frag = document.createDocumentFragment();
  const cap = Math.min(count, 2000);
  for (let i = 1; i <= cap; i++) {
    const classes = [];
    if (i === curLine) classes.push('is-cur');
    const sev = lineSev.get(i);
    if (sev) classes.push(sev);
    frag.append(el('div', classes.join(' '), String(i)));
  }
  gutter.replaceChildren(frag);
  gutter.scrollTop = $('#code-input').scrollTop;
}

function renderMinimap(f) {
  const mm = $('#code-minimap');
  if (mm.hidden) return;
  const frag = document.createDocumentFragment();
  const lines = f.text.split('\n');
  const stride = Math.max(1,Math.ceil(lines.length/150));
  for (let i=0;i<lines.length;i+=stride) {
    const row=lines[i];
    const sp = document.createElement('span');
    sp.style.width = `${Math.min(40, Math.max(4, Math.ceil(row.trim().length * 0.55)))}px`;
    sp.style.marginLeft = `${Math.min(14, (row.match(/^[ ]*/) || [''])[0].length * 1.5)}px`;
    frag.append(sp);
  }
  mm.replaceChildren(frag);
  mm.onclick = ev => {const ta=$('#code-input');const rect=mm.getBoundingClientRect(); ta.scrollTop=Math.max(0,Math.min(1,(ev.clientY-rect.top)/rect.height))*(ta.scrollHeight-ta.clientHeight); syncScroll();};
}

function renderOutline(f) {
  const list = $('#outline-list');
  const syms = extractSymbols(f.text).slice(0, 60);
  $('#outline-badge').textContent = String(syms.length);
  list.replaceChildren();
  if (!syms.length) {
    list.append(el('p', 'muted-small', 'No symbols detected.'));
    return;
  }
  for (const s of syms) {
    const b = el('button', 'outline-item');
    b.type = 'button';
    b.append(el('span', '', s.name), el('small', '', `:${s.line}`));
    b.onclick = () => jumpToLine(f.id, s.line, s.col || 1);
    list.append(b);
  }
}

function renderSplitPane() {
  const f = activeFile();
  const sel = $('#split-mode');
  const title = $('#split-title');
  const pre = $('#split-content');
  if (sel) {
    const desired = state.splitMode === 'diff' || state.files.some(x => x.id === state.splitMode)
      ? state.splitMode : 'diff';
    state.splitMode = desired;
    sel.replaceChildren();
    const diffOpt = el('option', '', 'Diff vs Baseline');
    diffOpt.value = 'diff';
    sel.append(diffOpt);
    for (const wf of state.files) {
      if (f && wf.id === f.id) continue;
      const opt = el('option', '', wf.path);
      opt.value = wf.id;
      sel.append(opt);
    }
    sel.value = desired;
  }
  if (!f) { title.textContent = 'Split View'; pre.textContent = 'Open a file to compare.'; return; }
  if (state.splitMode !== 'diff') {
    const other = state.files.find(x => x.id === state.splitMode);
    if (other) {
      title.textContent = `Reference: ${other.path}`;
      pre.textContent = other.text || '(empty file)';
      return;
    }
  }
  if (f.baseline !== null && f.baseline !== f.text) {
    title.textContent = `Diff: ${f.name} (baseline ↔ draft)`;
    const diff = previewDifference(f.baseline, f.text).split('\n');
    const frag = document.createDocumentFragment();
    for (const line of diff) {
      const cls = line.startsWith('+') ? 'diff-add' : (line.startsWith('−') ? 'diff-del' : '');
      frag.append(el('span', cls, line + '\n'));
    }
    pre.replaceChildren(frag);
  } else {
    title.textContent = `Read-only Snapshot: ${f.name}`;
    pre.textContent = f.text || '(empty file)';
  }
}

function updateCursorStatus() {
  const f = activeFile();
  if (!f) return;
  const ta = $('#code-input');
  const { line, col } = lineColFromOffset(f.text, ta.selectionStart || 0);
  const sel = Math.abs((ta.selectionEnd || 0) - (ta.selectionStart || 0));
  $('#st-pos').textContent = sel ? `Ln ${line}, Col ${col} (${sel} sel)` : `Ln ${line}, Col ${col}`;
  renderGutter(f);
}

function syncScroll() {
  const ta = $('#code-input');
  const hl = $('#code-highlight');
  const gt = $('#line-gutter');
  hl.scrollTop = ta.scrollTop;
  hl.scrollLeft = ta.scrollLeft;
  gt.scrollTop = ta.scrollTop;
}

function mutateFileText(f, nextText, selStart = null, selEnd = null) {
  if (byteLen(nextText) > MAX_BYTES) {
    setStatus('File exceeds 256 KiB UTF-8 limit.');
    $('#code-input').value = f.text;
    return false;
  }
  if (nextText !== f.text) {
    f.past.push(f.text);
    if (f.past.length > 40) f.past.shift();
    f.future = [];
    f.text = nextText;
  }
  const ta = $('#code-input');
  if (ta.value !== nextText) ta.value = nextText;
  if (selStart !== null) ta.setSelectionRange(selStart, selEnd ?? selStart);
  paintHighlight(f);
  renderGutter(f);
  renderMinimap(f);
  renderOutline(f);
  renderTabs();
  renderTree();
  updateCursorStatus();
  if (state.splitOpen) renderSplitPane();
  schedulePersist();
  clearTimeout(diagTimer);
  if (state.tsDiagnostics.fileId === f.id) state.tsDiagnostics = { fileId: null, items: [] };
  diagTimer = setTimeout(renderProblems, 200);
  if ($('#dlg-preview')?.open && $('#preview-autorefresh')?.checked) {
    clearTimeout(previewRefreshTimer);
    previewRefreshTimer = setTimeout(() => { if ($('#dlg-preview')?.open) openPreview(true); }, 350);
  }
  return true;
}

let previewRefreshTimer = null;

function jumpToLine(fileId, line, col = 1) {
  if (!state.openTabs.includes(fileId)) state.openTabs.push(fileId);
  state.activeTab = fileId;
  renderAll();
  const f = activeFile();
  if (!f) return;
  const rows = f.text.split('\n');
  const li = Math.max(0, Math.min(rows.length - 1, line - 1));
  const off = rows.slice(0, li).reduce((n, r) => n + r.length + 1, 0) + Math.max(0, Math.min(rows[li].length, col - 1));
  const ta = $('#code-input');
  ta.focus();
  ta.setSelectionRange(off, off);
  const lh = state.settings.fontSize * 1.5;
  ta.scrollTop = Math.max(0, (li - 3) * lh);
  syncScroll();
  updateCursorStatus();
}

/* --- AUTOCOMPLETE (cursor-anchored, rich contextual objects, stale-safe) --- */
function hideSuggest() {
  state.suggestItems = [];
  state.suggestFileId = null;
  state.suggestCaret = -1;
  $('#suggest-popup').hidden = true;
}

let caretMirrorEl = null;
function measureTextareaCaret(ta, pos) {
  const cs = getComputedStyle(ta);
  if (!caretMirrorEl) {
    caretMirrorEl = document.createElement('div');
    caretMirrorEl.setAttribute('aria-hidden', 'true');
    Object.assign(caretMirrorEl.style, {
      position: 'fixed', top: '-9999px', left: '-9999px',
      visibility: 'hidden', pointerEvents: 'none', overflow: 'hidden',
    });
    document.body.appendChild(caretMirrorEl);
  }
  const props = [
    'boxSizing', 'fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'letterSpacing',
    'lineHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'textIndent', 'textTransform', 'wordSpacing', 'tabSize', 'whiteSpace', 'overflowWrap',
    'wordBreak',
  ];
  for (const p of props) caretMirrorEl.style[p] = cs[p];
  caretMirrorEl.style.width = `${ta.clientWidth}px`;
  const text = ta.value.slice(0, Math.max(0, Math.min(ta.value.length, pos)));
  const span = document.createElement('span');
  span.textContent = ta.value.slice(pos, pos + 1) || '\u200b';
  caretMirrorEl.textContent = text;
  caretMirrorEl.appendChild(span);
  const fSize = Math.max(10, parseFloat(cs.fontSize) || 12);
  const lh = parseFloat(cs.lineHeight) || fSize * 1.5;
  const top = span.offsetTop - (ta.scrollTop || 0);
  const left = span.offsetLeft - (ta.scrollLeft || 0);
  return { top, left, lh };
}

function positionSuggestNearCaret(ta, pop) {
  const wrap = ta.parentElement;
  if (!wrap) return;
  const { top: caretTop, left: caretLeft, lh } = measureTextareaCaret(ta, ta.selectionStart || 0);
  const taRect = ta.getBoundingClientRect();
  const wrapRect = wrap.getBoundingClientRect();
  const relTop = caretTop + (taRect.top - wrapRect.top);
  const relLeft = caretLeft + (taRect.left - wrapRect.left);
  const wrapW = wrap.clientWidth || 400;
  const wrapH = wrap.clientHeight || 220;
  const popW = Math.min(280, Math.max(180, pop.offsetWidth || 220));
  const popH = Math.min(176, Math.max(40, pop.offsetHeight || ((state.suggestItems.length || 1) * 26 + 8)));
  const left = Math.max(6, Math.min(relLeft, wrapW - popW - 6));
  const belowTop = relTop + lh + 2;
  const top = (belowTop + popH <= wrapH - 6) ? belowTop : Math.max(4, relTop - popH - 2);
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function showSuggest(force = false) {
  const f = activeFile();
  if (!f) { hideSuggest(); return; }
  const ta = $('#code-input');
  const caret = ta.selectionStart || 0;
  const { prefix, items } = getRichCompletions(f.text, caret, extOf(f.name));
  if ((!force && prefix.length < 2) || !items.length) { hideSuggest(); return; }
  state.suggestPrefix = prefix;
  state.suggestItems = items;
  state.suggestFileId = f.id;
  state.suggestCaret = caret;
  state.suggestIdx = 0;
  const pop = $('#suggest-popup');
  pop.replaceChildren();
  items.forEach((it, idx) => {
    const b = el('button', 'suggest-item' + (idx === 0 ? ' is-active' : ''));
    b.type = 'button';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    const main = el('span', 'suggest-item-main');
    const badge = el('span', `suggest-kind is-${it.kind}`, it.kind === 'builtin' ? 'fn' : it.kind === 'symbol' ? 'id' : 'kw');
    main.append(badge, el('span', '', it.label));
    b.append(main, el('span', 'suggest-detail', it.detail));
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = () => acceptSuggest(it);
    pop.append(b);
  });
  pop.hidden = false;
  positionSuggestNearCaret(ta, pop);
}

function acceptSuggest(choice) {
  const f = activeFile();
  if (!f) { hideSuggest(); return; }
  const ta = $('#code-input');
  const cur = ta.selectionStart || 0;
  // Reject stale popup from a different file or moved caret
  if (state.suggestFileId && (state.suggestFileId !== f.id || state.suggestCaret !== cur)) {
    hideSuggest();
    return;
  }
  const text = typeof choice === 'string' ? choice : (choice?.insertText || choice?.label || '');
  const start = typeof choice === 'object' && Number.isFinite(choice?.start) ? choice.start : (cur - state.suggestPrefix.length);
  const end = typeof choice === 'object' && Number.isFinite(choice?.end) ? choice.end : cur;
  if (!text || start < 0 || end < start) { hideSuggest(); return; }
  const next = f.text.slice(0, start) + text + f.text.slice(end);
  mutateFileText(f, next, start + text.length, start + text.length);
  hideSuggest();
  ta.focus();
}

/* --- FILE OPERATIONS (SAF + LOCAL) --- */
function createVirtualFile(relPath, text = '', meta = {}) {
  const clean = sanitizeRelPath(relPath);
  if (!clean) return null;
  const existing = state.files.find(f => f.path === clean);
  if (existing) { openTab(existing.id); return existing; }
  const d = dirName(clean);
  if (d && !state.folders.includes(d)) state.folders.push(d);
  const f = {
    id: uid(),
    path: clean,
    name: baseName(clean),
    text,
    baseline: meta.baseline ?? null,
    safUri: meta.safUri ?? null,
    writable: !!meta.writable,
    past: [],
    future: [],
  };
  state.files.push(f);
  openTab(f.id);
  persistWorkspace();
  return f;
}

function commitInlineEdit(rawInput) {
  const ie = state.inlineEdit;
  if (!ie) return;
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    state.inlineEdit = { ...ie, initial: rawInput, error: 'Enter a valid name.' };
    renderTree();
    return;
  }
  if (/[/\\:\0]/.test(trimmed) && ie.mode === 'rename') {
    state.inlineEdit = { ...ie, initial: rawInput, error: 'Name cannot contain slashes.' };
    renderTree();
    return;
  }
  const relRaw = (ie.parentPath && !trimmed.includes('/')) ? `${ie.parentPath}/${trimmed}` : trimmed;
  const clean = sanitizeRelPath(relRaw);
  if (!clean) {
    state.inlineEdit = { ...ie, initial: rawInput, error: 'Invalid path.' };
    renderTree();
    return;
  }
  if (ie.mode === 'new-file') {
    if (state.files.some(f => f.path.toLowerCase() === clean.toLowerCase())) {
      state.inlineEdit = { ...ie, initial: rawInput, error: 'File already exists.' };
      renderTree();
      return;
    }
    state.inlineEdit = null;
    if (state.treeUri && globalThis.NovaAndroid?.createEntry) {
      const reqId = nextReq('cf');
      safPending.set(reqId, { kind: 'create-file', path: clean });
      globalThis.NovaAndroid.createEntry(reqId, state.treeUri, dirName(clean), baseName(clean), false, '');
      setStatus(`Creating ${clean}...`);
    } else {
      createVirtualFile(clean, '');
      setStatus(`Created ${clean}`);
      emitAstraEvent('file-created', `Created ${baseName(clean)}.`, 'workspace', 'ok');
    }
    return;
  }
  if (ie.mode === 'new-folder') {
    if (state.folders.some(fp => fp.toLowerCase() === clean.toLowerCase())) {
      state.inlineEdit = { ...ie, initial: rawInput, error: 'Folder already exists.' };
      renderTree();
      return;
    }
    state.inlineEdit = null;
    if (state.treeUri && globalThis.NovaAndroid?.createEntry) {
      const reqId = nextReq('cd');
      safPending.set(reqId, { kind: 'create-folder', path: clean });
      globalThis.NovaAndroid.createEntry(reqId, state.treeUri, dirName(clean), baseName(clean), true, '');
      setStatus(`Creating folder ${clean}...`);
    } else {
      state.folders.push(clean);
      renderTree();
      persistWorkspace();
      setStatus(`Created folder ${clean}`);
      emitAstraEvent('folder-created', `Created folder ${baseName(clean)}.`, 'workspace', 'ok');
    }
    return;
  }
  if (ie.mode === 'rename') {
    const f = state.files.find(x => x.id === ie.fileId);
    if (!f) { state.inlineEdit = null; renderTree(); return; }
    const safe = baseName(sanitizeRelPath(trimmed));
    if (!safe) {
      state.inlineEdit = { ...ie, initial: rawInput, error: 'Invalid file name.' };
      renderTree();
      return;
    }
    const d = dirName(f.path);
    const nextPath = d ? `${d}/${safe}` : safe;
    if (nextPath !== f.path && state.files.some(x => x.id !== f.id && x.path.toLowerCase() === nextPath.toLowerCase())) {
      state.inlineEdit = { ...ie, initial: rawInput, error: 'A file with that name exists.' };
      renderTree();
      return;
    }
    state.inlineEdit = null;
    if (f.safUri && globalThis.NovaAndroid?.renameEntry) {
      const reqId = nextReq('rn');
      safPending.set(reqId, { kind: 'rename', id: f.id, newName: safe });
      globalThis.NovaAndroid.renameEntry(reqId, f.safUri, safe);
    } else {
      f.name = safe;
      f.path = nextPath;
      renderAll(); persistWorkspace();
      setStatus(`Renamed to ${f.path}`);
      emitAstraEvent('file-renamed', `Renamed to ${safe}.`, 'workspace', 'info');
    }
  }
}

async function promptEntry(mode, parentFolder = '', f = null) {
  if (typeof parentFolder !== 'string' || $('#dlg-input').open) return;
  state.sidebarOpen = true;
  if (state.activeView !== 'explorer') switchView('explorer');
  applyLayout();
  const title = mode === 'rename' ? 'Rename File' : mode === 'new-folder' ? 'New Folder' : 'New File';
  const validate = raw => validateEntryName(raw, parentFolder, state.files, state.folders, f?.id);
  const name = await astraPrompt(mode === 'new-folder' ? 'Folder name' : 'File name', f?.name || '', {
    title, okLabel: mode === 'rename' ? 'Rename' : 'Create', validate,
    previewName: mode !== 'new-folder', placeholder: mode === 'new-folder' ? 'Enter folder name' : 'Enter name and extension'
  });
  if (name === null) return;
  $('#tree-root-btn').setAttribute('aria-expanded', 'true');
  $('#tree-root-btn').querySelector('.chev').textContent = '▾';
  for (let d = parentFolder; d; d = dirName(d)) state.collapsed.delete(d);
  state.inlineEdit = { mode, parentPath: parentFolder, fileId: f?.id, initial: name, error: '' };
  commitInlineEdit(name);
}
function promptNewFile(parentFolder = '') { return promptEntry('new-file', parentFolder); }
function promptNewFolder(parentFolder = '') { return promptEntry('new-folder', parentFolder); }

function openFile() {
  if (globalThis.NovaAndroid?.openDocument) {
    const reqId = nextReq('od');
    safPending.set(reqId, 'open-doc');
    globalThis.NovaAndroid.openDocument(reqId);
  } else {
    $('#fallback-file-picker').click();
  }
}

function openFolder() {
  if (globalThis.NovaAndroid?.openFolder) {
    const reqId = nextReq('of');
    safPending.set(reqId, 'folder');
    globalThis.NovaAndroid.openFolder(reqId);
  } else {
    logOutput('Folder tree picker (ACTION_OPEN_DOCUMENT_TREE) requires Android SAF. In browser testing, use "Open Sample Workspace" or "Open File...".', true);
    switchPanel('output');
    setStatus('Open Folder uses Android SAF on device.');
  }
}

function openSampleWorkspace() {
  const sample = createSampleWorkspace();
  state.rootName = sample.rootName;
  state.treeUri = null;
  state.folders = [...sample.folders];
  state.files = sample.files.map(sf => ({
    id: uid(),
    path: sf.path,
    name: sf.name,
    text: sf.text,
    baseline: sf.text,
    safUri: null,
    writable: false,
    past: [],
    future: [],
  }));
  state.welcomeDismissed = true;
  state.openTabs = [state.files[0].id];
  state.activeTab = state.files[0].id;
  state.collapsed.clear();
  recordRecent(sample.rootName, 'sample');
  logOutput(`Opened ${sample.rootName} · ${sample.files.length} file(s). Click Run on main.py, schema.sql, or index.html.`, true);
  setStatus(`Opened ${sample.rootName} · ${sample.files.length} file(s).`);
  renderAll();
  persistWorkspace();
}

function saveActive() {
  const f = activeFile();
  if (!f) return;
  if (f.safUri && f.writable && globalThis.NovaAndroid?.saveToUri) {
    const reqId = nextReq('sv');
    safPending.set(reqId, { kind: 'save', id: f.id, text: f.text });
    globalThis.NovaAndroid.saveToUri(reqId, f.safUri, f.text);
    setStatus(`Saving ${f.name}...`);
    return;
  }
  if (f.safUri || state.treeUri) {
    setStatus('Storage access unavailable. Reconnect workspace or choose Save As explicitly.');
    return;
  }
  const previous = f.baseline;
  f.baseline = f.text;
  if (!persistWorkspace()) { f.baseline = previous; return; }
  renderTabs(); renderTree();
  setStatus(`Saved ${f.name} in local workspace.`);
  emitAstraEvent('file-saved', 'File saved locally.', 'workspace', 'ok');
}

function saveAsActive() {
  const f = activeFile();
  if (!f) return;
  if (globalThis.NovaAndroid?.saveCopy) {
    globalThis.NovaAndroid.saveCopy(f.id, f.name, f.text);
    return;
  }
  const blob = new Blob([f.text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = f.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  f.baseline = f.text;
  renderTabs(); renderTree(); persistWorkspace();
  setStatus(`Saved copy: ${f.name}`);
  emitAstraEvent('file-saved', 'File saved locally.', 'workspace', 'ok');
}

function renameFile(f) {
  if (!f) return;
  return promptEntry('rename', dirName(f.path), f);
}

async function deleteFile(f) {
  if (!f) return;
  const ok = await astraConfirm(`Delete "${f.path}" from this workspace?`, 'Delete File', 'Delete');
  if (!ok) return;
  if (f.safUri && globalThis.NovaAndroid?.deleteEntry) {
    const reqId = nextReq('dl');
    safPending.set(reqId, { kind: 'delete', id: f.id });
    globalThis.NovaAndroid.deleteEntry(reqId, f.safUri);
  } else {
    state.files = state.files.filter(x => x.id !== f.id);
    await closeTab(f.id);
    renderAll(); persistWorkspace();
    setStatus(`Deleted ${f.path}`);
    emitAstraEvent('file-deleted', 'File deleted.', 'workspace', 'info');
  }
}

/* --- SAF CALLBACKS --- */
window.astraOpenFileResult = (res) => {
  if (!res?.ok) { setStatus(res?.error === 'Canceled' ? 'Open canceled.' : `Open error: ${res?.error || 'failed'}`); return; }
  createVirtualFile(res.name, res.text || '', { baseline: res.text || '', safUri: res.uri, writable: !!res.writable });
  setStatus(`Opened ${res.name}${res.writable ? '' : ' (read-only)'}`);
  emitAstraEvent('file-opened', `Opened ${res.name}.`, 'workspace', 'info');
};

window.astraOpenFolderResult = (res) => {
  const pendingCtx = safPending.get(res?.reqId);
  safPending.delete(res?.reqId);
  const silentRestore = pendingCtx === 'auto-restore';
  if (!res?.ok) {
    if (res?.permissionRevoked) {
      setStatus('Folder access revoked — tap Open Folder to re-grant.');
      logOutput('[SAF] Persisted folder permission was revoked by Android. Tap Open Folder to select it again.', true);
      emitAstraEvent('saf-revoked', 'Folder access revoked. Re-select in Open Folder.', 'workspace', 'error');
    } else if (!silentRestore) {
      setStatus(res?.error === 'Canceled' ? 'Folder open canceled.' : `Folder error: ${res?.error || 'failed'}`);
    }
    return;
  }
  const sameTree = Boolean(state.treeUri && res.treeUri && state.treeUri === res.treeUri);
  const prevByPath = new Map(state.files.map(f => [f.path, f]));
  const prevActivePath = activeFile()?.path || null;
  const prevOpenPaths = state.openTabs
    .map(id => (id === WELCOME_ID ? WELCOME_ID : state.files.find(f => f.id === id)?.path))
    .filter(Boolean);

  state.rootName = res.name || 'Workspace';
  state.treeUri = res.treeUri || null;
  state.folders = (res.folders || []).map(x => sanitizeRelPath(x.path));
  state.files = (res.files || []).map(x => {
    const cleanPath = sanitizeRelPath(x.path);
    const prev = sameTree ? prevByPath.get(cleanPath) : null;
    const diskText = x.text || '';
    const keepUnsavedDraft = prev && isDirty(prev) && prev.text !== diskText;
    return {
      id: prev ? prev.id : uid(),
      path: cleanPath,
      name: baseName(x.name || x.path),
      text: keepUnsavedDraft ? prev.text : diskText,
      baseline: diskText,
      safUri: x.uri,
      writable: !!x.writable,
      past: prev ? prev.past : [],
      future: prev ? prev.future : [],
    };
  });

  if (sameTree && prevOpenPaths.length) {
    const restoredTabs = prevOpenPaths
      .map(p => (p === WELCOME_ID ? null : state.files.find(f => f.path === p)?.id))
      .filter(Boolean);
    state.openTabs = restoredTabs.length ? restoredTabs : (state.files[0] ? [state.files[0].id] : []);
    const restoredActive = prevActivePath ? state.files.find(f => f.path === prevActivePath)?.id : null;
    state.activeTab = restoredActive && state.openTabs.includes(restoredActive)
      ? restoredActive
      : (state.openTabs[0] ?? null);
  } else {
    // Opening a folder closes Welcome cleanly, even if empty (UI-05)
    const opened = completeOpen({ tabs: state.openTabs, active: state.activeTab }, state.files[0]?.id || null, true, WELCOME_ID);
    state.openTabs = opened.tabs;
    state.activeTab = opened.active;
  }
  state.welcomeDismissed = true;
  recordRecent(state.rootName, 'saf', state.treeUri);
  logOutput(`${silentRestore ? 'Auto-restored' : 'Opened'} ${state.rootName} · ${state.files.length} file(s).`, true);
  setStatus(`${silentRestore ? 'Restored' : 'Opened'} ${state.rootName} · ${state.files.length} file(s).`);
  emitAstraEvent(
    silentRestore ? 'ws-restored' : 'ws-opened',
    `${silentRestore ? 'Workspace restored' : 'Workspace opened'} (${state.files.length} files).`,
    'workspace',
    'ok',
    silentRestore ? `ws-restored-${state.rootName}` : null
  );
  renderAll();
  persistWorkspace();
};

window.astraActionResult = (res) => {
  const ctx = safPending.get(res?.reqId);
  safPending.delete(res?.reqId);
  if (!res?.ok) { setStatus(`SAF error: ${res?.error || 'operation failed'}`); return; }
  if (!ctx) return;
  if (ctx.kind === 'paste-file') {
    if (ctx.tree !== state.treeUri) { setStatus('Copied into previous workspace; reopen it to refresh.'); return; }
    const path = dirName(ctx.path) ? dirName(ctx.path)+'/'+(res.name || baseName(ctx.path)) : (res.name || baseName(ctx.path));
    createVirtualFile(path,ctx.text,{baseline:ctx.text,safUri:res.uri,writable:true});
    const original=state.files.find(f=>f.id===ctx.sourceId);
    if (ctx.cut && original?.safUri && original.text===ctx.text) {
      const reqId=nextReq('move');safPending.set(reqId,{kind:'delete',id:original.id});
      globalThis.NovaAndroid.deleteEntry(reqId,original.safUri);fileClip=null;
    }
    setStatus(`Pasted ${path}`); return;
  }
  if (ctx.kind === 'save') {
    const f = state.files.find(x => x.id === ctx.id);
    if (f && f.text === ctx.text) { f.baseline = ctx.text; renderTabs(); renderTree(); persistWorkspace(); }
    setStatus('Saved to Android storage.');
  } else if (ctx.kind === 'create-file') {
    const actual = dirName(ctx.path) ? dirName(ctx.path)+'/'+(res.name || baseName(ctx.path)) : (res.name || baseName(ctx.path));
    createVirtualFile(actual, '', { baseline: '', safUri: res.uri, writable: true });
    setStatus(`Created ${ctx.path}`);
  } else if (ctx.kind === 'create-folder') {
    const actual = dirName(ctx.path) ? dirName(ctx.path)+'/'+(res.name || baseName(ctx.path)) : (res.name || baseName(ctx.path));
    if (!state.folders.includes(actual)) state.folders.push(actual);
    renderTree(); persistWorkspace();
    setStatus(`Created folder ${ctx.path}`);
  } else if (ctx.kind === 'rename') {
    const f = state.files.find(x => x.id === ctx.id);
    if (f) {
      const d = dirName(f.path);
      f.name = res.name || ctx.newName;
      f.path = d ? `${d}/${f.name}` : f.name;
      f.safUri = res.uri || f.safUri;
      renderAll(); persistWorkspace();
      setStatus(`Renamed to ${f.path}`);
    }
  } else if (ctx.kind === 'delete') {
    state.files = state.files.filter(x => x.id !== ctx.id);
    closeTab(ctx.id); renderAll(); persistWorkspace();
    setStatus('Deleted from Android storage.');
  }
};

window.novaSaveResult = (savedId, previous, ok) => {
  const f = state.files.find(x => x.id === savedId);
  if (ok && f && f.text === previous) { f.baseline = previous; renderTabs(); renderTree(); persistWorkspace(); }
  setStatus(ok ? 'Copy saved.' : 'Save canceled. Draft unchanged.');
};

/* --- SAVE / EXPORT HELPERS --- */
function downloadOrSaveText(reqId, fileName, text, mime = 'text/plain;charset=utf-8') {
  if (globalThis.NovaAndroid?.saveCopy) {
    globalThis.NovaAndroid.saveCopy(reqId, fileName, text);
    return;
  }
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function uint8ToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function exportWorkspaceZip() {
  if (!state.files.length) { setStatus('No workspace files to export.'); return; }
  const bytes = buildZipBytes(state.files);
  if (bytes.length > 4 * 1024 * 1024) {
    setStatus('Workspace ZIP exceeds 4 MiB export limit.');
    return;
  }
  const zipName = `${(state.rootName || 'astra-codex').replace(/[^A-Za-z0-9._-]+/g, '_')}.zip`;
  if (globalThis.NovaAndroid?.saveBase64Copy) {
    globalThis.NovaAndroid.saveBase64Copy('zip-export', zipName, uint8ToBase64(bytes));
    setStatus(`Exporting ${zipName} (${bytes.length} bytes)...`);
    return;
  }
  const blob = new Blob([bytes], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = zipName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus(`Exported ${zipName} (${state.files.length} files, ${bytes.length} bytes).`);
}

function importWorkspaceZip() {
  const picker = $('#fallback-zip-picker');
  if (picker) picker.click();
  else setStatus('ZIP picker unavailable.');
}

async function handleZipFileSelection(file) {
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    setStatus('ZIP exceeds 4 MiB import safety limit.');
    logOutput(`[ZIP Import] Rejected ${file.name}: exceeds 4 MiB limit.`, true);
    switchPanel('output');
    return;
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entries = await parseZipBytes(bytes);
    if (!entries.length) {
      setStatus('ZIP contained no supported UTF-8 text files.');
      return;
    }
    const conflicts = entries.filter(en => state.files.some(x => x.path === sanitizeRelPath(en.path))).length;
    let overwrite = false;
    if (conflicts > 0) {
      overwrite = await astraConfirm(`ZIP contains ${conflicts} file(s) that already exist in this workspace. Overwrite them? Choose Cancel to import only new files.`, 'Import ZIP Conflicts', 'Overwrite');
    }
    let added = 0;
    let updated = 0;
    let firstId = null;
    for (const en of entries) {
      const clean = sanitizeRelPath(en.path);
      if (!clean) continue;
      const existing = state.files.find(x => x.path === clean);
      if (existing) {
        if (overwrite) {
          existing.past.push(existing.text);
          existing.text = en.text;
          existing.baseline = en.text;
          updated++;
          if (!firstId) firstId = existing.id;
        }
      } else {
        const d = dirName(clean);
        if (d && !state.folders.includes(d)) state.folders.push(d);
        const nf = {
          id: uid(),
          path: clean,
          name: baseName(clean),
          text: en.text,
          baseline: en.text,
          safUri: null,
          writable: false,
          past: [],
          future: [],
        };
        state.files.push(nf);
        added++;
        if (!firstId) firstId = nf.id;
      }
    }
    if (firstId) openTab(firstId);
    renderTree();
    renderTabs();
    renderEditor();
    persistWorkspace();
    const label = file.name.replace(/\.zip$/i, '') || state.rootName;
    recordRecent(label, 'zip', null);
    logOutput(`[ZIP Import] Safely imported ${added} new, ${updated} updated file(s) from ${file.name} (binary/oversize skipped; traversal blocked).`, true);
    switchPanel('output');
    setStatus(`Imported ZIP: ${added} new, ${updated} updated.`);
  } catch (err) {
    const msg = err?.message || String(err);
    logOutput(`[ZIP Import Rejected] ${msg}`, true);
    switchPanel('output');
    setStatus(`ZIP import failed: ${msg}`);
  }
}

function renderOutputJumps(jumps = []) {
  const bar = $('#output-jumps');
  if (!bar) return;
  bar.replaceChildren();
  if (!jumps.length) { bar.hidden = true; return; }
  for (const j of jumps.slice(0, 12)) {
    const target = state.files.find(x => x.path === j.file || x.name === j.file) || activeFile();
    if (!target) continue;
    const btn = el('button', 'jump-chip', j.label || `${target.name}:${j.line}`);
    btn.type = 'button';
    btn.onclick = () => jumpToLine(target.id, j.line, j.col || 1);
    bar.append(btn);
  }
  bar.hidden = !bar.childNodes.length;
}

/* --- DIAGNOSTICS / PROBLEMS --- */
function renderProblems() {
  const host = $('#pview-problems');
  const badge = $('#prob-count');
  const f = activeFile();
  host.replaceChildren();
  if (!f) {
    state.lastDiagnostics = [];
    badge.textContent = '';
    host.append(el('p', 'muted-small', 'Open a file to inspect diagnostics.'));
    return;
  }
  const res = diagnose(f.name, f.text);
  const tsItems = state.tsDiagnostics.fileId === f.id ? state.tsDiagnostics.items : [];
  const merged = [...res.items, ...tsItems];
  state.lastDiagnostics = merged;
  const errCount = merged.filter(x => x.severity === 'error').length;
  const warnCount = merged.filter(x => x.severity === 'warning').length;
  const infoCount = merged.filter(x => x.severity === 'info').length;
  const total = errCount + warnCount;
  badge.textContent = total ? String(total) : '';
  if ($('#st-errors')) $('#st-errors').textContent = `${errCount}E · ${warnCount}W`;
  host.append(el('div', 'muted-small', `${f.path} · ${errCount} error, ${warnCount} warning, ${infoCount} info`));
  if (!merged.length) { host.append(el('p', 'muted-small', 'No syntax or lint issues detected offline.')); }
  for (const it of merged) {
    const row = el('button', 'diag-row');
    row.type = 'button';
    const prefix = it.code ? `${it.code} ` : '';
    row.append(el('span', `diag-sev sev-${it.severity}`, it.severity.toUpperCase()), el('span', '', prefix + it.message), el('small', 'muted-small', `Ln ${it.line}:${it.col}`));
    row.onclick = () => jumpToLine(f.id, it.line, it.col || 1);
    host.append(row);
  }
  renderGutter(f);
}

/* --- REAL OFFLINE EXECUTION (Python WASM, TypeScript 5.8.3, SQLite WASM, JS Sandbox, Live Preview) --- */
function renderSqlTables(results, tables, rowsModified, elapsedMs) {
  const box = $('#sql-results');
  box.replaceChildren();
  const summary = el('div', 'muted-small', `SQLite 3 (${elapsedMs} ms) · ${results.length} result set(s) · ${rowsModified} row(s) changed · Tables: ${tables.length ? tables.join(', ') : 'none'}`);
  box.append(summary);
  results.forEach((r, idx) => {
    const expBar = el('div', 'sql-export-bar');
    expBar.append(el('span', 'muted-small', `Result #${idx + 1} (${r.values.length} rows)`));
    const btnCsv = el('button', 'pill-action', 'Export CSV');
    btnCsv.type = 'button';
    btnCsv.onclick = () => {
      downloadOrSaveText('sql-export', `query-result-${idx + 1}.csv`, rowsToCsv(r.columns, r.values), 'text/csv;charset=utf-8');
      setStatus(`Exported query-result-${idx + 1}.csv`);
    };
    const btnJson = el('button', 'pill-action', 'Export JSON');
    btnJson.type = 'button';
    btnJson.onclick = () => {
      downloadOrSaveText('sql-export', `query-result-${idx + 1}.json`, rowsToJson(r.columns, r.values), 'application/json;charset=utf-8');
      setStatus(`Exported query-result-${idx + 1}.json`);
    };
    expBar.append(btnCsv, btnJson);
    box.append(expBar);

    const wrap = el('div', 'table-scroll');
    const t = el('table', 'data-table');
    const th = el('tr', '');
    for (const c of r.columns) th.append(el('th', '', String(c)));
    const thead = el('thead', ''); thead.append(th); t.append(thead);
    const tbody = el('tbody', '');
    for (const vals of r.values.slice(0, 200)) {
      const tr = el('tr', '');
      for (const v of vals) tr.append(el('td', '', v === null ? 'NULL' : String(v)));
      tbody.append(tr);
    }
    t.append(tbody); wrap.append(t); box.append(wrap);
  });
}

async function runActiveFile() {
  const f = activeFile();
  if (!f) { setStatus('Open a file to run.'); return; }
  const ext = extOf(f.name);
  switchPanel('output');
  $('#sql-results').replaceChildren();
  renderOutputJumps([]);
  $('#panel-stop-btn').hidden = false;
  state.isRunning = true;

  if (ext === 'py') {
    if (!isExtEnabled('astra.python-wasm')) {
      logOutput('[Python Offline] Extension "astra.python-wasm" is disabled. Re-enable it in Extensions to run .py files.', true);
      setStatus('Python extension disabled');
    } else {
      const stdinText = $('#py-stdin')?.value || state.settings.pyStdin || '';
      logOutput(`[MicroPython v1.24.1 WASM] Running ${f.path}${stdinText ? ' (with stdin)' : ''}...\n`, true);
      setStatus(`Running ${f.name}...`);
      const res = await runPythonOffline(f.text, state.files, {
        stdin: stdinText,
        onStdout: (s) => appendOutputStream(s),
        onStderr: (s) => appendOutputStream(s),
      });
      if (res.stderr && !state.outputRaw.includes(res.stderr.trim())) {
        logOutput(res.stderr);
      }
      logOutput(`[Finished in ${res.elapsedMs} ms · exit ${res.exitCode}]`);
      recordExecHistory('MicroPython', f.path, res.ok, res.exitCode, res.elapsedMs);
      if (res.stderr) {
        logDebug(`[Python stderr] ${res.stderr}`, false);
        renderOutputJumps(parseRuntimeErrorLocations(res.stderr, f.path));
      }
      setStatus(res.ok ? `Python finished (${res.elapsedMs} ms)` : 'Python exited with error');
      emitAstraEvent('run-done', res.ok ? `Python finished in ${res.elapsedMs} ms` : `Python exited with code ${res.exitCode}`, 'runtime', res.ok ? 'ok' : 'error');
    }
  } else if (ext === 'ts' || ext === 'tsx') {
    if (!isExtEnabled('astra.ts-compiler')) {
      logOutput('[TypeScript Compiler] Extension "astra.ts-compiler" is disabled. Re-enable it in Extensions to compile .ts files.', true);
      setStatus('TypeScript extension disabled');
    } else {
      logOutput(`[TypeScript 5.8.3 Compiler] Checking & compiling ${f.path}...`, true);
      setStatus(`Compiling ${f.name}...`);
      const tr = await transpileTypeScriptOffline(f.name, f.text);
      state.tsDiagnostics = { fileId: f.id, items: tr.diagnostics || [] };
      renderProblems();
      if (tr.diagnostics?.length) {
        for (const d of tr.diagnostics) {
          logOutput(`[${d.severity.toUpperCase()} ${d.code}] ${f.path}:${d.line}:${d.col} — ${d.message}`);
        }
        renderOutputJumps(tr.diagnostics.map(d => ({
          file: f.path, line: d.line, col: d.col, label: `${d.code} · ${f.name}:${d.line}:${d.col}`
        })));
      }
      if (!tr.ok) {
        logOutput(`[Compile failed in ${tr.elapsedMs} ms · exit 1]`);
        recordExecHistory('TypeScript', f.path, false, 1, tr.elapsedMs);
        logDebug(`[TypeScript ${tr.version}] ${tr.diagnostics.length} diagnostic(s).`);
        setStatus(`TypeScript error (${tr.diagnostics.length})`);
      } else {
        logOutput(`[Compiled cleanly in ${tr.elapsedMs} ms via tsc ${tr.version}] Running in JS Sandbox...`);
        const run = await runJsSandboxed(tr.outputText);
        if (run.stdout) logOutput(run.stdout);
        if (run.stderr) {
          logOutput(`[stderr]\n${run.stderr}`);
          logDebug(run.stderr);
          renderOutputJumps(parseRuntimeErrorLocations(run.stderr, f.path));
        }
        const totalMs = tr.elapsedMs + run.elapsedMs;
        logOutput(`[Finished in ${totalMs} ms · exit ${run.exitCode}]`);
        recordExecHistory('TypeScript', f.path, run.ok, run.exitCode, totalMs);
        setStatus(run.ok ? `TypeScript finished (${totalMs} ms)` : 'TypeScript runtime error');
        emitAstraEvent('run-done', run.ok ? `TypeScript finished in ${totalMs} ms` : `TypeScript exited with code ${run.exitCode}`, 'runtime', run.ok ? 'ok' : 'error');
      }
    }
  } else if (ext === 'sql') {
    if (!isExtEnabled('astra.sqlite-wasm')) {
      logOutput('[SQLite 3 Engine] Extension "astra.sqlite-wasm" is disabled. Re-enable it in Extensions to run .sql files.', true);
      setStatus('SQLite extension disabled');
    } else {
      const keepDb = !!$('#sql-keep-db')?.checked;
      logOutput(`[SQLite 3 · sql.js v1.13.0 WASM] Executing ${f.path} (${keepDb ? 'persistent DB' : 'fresh DB'})...`, true);
      setStatus(`Running SQL ${f.name}...`);
      const res = await runSqlOffline(f.text, { fresh: !keepDb });
      if (res.ok) {
        logOutput(`[OK · ${res.elapsedMs} ms · ${res.results.length} query result(s)]`);
        recordExecHistory('SQLite', f.path, true, 0, res.elapsedMs);
        renderSqlTables(res.results, res.tables, res.rowsModified, res.elapsedMs);
        setStatus(`SQL finished (${res.elapsedMs} ms)`);
        emitAstraEvent('run-done', `SQLite finished in ${res.elapsedMs} ms`, 'runtime', 'ok');
      } else {
        logOutput(`[SQL Error] ${res.error}`);
        recordExecHistory('SQLite', f.path, false, 1, res.elapsedMs || 0);
        logDebug(`[SQL Error] ${res.error}`);
        setStatus('SQL error');
        emitAstraEvent('run-done', 'SQLite query exited with error', 'runtime', 'error');
      }
    }
  } else if (ext === 'js' || ext === 'mjs') {
    logOutput(`[JavaScript Sandbox] Running ${f.path}...`, true);
    const res = await runJsSandboxed(f.text);
    if (res.stdout) logOutput(res.stdout);
    if (res.stderr) {
      logOutput(`[stderr]\n${res.stderr}`);
      logDebug(res.stderr);
      renderOutputJumps(parseRuntimeErrorLocations(res.stderr, f.path));
    }
    logOutput(`[Finished in ${res.elapsedMs} ms · exit ${res.exitCode}]`);
    recordExecHistory('JS Sandbox', f.path, res.ok, res.exitCode, res.elapsedMs);
    setStatus(res.ok ? `JS finished (${res.elapsedMs} ms)` : 'JS exited with error');
    emitAstraEvent('run-done', res.ok ? `JS finished in ${res.elapsedMs} ms` : `JS exited with code ${res.exitCode}`, 'runtime', res.ok ? 'ok' : 'error');
  } else if (['html', 'htm', 'css', 'svg', 'md', 'markdown', 'json', 'csv', 'tsv'].includes(ext)) {
    if (!isExtEnabled('astra.html-preview')) {
      logOutput('[Live Preview] Extension "astra.html-preview" is disabled. Re-enable it in Extensions to preview files.', true);
      setStatus('Preview extension disabled');
    } else {
      openPreview();
      logOutput(`[Live Preview] Opened ${f.path} (${ext.toUpperCase()}).`, true);
      recordExecHistory('Preview', f.path, true, 0, 0);
      setStatus(`Previewing ${f.name}`);
    }
  } else {
    const diag = diagnose(f.name, f.text);
    logOutput(`[${detectLanguage(f.name)}] Native OS compiler/interpreter is not bundled in this offline APK.\nOffline diagnostics: ${diag.counts.error} error(s), ${diag.counts.warning} warning(s), ${diag.counts.info} info.\nSupported offline runtimes: Python (.py via MicroPython v1.24.1), TypeScript (.ts/.tsx via tsc 5.8.3), SQL (.sql via SQLite 3), JS (.js sandbox), HTML/CSS/SVG/MD/JSON/CSV Preview.`, true);
    renderProblems();
    setStatus(`${detectLanguage(f.name)} compiler not bundled (diagnostics shown)`);
  }
  state.isRunning = false;
  $('#panel-stop-btn').hidden = true;
}

/* --- LIVE PREVIEW --- */
function releasePreview() {
  if (state.previewBlobUrl) { URL.revokeObjectURL(state.previewBlobUrl); state.previewBlobUrl = null; }
}

function applyPreviewViewport() {
  const frame = $('#preview-content iframe.preview-frame');
  if (!frame) return;
  const vp = $('#preview-viewport')?.value || 'full';
  frame.style.width = vp === 'full' ? '100%' : vp;
}

function openPreview(silent = false) {
  if (!isExtEnabled('astra.html-preview')) {
    if (!silent) setStatus('Enable "Multi-file Live Preview" in Extensions.');
    return;
  }
  releasePreview();
  const dlg = $('#dlg-preview');
  const box = $('#preview-content');
  box.replaceChildren();
  let f = activeFile();
  if (!f) { $('#preview-meta').textContent = 'No active file'; box.append(el('p', 'muted-small', 'Open a file to preview.')); if (!dlg.open) dlg.showModal(); return; }
  // For CSS files, preview the sibling HTML file that links it if available
  if (extOf(f.name) === 'css') {
    const dir = dirName(f.path);
    const htmlSibling = state.files.find(x => (extOf(x.name) === 'html' || extOf(x.name) === 'htm') && dirName(x.path) === dir);
    if (htmlSibling) f = htmlSibling;
  }
  const kind = detectPreviewKind(f.name);
  const allowJs = $('#preview-allow-js').checked;
  const vp = $('#preview-viewport')?.value || 'full';
  $('#preview-meta').textContent = `${f.path} · ${kind.toUpperCase()}${allowJs && kind === 'html' ? ' (JS sandboxed)' : ' (static safe)'}`;

  if (kind === 'html' || kind === 'svg') {
    const html = kind === 'svg'
      ? `<!doctype html><meta charset="utf-8"><style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#181818}</style>${f.text}`
      : bundleHtmlForPreview(f.path, f.text, state.files, allowJs);
    state.previewBlobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const frame = document.createElement('iframe');
    frame.className = 'preview-frame';
    frame.style.width = vp === 'full' ? '100%' : vp;
    frame.setAttribute('sandbox', allowJs && kind === 'html' ? 'allow-scripts' : '');
    frame.setAttribute('title', `Preview of ${f.name}`);
    frame.src = state.previewBlobUrl;
    const wrap = el('div', 'preview-frame-wrap');
    wrap.append(frame);
    box.append(el('p', 'muted-small', allowJs ? 'Interactive JS enabled inside isolated sandbox (no access to app storage or Android APIs).' : 'Static safe preview (sibling CSS bundled; toggle "JS" to run scripts in isolation).'), wrap);
  } else if (kind === 'markdown') {
    const art = el('article', 'md-preview');
    for (const b of parseMarkdownBlocks(f.text)) {
      if (b.type === 'heading') { const h = el(`h${b.level}`, ''); renderMdInline(h, b.text); art.append(h); }
      else if (b.type === 'code') { const p = el('pre', ''); p.append(el('code', '', b.text)); art.append(p); }
      else if (b.type === 'blockquote') { const q = el('blockquote', ''); renderMdInline(q, b.text); art.append(q); }
      else if (b.type === 'ul' || b.type === 'ol') { const l = el(b.type, ''); b.items.forEach(it => { const li = el('li', ''); renderMdInline(li, it); l.append(li); }); art.append(l); }
      else if (b.type === 'hr') art.append(el('hr', ''));
      else { const p = el('p', ''); renderMdInline(p, b.text); art.append(p); }
    }
    box.append(art);
  } else if (kind === 'json') {
    const s = summarizeJson(f.text);
    box.append(el('p', 'muted-small', s.valid ? `Valid JSON · ${s.kind} · depth ${s.depth}` : `Invalid JSON: ${s.error}`));
    if (s.valid) box.append(el('pre', 'mono-log', s.formatted.slice(0, 40000)));
  } else if (kind === 'csv' || kind === 'tsv') {
    const rows = parseDelimited(f.text, kind === 'csv' ? ',' : '\t');
    const wrap = el('div', 'table-scroll');
    const t = el('table', 'data-table');
    if (rows.length) {
      const th = el('tr', ''); rows[0].forEach(c => th.append(el('th', '', c)));
      const head = el('thead', ''); head.append(th); t.append(head);
      const body = el('tbody', '');
      rows.slice(1).forEach(r => { const tr = el('tr', ''); r.forEach(c => tr.append(el('td', '', c))); body.append(tr); });
      t.append(body);
    }
    wrap.append(t); box.append(wrap);
  } else {
    box.append(el('p', 'muted-small', 'Use Run to execute Python (.py), TypeScript (.ts/.tsx), SQL (.sql), or JavaScript (.js). Other languages display offline diagnostics.'));
  }
  if (!dlg.open) dlg.showModal();
}

function renderMdInline(parent, text) {
  for (const tok of parseInlineTokens(text)) {
    if (tok.type === 'text') parent.append(tok.value);
    else if (tok.type === 'code') parent.append(el('code', '', tok.value));
    else if (tok.type === 'strong') parent.append(el('strong', '', tok.value));
    else if (tok.type === 'em') parent.append(el('em', '', tok.value));
    else parent.append(el('span', '', `${tok.label} (${tok.href})`));
  }
}

/* --- SEARCH & REPLACE --- */
function runWorkspaceSearch() {
  const q = $('#ws-search-input').value;
  const host = $('#ws-search-results');
  host.replaceChildren();
  if (!q) { $('#ws-search-meta').textContent = 'Enter text to search all workspace files.'; return; }
  const cs = $('#ws-search-case').checked;
  const useRe = $('#ws-search-regex').checked;
  let re;
  try {
    re = useRe ? new RegExp(q, cs ? 'g' : 'gi') : new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi');
  } catch (e) { $('#ws-search-meta').textContent = `Invalid regex: ${e.message}`; return; }
  let count = 0;
  for (const f of state.files) {
    const lines = f.text.split('\n');
    for (let i = 0; i < lines.length && count < 80; i++) {
      if (re.test(lines[i])) {
        re.lastIndex = 0;
        const hit = el('button', 'search-hit');
        hit.type = 'button';
        hit.append(el('strong', '', `${f.path}:${i + 1}`), el('span', '', lines[i].trim().slice(0, 80)));
        hit.onclick = () => jumpToLine(f.id, i + 1, 1);
        host.append(hit);
        count++;
      }
      re.lastIndex = 0;
    }
  }
  $('#ws-search-meta').textContent = `${count} matching line(s) (max 80 shown).`;
}

function updateFindMatches(step = 0) {
  const f = activeFile();
  const q = $('#find-input').value;
  if (!f || !q) { state.findMatches = []; state.findIdx = -1; $('#find-count').textContent = '0'; return; }
  const cs = $('#find-case').checked;
  const useRe = $('#find-regex').checked;
  let re;
  try { re = useRe ? new RegExp(q, cs ? 'g' : 'gi') : new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi'); }
  catch { $('#find-count').textContent = 'err'; return; }
  state.findMatches = [];
  for (const m of f.text.matchAll(re)) {
    state.findMatches.push([m.index, m.index + m[0].length]);
    if (state.findMatches.length > 500) break;
  }
  if (!state.findMatches.length) { $('#find-count').textContent = '0'; return; }
  if (step !== 0 || state.findIdx < 0) state.findIdx = (state.findIdx + (step || 1) + state.findMatches.length) % state.findMatches.length;
  $('#find-count').textContent = `${state.findIdx + 1}/${state.findMatches.length}`;
  const [s, e] = state.findMatches[state.findIdx];
  const ta = $('#code-input');
  ta.focus(); ta.setSelectionRange(s, e);
}

/* --- LOCAL GIT --- */
const gitEngine = () => import('./local-git.mjs');
async function refreshGit() {
  if (!isExtEnabled('astra.local-git')) {
    $('#git-status-msg').textContent = 'Extension "Local Git" is disabled. Re-enable it in Extensions.';
    $('#git-changed-list').replaceChildren();
    $('#git-latest-commit').replaceChildren(el('p', 'muted-small', 'Disabled in Extensions.'));
    return;
  }
  try {
    const api = await gitEngine();
    state.gitState = await api.inspect();
    const staged = state.gitState.files?.length || 0;
    $('#git-status-msg').textContent = staged ? `${staged} file(s) staged locally · no remote` : 'Local repository only. No GitHub remote.';
    const hist = $('#git-latest-commit');
    hist.replaceChildren();
    const log = Array.isArray(state.gitState.log) ? state.gitState.log : [];
    const branchSpan = $('#st-branch span');
    if (branchSpan) branchSpan.textContent = log.length ? 'main' : (staged ? 'staged' : 'local');
    if (!log.length) {
      hist.append(el('p', 'muted-small', 'No local commits yet.'));
    } else {
      for (const c of log) {
        const card = el('div', 'commit-item');
        card.append(el('strong', '', c.message || '(no message)'));
        card.append(el('code', '', `${String(c.oid || '').slice(0, 9)}${c.date ? ' · ' + c.date : ''}`));
        hist.append(card);
      }
    }
  } catch (e) { $('#git-status-msg').textContent = e?.message || 'Local Git unavailable.'; }
  const changed = state.files.filter(isDirty);
  $('#git-changed-count').textContent = String(changed.length);
  const list = $('#git-changed-list');
  list.replaceChildren();
  for (const f of changed) {
    const b = el('button', 'search-hit', `M  ${f.path}`);
    b.type = 'button';
    b.onclick = () => { openTab(f.id); state.splitOpen = true; applyLayout(); renderSplitPane(); };
    list.append(b);
  }
}

/* --- WORKSPACE CONSOLE --- */
async function execTerminal(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return;
  logTerm(`workspace$ ${trimmed}`);
  const parts = trimmed.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const arg = trimmed.slice(parts[0].length).trim();

  if (cmd === 'run' || ((cmd === 'python' || cmd === 'python3' || cmd === 'tsc') && arg && state.files.some(f => f.name === arg || f.path === arg))) {
    const target = arg ? state.files.find(f => f.name === arg || f.path === arg) : activeFile();
    if (target) {
      openTab(target.id);
      if (extOf(target.name) === 'py') {
        if (!isExtEnabled('astra.python-wasm')) { logTerm('Extension astra.python-wasm is disabled.'); return; }
        const res = await runPythonOffline(target.text, state.files, { stdin: $('#py-stdin')?.value || '' });
        if (res.stdout) logTerm(res.stdout.trimEnd());
        if (res.stderr) logTerm(res.stderr.trimEnd());
        logTerm(`[MicroPython exit ${res.exitCode} · ${res.elapsedMs} ms]`);
        return;
      }
      await runActiveFile();
      return;
    }
  }
  if (cmd === 'sql' && arg) {
    if (!isExtEnabled('astra.sqlite-wasm')) { logTerm('Extension astra.sqlite-wasm is disabled.'); return; }
    if (arg === '--reset') {
      await resetSqlDatabase();
      logTerm('[SQLite DB reset to empty]');
      return;
    }
    const target = state.files.find(f => f.name === arg || f.path === arg);
    if (target) {
      const res = await runSqlOffline(target.text, { fresh: !$('#sql-keep-db')?.checked });
      logTerm(res.ok ? `[SQLite OK · ${res.results.length} result set(s)]` : `[SQL Error] ${res.error}`);
      if (res.ok && res.results[0]) logTerm(JSON.stringify(res.results[0].values.slice(0, 10)));
      return;
    }
  }
  if (cmd === 'zip') {
    exportWorkspaceZip();
    logTerm(`Exported ${state.files.length} workspace file(s) as ZIP.`);
    return;
  }
  if (cmd === 'mkdir' && arg) {
    const clean = sanitizeRelPath(arg);
    if (clean && !state.folders.includes(clean)) { state.folders.push(clean); renderTree(); persistWorkspace(); }
    logTerm(`Created folder: ${clean}`);
    return;
  }
  if (cmd === 'touch' && arg) {
    createVirtualFile(arg, '');
    logTerm(`Created file: ${arg}`);
    return;
  }
  if (cmd === 'rm' && arg) {
    const f = state.files.find(x => x.path === arg || x.name === arg);
    if (!f) logTerm(`rm: ${arg}: not found`);
    else { state.files = state.files.filter(x => x.id !== f.id); closeTab(f.id); renderAll(); persistWorkspace(); logTerm(`Removed ${f.path}`); }
    return;
  }
  const res = await runConsoleCommand(trimmed, {
    docs: state.files,
    active: activeFile()?.id || null,
    createTab: n => createVirtualFile(n, ''),
    selectTab: id => openTab(id),
    openPreview,
    gitInspect: async () => (await gitEngine()).inspect(),
  });
  if (res.clear) logTerm('', true);
  else res.lines.forEach(l => logTerm(l));
}

/* --- EXTENSIONS, TOOLKIT, LAB, ICONS, INFO --- */
function getExt100State(ext) {
  const pref = state.ext100Prefs[typeof ext === "string" ? ext : ext?.id];
  if (pref && typeof pref === 'object') {
    return { installed: !!pref.installed, enabled: !!pref.installed && !!pref.enabled };
  }
  return { installed: false, enabled: false };
}

function setExt100State(extId, next) {
  if (!next.installed) {
    delete state.ext100Prefs[extId];
  } else {
    state.ext100Prefs[extId] = { installed: true, enabled: !!next.enabled };
  }
  try { localStorage.setItem(LS_EXT100_V2, JSON.stringify(state.ext100Prefs)); } catch {}
}

function extAvailabilityMeta(avail) {
  if (avail === 'diagnostic-only') return ['DIAG ONLY', 'st-diag'];
  if (avail === 'requires-package') return ['NEEDS PKG', 'st-req'];
  if (avail === 'requires-ai') return ['BYO AI', 'st-req'];
  return ['READY', 'st-ready'];
}

async function runExtensionModule(ext) {
  const f = activeFile();
  let invokedCmd = false;
  const ctx = {
    text: f?.text || '',
    name: f?.name || '',
    path: f?.path || '',
    files: state.files,
    activeFile: f,
    exec: (cmdId) => { if (cmdId) { invokedCmd = true; execCmd(cmdId); } },
  };
  try {
    const r = await ext.run(ctx);
    if (!r) { setStatus(`${ext.name} completed.`); return; }
    if (r.kind === 'edit' && f && typeof r.value === 'string') {
      if (r.value !== f.text) {
        mutateFileText(f, r.value);
        setStatus(`${ext.name} applied edit (Undo available).`);
      } else {
        setStatus(`${ext.name}: no changes needed.`);
      }
      return;
    }
    if (r.kind === 'snippet' && typeof r.value === 'string') {
      if (f) {
        const ta = $('#code-input');
        const pos = ta?.selectionStart ?? f.text.length;
        mutateFileText(f, f.text.slice(0, pos) + r.value + f.text.slice(pos), pos + r.value.length, pos + r.value.length);
        setStatus(`Inserted snippet: ${r.label || ext.name}`);
      } else {
        logOutput(`[Snippet · ${r.label || ext.name}]\n${r.value}`, true);
        switchPanel('output');
        setStatus(`Open a file to insert "${r.label || ext.name}" (shown in Output).`);
      }
      return;
    }
    if (r.kind === 'command') {
      if (!invokedCmd && ext.command) execCmd(ext.command);
      setStatus(`${ext.name}: ${r.value || 'executed'}`);
      return;
    }
    if (r.kind === 'setting') {
      if (ext.command) execCmd(ext.command);
      else if (ext.settingKey) { switchView('settings'); }
      setStatus(`${ext.name}: ${r.value || 'opened setting'}`);
      return;
    }
    const outText = typeof r.value === 'string' ? r.value : JSON.stringify(r.value, null, 2);
    logOutput(`[EXT #${String(ext.num).padStart(2, '0')} · ${ext.name}]\n${outText}`, true);
    switchPanel('output');
    setStatus(`${ext.name} ran (see Output).`);
  } catch (err) {
    const msg = err?.message || String(err);
    logOutput(`[EXT Error · ${ext.name}] ${msg}`, true);
    switchPanel('output');
    setStatus(`${ext.name} error: ${msg}`);
  }
}

function extCompatLabel(avail) {
  if (avail === 'diagnostic-only') return 'Editor & diagnostics only';
  if (avail === 'requires-package') return 'Optional package required';
  if (avail === 'requires-ai') return 'Requires BYO AI key';
  return 'Android compatible';
}

function extDependenciesFor(ext) {
  if (ext.id.includes('py-lang') || ext.category === 'Student Snippets' && ext.id.includes('py')) {
    return ['MicroPython v1.24.1 WASM (bundled offline)', 'Note: NOT CPython 3.12 / NumPy / pandas / scikit-learn'];
  }
  if (ext.id.includes('ts-lang') || ext.id.includes('ts-diag')) {
    return ['TypeScript 5.8.3 compiler (Apache-2.0, bundled offline)', 'Isolated JS Sandbox iframe'];
  }
  if (ext.id.includes('sql')) {
    return ['SQLite 3 via sql.js v1.13.0 WASM (bundled offline)'];
  }
  if (ext.id.includes('numpy') || ext.id.includes('pandas') || ext.availability === 'requires-package') {
    return ['Optional scientific Python wheels not bundled in this offline APK', 'Snippets and documentation remain usable offline'];
  }
  if (ext.availability === 'requires-ai') {
    return ['User-supplied HTTPS API key stored in Android Keystore', 'Offline coding remains available when disconnected'];
  }
  return ['No external network dependencies', 'Runs strictly inside Astra Codex local WebView sandbox'];
}

function renderExtDetailTab(extId) {
  const host = $('#center-ext-detail-inner');
  if (!host) return;
  const ext = EXTENSIONS_ALL.find(x => x.id === extId);
  if (!ext) {
    host.replaceChildren(el('p', 'muted-small', 'Extension not found in catalog.'));
    return;
  }
  const st = getExt100State(ext);
  host.replaceChildren();

  const hero = el('div', 'ext-detail-hero');
  hero.append(makeExtCatalogIcon(ext, 'ext-detail-icon-lg'));
  const heading = el('div', 'ext-detail-heading');
  heading.append(el('h1', '', ext.name));
  const stateLabel = st.installed ? (st.enabled ? 'Installed' : 'Installed · Disabled') : extCompatLabel(ext.availability);
  heading.append(el('div', 'ext-detail-sub', `${ext.publisher} · v${ext.version} · ${stateLabel}`));

  const acts = el('div', 'ext-detail-actions');
  if (!st.installed) {
    const instBtn = el('button', 'btn-blue', 'Install');
    instBtn.type = 'button';
    instBtn.onclick = () => {
      setExt100State(ext.id, { installed: true, enabled: true });
      renderExtensions();
      renderExtDetailTab(ext.id);
      setStatus(`${ext.name}: Enabled (bundled offline module).`);
      emitAstraEvent('ext-installed', `${ext.name} installed.`, 'extensions', 'ok');
    };
    acts.append(instBtn, el('span', 'ext-detail-status-line', 'Bundled opt-in module (no remote download)'));
  } else {
    const uninstBtn = el('button', 'pill-action', 'Uninstall');
    uninstBtn.type = 'button';
    uninstBtn.onclick = () => {
      setExt100State(ext.id, { installed: false, enabled: false });
      renderExtensions();
      renderExtDetailTab(ext.id);
      setStatus(`${ext.name}: Uninstalled.`);
      emitAstraEvent('ext-uninstalled', `${ext.name} uninstalled.`, 'extensions', 'info');
    };
    const togBtn = el('button', 'pill-action', st.enabled ? 'Disable' : 'Enable');
    togBtn.type = 'button';
    togBtn.onclick = () => {
      setExt100State(ext.id, { installed: true, enabled: !st.enabled });
      renderExtensions();
      renderExtDetailTab(ext.id);
      setStatus(`${ext.name}: ${!st.enabled ? 'Enabled' : 'Disabled'}.`);
    };
    acts.append(uninstBtn, togBtn);
    if (st.enabled) {
      const runBtn = el('button', 'btn-blue', 'Run');
      runBtn.type = 'button';
      runBtn.onclick = () => { void runExtensionModule(ext); };
      acts.append(runBtn);
    }
    if (ext.settingKey || ext.availability === 'requires-ai') {
      const setBtn = el('button', 'pill-action', 'Settings');
      setBtn.type = 'button';
      setBtn.onclick = () => openSettingsTab(ext.availability === 'requires-ai' ? 'ai' : 'editor');
      acts.append(setBtn);
    }
  }
  heading.append(acts);
  hero.append(heading);
  host.append(hero);

  if (st.installed) {
    host.append(el('div', `ext-detail-status-line ${st.enabled ? 'is-ok' : 'is-warn'}`, st.enabled ? 'Installed' : 'Installed · Disabled'));
  }

  const tabs = el('div', 'ext-detail-tabs');
  tabs.setAttribute('role', 'tablist');
  for (const [tid, label] of [['details', 'DETAILS'], ['changelog', 'CHANGELOG'], ['deps', 'DEPENDENCIES']]) {
    const b = el('button', 'ext-detail-tab' + (state.extDetailTab === tid ? ' is-active' : ''), label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(state.extDetailTab === tid));
    b.onclick = () => { state.extDetailTab = tid; renderExtDetailTab(ext.id); };
    tabs.append(b);
  }
  host.append(tabs);

  const pane = el('div', 'ext-detail-body-pane');
  if (state.extDetailTab === 'changelog') {
    pane.append(
      el('h3', '', `v${ext.version} — Bundled Offline Module`),
      el('p', '', 'Included as an opt-in Astra Codex local module. No automatic installation, no remote downloads, and no third-party telemetry.'),
      el('p', 'muted-small', `Module ID: ${ext.id} · Category: ${ext.category}`)
    );
  } else if (state.extDetailTab === 'deps') {
    pane.append(el('h3', '', 'Runtime & Permission Dependencies'));
    const ul = document.createElement('ul');
    for (const d of extDependenciesFor(ext)) ul.append(el('li', '', d));
    pane.append(ul);
    const kv = el('dl', 'ext-detail-kv');
    kv.append(
      el('dt', '', 'Permissions'), el('dd', '', ext.permissions.join(', ')),
      el('dt', '', 'Activation'), el('dd', '', ext.activationEvents.join(', ')),
      el('dt', '', 'Distribution'), el('dd', '', 'Bundled opt-in module (no remote code download)')
    );
    pane.append(kv);
  } else {
    pane.append(el('h3', '', ext.category), el('p', '', ext.desc));
    const [badgeTxt] = extAvailabilityMeta(ext.availability);
    pane.append(el('h3', '', 'Example usage'));
    const demo = document.createElement('img');
    demo.src = extensionIconPath(ext).replace(/^icons\/(?:extension|dev-roadmap)\//, 'examples/');
    demo.alt = `${ext.name} example output reference`; demo.className='extension-example';
    pane.append(demo,el('p','muted-small','Illustrative example card generated from a bounded module fixture; not a device screenshot.'));
    pane.append(el('h3', '', 'Capabilities'));
    pane.append(el('p', '', `${badgeTxt} · ${extCompatLabel(ext.availability)}. ${st.installed ? 'Activation state persists across app restarts.' : 'Select Install to enable this bundled opt-in module. No other extensions are installed automatically.'}`));
    if (ext.acceptance) {
      pane.append(el('h3', '', 'Verification Scenario'), el('p', 'muted-small', ext.acceptance));
    }
    const kv = el('dl', 'ext-detail-kv');
    kv.append(
      el('dt', '', 'Extension ID'), el('dd', '', ext.id),
      el('dt', '', 'Publisher'), el('dd', '', ext.publisher),
      el('dt', '', 'Version'), el('dd', '', ext.version),
      el('dt', '', 'Permissions'), el('dd', '', ext.permissions.join(', ')),
      el('dt', '', 'Distribution'), el('dd', '', 'Bundled offline (opt-in)'),
      el('dt', '', 'Note'), el('dd', '', 'Original Astra-native module — not affiliated with any external marketplace.')
    );
    pane.append(kv);
  }
  host.append(pane);
}

function renderExtensions() {
  const availHost = $('#ext-available-list');
  const instHost = $('#ext-installed-list');
  const customHost = $('#ext-custom-list');
  if (!availHost || !instHost) return;

  const q = ($('#ext-search')?.value || '').trim().toLowerCase();
  const cat = $('#ext-category')?.value || 'All';
  const filt = $('#ext-filter')?.value || 'all';
  availHost.replaceChildren();
  instHost.replaceChildren();
  if (customHost) customHost.replaceChildren();

  let installedTotal = 0;
  let availableTotal = 0;
  let enabledTotal = 0;
  let shownAvail = 0;
  let shownInst = 0;
  const recommendedNums = new Set([1, 2, 3, 4, 5, 6, 11, 14, 19, 24, 31, 32, 33, 37, 41, 51, 57, 61, 68, 71, 74, 81, 91, 98, 100, 109, 113, 116, 123, 124, 128, 139, 146, 148, 149]);
  const selectedExtId = extIdFromTab(state.activeTab);

  for (const ext of EXTENSIONS_ALL) {
    const st = getExt100State(ext);
    if (st.installed) {
      installedTotal++;
      if (st.enabled) enabledTotal++;
    } else {
      availableTotal++;
    }

    if (cat !== 'All' && ext.category !== cat) continue;
    if (filt === 'installed' && !st.installed) continue;
    if (filt === 'enabled' && !st.enabled) continue;
    if (filt === 'disabled' && (!st.installed || st.enabled)) continue;
    if ((filt === 'available' || filt === 'uninstalled') && st.installed) continue;
    if (filt === 'recommended' && !recommendedNums.has(ext.num)) continue;
    if (filt === 'special' && ext.availability === 'ready') continue;

    if (q) {
      const hay = `${ext.num} ${ext.id} ${ext.name} ${ext.category} ${ext.desc} ${ext.permissions.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const row = el('button', 'ext-row-compact' + (selectedExtId === ext.id ? ' is-selected' : ''));
    row.type = 'button';
    row.setAttribute('aria-label', `${ext.name} (${st.installed ? (st.enabled ? 'installed' : 'disabled') : 'available'})`);
    row.append(makeExtCatalogIcon(ext, 'ext-row-icon'));
    const meta = el('div', 'ext-row-meta');
    meta.append(el('strong', '', ext.name), el('small', '', ext.publisher));
    row.append(meta);
    if (st.installed) {
      row.append(el('span', 'ext-row-dot' + (st.enabled ? '' : ' is-disabled')));
    }
    // Selecting a row opens the center details tab — never installs automatically!
    row.onclick = () => {
      openExtDetailTab(ext.id);
      if (isPortrait()) { state.sidebarOpen = false; applyLayout(); }
    };

    if (st.installed) { instHost.append(row); shownInst++; }
    else { availHost.append(row); shownAvail++; }
  }

  if (customHost) {
    for (const cx of state.customExtensions) {
      if (q && !(cx.name + cx.id + (cx.desc || '')).toLowerCase().includes(q)) continue;
      if (cat !== 'All' || (filt !== 'all' && filt !== 'installed')) continue;
      const card = el('div', 'ext-card');
      const head = el('div', 'ext-card-head');
      const titleCol = el('div', 'ext-title-col');
      titleCol.append(el('strong', '', cx.name), el('small', '', `${cx.id} · v${cx.version} (Custom manifest)`));
      head.append(titleCol, el('span', 'ext-badge-status st-diag', 'STUB'));
      card.append(head, el('p', 'ext-desc', cx.desc || 'Validated JSON manifest (untrusted code never executes).'));
      customHost.append(card);
    }
  }

  if (!shownAvail) availHost.append(el('p', 'muted-small', q ? 'No matching available extensions.' : 'All matching extensions are installed.'));
  if (!shownInst) instHost.append(el('p', 'muted-small', q ? 'No matching installed extensions.' : 'None installed yet.'));

  const availBadge = $('#ext-avail-count');
  if (availBadge) availBadge.textContent = String(availableTotal);
  const instBadge = $('#ext-inst-count');
  if (instBadge) instBadge.textContent = String(installedTotal);
  $('#ext-group-installed')?.classList.toggle('is-top', installedTotal > 0);
  const stats = $('#ext-stats');
  if (stats) stats.textContent = `${availableTotal} avail · ${installedTotal} inst${enabledTotal !== installedTotal ? ` (${enabledTotal} on)` : ''}`;
}

let tkPending = null;
function openToolkit() {
  if (!isExtEnabled('astra.offline-toolkit')) {
    setStatus('Enable "Offline Developer Toolkit" in Extensions.');
    return;
  }
  const dlg = $('#dlg-toolkit');
  const grid = $('#tk-grid');
  const render = () => {
    const q = ($('#tk-search').value || '').toLowerCase();
    grid.replaceChildren();
    for (const [id, name, cat] of tools) {
      if (q && !(name + cat).toLowerCase().includes(q)) continue;
      const b = el('button', '', `${name} (${cat})`);
      b.type = 'button';
      b.onclick = async () => {
        const f = activeFile();
        if (!f) { $('#tk-title').textContent = 'Open a file first'; return; }
        try {
          const r = await useTool(id, f.text);
          $('#tk-title').textContent = r.name;
          $('#tk-out').textContent = r.value.slice(0, 6000);
          tkPending = r.kind === 'edit' ? { id: f.id, value: r.value } : null;
          $('#tk-apply').hidden = !tkPending;
        } catch (e) { $('#tk-title').textContent = 'Error'; $('#tk-out').textContent = e.message; $('#tk-apply').hidden = true; }
      };
      grid.append(b);
    }
  };
  $('#tk-search').oninput = render;
  $('#tk-apply').onclick = () => {
    if (!tkPending) return;
    const f = state.files.find(x => x.id === tkPending.id);
    if (f) { mutateFileText(f, tkPending.value); setStatus('Toolkit transform applied (Undo available).'); }
    dlg.close();
  };
  tkPending = null; $('#tk-apply').hidden = true; $('#tk-search').value = '';
  render(); dlg.showModal();
}

const BUILTIN_SNIPPETS = [
  { label: 'Python: CSV + Statistics summary', code: 'import csv, io, statistics\nscores = [78, 84, 91, 88]\nprint("mean:", statistics.mean(scores), "median:", statistics.median(scores))\n' },
  { label: 'Python: Read stdin line', code: 'name = input("Your name: ")\nprint("Hello,", name)\n' },
  { label: 'TypeScript: Typed interface + function', code: 'interface Item { id: number; title: string }\nfunction format(item: Item): string { return `#${item.id}: ${item.title}`; }\nconsole.log(format({ id: 1, title: "Astra Codex" }));\n' },
  { label: 'SQL: Table + Insert + Select', code: 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);\nINSERT INTO notes (body) VALUES (\'Hello SQLite\');\nSELECT * FROM notes;\n' },
  { label: 'HTML5: Minimal card page', code: '<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>Demo</title></head>\n<body><main><h1>Hello</h1></main></body>\n</html>\n' },
  { label: 'JS: Fetch-free local transform', code: 'const items = [3, 1, 4, 1, 5];\nconsole.log("sorted:", [...items].sort((a, b) => a - b));\n' },
];

function openLab(initialTab = 'snippets') {
  const dlg = $('#dlg-lab');
  const body = $('#lab-body');
  let curTab = initialTab;

  const insertAtCursor = (snippet) => {
    const f = activeFile();
    if (!f) { createVirtualFile('snippet.txt', snippet); dlg.close(); return; }
    const ta = $('#code-input');
    const s = ta.selectionStart || 0, e = ta.selectionEnd || 0;
    mutateFileText(f, f.text.slice(0, s) + snippet + f.text.slice(e), s + snippet.length, s + snippet.length);
    setStatus('Inserted snippet (Undo available).');
    dlg.close();
  };

  const render = () => {
    body.replaceChildren();
    const tabs = [
      ['snippets', 'Snippets'],
      ['bookmarks', 'Bookmarks'],
      ['checkpoints', 'Checkpoints'],
      ['search', 'Search'],
      ['compare', 'Compare'],
      ['scratchpad', 'Scratchpad'],
      ['session', 'Session'],
    ];
    const bar = el('div', 'lab-tabs');
    for (const [id, label] of tabs) {
      const b = el('button', 'lab-tab' + (curTab === id ? ' is-active' : ''), label);
      b.type = 'button';
      b.onclick = () => { curTab = id; render(); };
      bar.append(b);
    }
    body.append(bar);

    const pane = el('div', 'list-stack');
    if (curTab === 'snippets') {
      const all = [...BUILTIN_SNIPPETS, ...state.lab.snippets];
      const nameInp = el('input', 'field'); nameInp.placeholder = 'Custom snippet label...';
      const codeInp = el('textarea', 'field'); codeInp.rows = 2; codeInp.placeholder = 'Snippet code...';
      const saveBtn = el('button', 'pill-action', 'Save Custom Snippet'); saveBtn.type = 'button';
      saveBtn.onclick = () => {
        if (!nameInp.value.trim() || !codeInp.value) return;
        state.lab.snippets.unshift({ label: nameInp.value.trim(), code: codeInp.value, custom: true });
        persistLab(); render();
      };
      pane.append(nameInp, codeInp, saveBtn);
      all.forEach((sn, idx) => {
        const card = el('div', 'info-card');
        const row = el('div', 'row-between');
        row.append(el('strong', '', sn.label));
        const acts = el('div', 'row-gap');
        const ins = el('button', 'pill-action', 'Insert'); ins.type = 'button';
        ins.onclick = () => insertAtCursor(sn.code);
        acts.append(ins);
        if (sn.custom) {
          const del = el('button', 'pill-action', 'Delete'); del.type = 'button';
          del.onclick = () => { state.lab.snippets.splice(idx - BUILTIN_SNIPPETS.length, 1); persistLab(); render(); };
          acts.append(del);
        }
        row.append(acts);
        card.append(row, el('code', 'muted-small', sn.code.trim().slice(0, 120)));
        pane.append(card);
      });
    } else if (curTab === 'bookmarks') {
      const addBtn = el('button', 'btn-blue', 'Bookmark Active Line'); addBtn.type = 'button';
      addBtn.onclick = () => {
        const f = activeFile(); if (!f) { setStatus('Open a file first.'); return; }
        const ta = $('#code-input');
        const lineIdx = lineColFromOffset(f.text, ta.selectionStart || 0).line - 1;
        const anchor = (f.text.split('\n')[lineIdx] || '');
        state.lab.bookmarks.unshift({ id: uid(), fileId: f.id, path: f.path, line: lineIdx, anchor });
        persistLab(); render();
      };
      pane.append(addBtn);
      if (!state.lab.bookmarks.length) pane.append(el('p', 'muted-small', 'No bookmarks yet.'));
      state.lab.bookmarks.forEach((bm, idx) => {
        const card = el('div', 'info-card');
        const row = el('div', 'row-between');
        row.append(el('strong', '', `${bm.path}:${bm.line + 1}`));
        const acts = el('div', 'row-gap');
        const go = el('button', 'pill-action', 'Jump'); go.type = 'button';
        go.onclick = () => {
          const f = state.files.find(x => x.id === bm.fileId || x.path === bm.path);
          if (!f) { setStatus('File no longer open.'); return; }
          const located = locateBookmark(f.text, bm);
          jumpToLine(f.id, (located ?? bm.line) + 1, 1);
          dlg.close();
        };
        const del = el('button', 'pill-action', 'Remove'); del.type = 'button';
        del.onclick = () => { state.lab.bookmarks.splice(idx, 1); persistLab(); render(); };
        acts.append(go, del);
        row.append(acts);
        card.append(row, el('code', 'muted-small', bm.anchor.trim().slice(0, 90) || '(blank line)'));
        pane.append(card);
      });
    } else if (curTab === 'checkpoints') {
      const labelInp = el('input', 'field'); labelInp.placeholder = 'Checkpoint label (optional)...';
      const saveBtn = el('button', 'btn-blue', 'Save Checkpoint of Active File'); saveBtn.type = 'button';
      saveBtn.onclick = () => {
        const f = activeFile(); if (!f) { setStatus('Open a file first.'); return; }
        state.lab.checkpoints.unshift({ id: uid(), fileId: f.id, path: f.path, label: labelInp.value.trim() || `${f.name} @ ${new Date().toLocaleTimeString()}`, text: f.text });
        state.lab.checkpoints = state.lab.checkpoints.slice(0, 20);
        persistLab(); render();
      };
      pane.append(labelInp, saveBtn);
      const diffOut = el('pre', 'mono-log');
      if (!state.lab.checkpoints.length) pane.append(el('p', 'muted-small', 'No checkpoints saved yet.'));
      state.lab.checkpoints.forEach((cp, idx) => {
        const card = el('div', 'info-card');
        const row = el('div', 'row-between');
        row.append(el('strong', '', cp.label), el('small', 'muted-small', cp.path));
        const acts = el('div', 'row-gap');
        const cmp = el('button', 'pill-action', 'Diff'); cmp.type = 'button';
        cmp.onclick = () => {
          const f = state.files.find(x => x.id === cp.fileId || x.path === cp.path);
          diffOut.textContent = f ? previewDifference(cp.text, f.text) : 'Target file not in workspace.';
        };
        const rest = el('button', 'pill-action', 'Restore'); rest.type = 'button';
        rest.onclick = async () => {
          const f = state.files.find(x => x.id === cp.fileId || x.path === cp.path);
          if (!f) { setStatus('Target file not in workspace.'); return; }
          const ok = await astraConfirm(`Restore "${cp.label}" into ${f.path}? Undo remains available.`, 'Restore Checkpoint', 'Restore');
          if (!ok) return;
          mutateFileText(f, cp.text); openTab(f.id); dlg.close();
        };
        const del = el('button', 'pill-action', 'Delete'); del.type = 'button';
        del.onclick = () => { state.lab.checkpoints.splice(idx, 1); persistLab(); render(); };
        acts.append(cmp, rest, del);
        card.append(row, acts);
        pane.append(card);
      });
      pane.append(diffOut);
    } else if (curTab === 'search') {
      const inp = el('input', 'field'); inp.placeholder = 'Search all open workspace files...';
      const cs = el('input', ''); cs.type = 'checkbox';
      const csLab = el('label', 'check-label'); csLab.append(cs, ' Match case');
      const resBox = el('div', 'list-stack');
      const runSearch = () => {
        resBox.replaceChildren();
        const hits = matchTabs(state.files, inp.value, cs.checked);
        if (!hits.length) { resBox.append(el('p', 'muted-small', inp.value.trim() ? 'No matches.' : 'Type to search.')); return; }
        for (const h of hits) {
          const b = el('button', 'search-hit'); b.type = 'button';
          b.append(el('strong', '', `${h.name}:${h.line + 1}:${h.col + 1}`), el('span', '', h.preview));
          b.onclick = () => { jumpToLine(h.id, h.line + 1, h.col + 1); dlg.close(); };
          resBox.append(b);
        }
      };
      inp.oninput = runSearch; cs.onchange = runSearch;
      pane.append(inp, csLab, resBox);
    } else if (curTab === 'compare') {
      if (state.files.length < 2) {
        pane.append(el('p', 'muted-small', 'Open at least 2 files to compare side by side.'));
      } else {
        const sA = el('select', 'field'), sB = el('select', 'field');
        state.files.forEach(f => {
          const o1 = el('option', '', f.path); o1.value = f.id; sA.append(o1);
          const o2 = el('option', '', f.path); o2.value = f.id; sB.append(o2);
        });
        sB.value = state.files[1].id;
        const out = el('pre', 'mono-log');
        const upd = () => {
          const a = state.files.find(x => x.id === sA.value);
          const b = state.files.find(x => x.id === sB.value);
          out.textContent = (a && b) ? previewDifference(a.text, b.text) : '';
        };
        sA.onchange = upd; sB.onchange = upd; upd();
        pane.append(sA, sB, out);
      }
    } else if (curTab === 'scratchpad') {
      const area = el('textarea', 'field'); area.rows = 10;
      area.placeholder = 'Offline scratchpad for formulas, notes, algorithm steps...';
      area.value = state.lab.scratchpad || '';
      area.oninput = () => { state.lab.scratchpad = area.value.slice(0, 65536); persistLab(); };
      pane.append(el('p', 'muted-small', 'Saved locally on device (never uploaded).'), area);
    } else {
      const zipBtn = el('button', 'btn-blue', 'Export Workspace ZIP (.zip)');
      zipBtn.type = 'button';
      zipBtn.onclick = () => exportWorkspaceZip();
      const jsonBtn = el('button', 'pill-action', 'Export Session Archive (.json)');
      jsonBtn.type = 'button';
      jsonBtn.onclick = () => {
        try {
          const data = archive(state.files.slice(0, 12));
          downloadOrSaveText('lab-export', 'astra-codex-session.json', data, 'application/json');
          setStatus('Session archive exported.');
        } catch (e) { setStatus(`Export failed: ${e.message}`); }
      };
      const area = el('textarea', 'field'); area.rows = 4; area.placeholder = 'Paste session JSON to import...';
      const imp = el('button', 'pill-action', 'Import Pasted Session'); imp.type = 'button';
      imp.onclick = () => {
        try {
          const files = readArchive(area.value);
          files.forEach(x => createVirtualFile(x.name, x.text));
          setStatus(`Imported ${files.length} file(s).`);
          dlg.close();
        } catch (e) { setStatus(`Import error: ${e.message}`); }
      };
      pane.append(
        el('p', 'muted-small', 'Export all workspace files as a portable multi-file ZIP (up to 4 MiB), or archive/import up to 12 files as JSON.'),
        zipBtn, jsonBtn, area, imp
      );
    }
    body.append(pane);
  };
  render();
  dlg.showModal();
}

async function openIcons() {
  if (!isExtEnabled('astra.icon-kit')) {
    setStatus('Enable "Astra Design Icons" in Extensions.');
    return;
  }
  const dlg = $('#dlg-icons');
  const grid = $('#icon-grid');
  const data = await fetch('design/icons/manifest.json').then(r => r.json()).catch(() => []);
  const draw = () => {
    const q = ($('#icon-query').value || '').toLowerCase();
    grid.replaceChildren();
    let shown = 0;
    for (const ic of data) {
      if (q && !(ic.label + ic.id + (ic.category || '')).toLowerCase().includes(q)) continue;
      const tile = el('div', 'icon-tile');
      const img = document.createElement('img'); img.src = `design/icons/svg/${ic.id}.svg`; img.alt = '';
      tile.append(img, el('span', '', ic.label));
      grid.append(tile); shown++;
    }
    $('#icon-count').textContent = `${shown} / ${data.length} bundled SVG icons`;
  };
  $('#icon-query').oninput = draw; draw(); dlg.showModal();
}

function openInfoModal(mode = 'about') {
  const body = $('#dlg-info-body');
  body.replaceChildren();
  if (mode === 'google-oauth') {
    $('#dlg-info-title').textContent = 'Google Sign-In (Setup Required)';
    body.append(
      el('p', '', 'Google Sign-In requires a registered OAuth client and Android Credential Manager integration. No account is needed for offline coding.'),
      el('p', 'muted-small', 'Astra Codex never shows a fake login screen or embeds tokens. All local editing, MicroPython, TypeScript 5.8, SQLite 3, Live Preview, and Local Git commits work offline without any account.')
    );
  } else if (mode === 'settings-sync') {
    $('#dlg-info-title').textContent = 'Settings Sync (Local Only)';
    body.append(
      el('p', '', 'Cloud Settings Sync is disabled in this offline-first build.'),
      el('p', 'muted-small', 'Use Export Workspace ZIP and Import ZIP under Files to back up or transfer projects across devices safely. Editor settings and extension preferences persist locally on device.')
    );
  } else if (mode === 'docs') {
    $('#dlg-info-title').textContent = 'Offline Runtime & Feature Guide';
    body.append(el('p', 'muted-small', 'Astra Codex v1.5.0-rc4 (versionCode 11 · Android API 26–36):'));
    const list = el('ul', '');
    [
      'Production RC Layout: Responsive Run & Debug view, smooth pointer-captured splitters, inline Explorer CRUD & branded dialogs (zero origin popups), dismissible Welcome yielding No editor open, collapsed AI Attach context popover (all OFF by default), colored Devicon language SVGs, Lucide action icons & 150 unique extension tiles.',
      'Astra Studio (12 Exclusive Tools): Student Lab, Offline Runtime Center (live self-tests), Code & Output Notebook (.ipynb 4.5 import/export), Assignment Workspace (real output reports), Smart Error Guide, Checkpoints, Customizable Mobile Quick Keys, Project Templates, Offline Learning Library, Runtime Benchmark Lab, Data Science Studio (real CSV stats + SVG charts), and AI Agent hub.',
      'Persistent Workspace (SAF): Selected folder URIs are stored via takePersistableUriPermission and native SharedPreferences so Astra Codex reopens your workspace automatically across close, force-stop, reboot, and updates.',
      'Python (.py): Real MicroPython v1.24.1 WASM in isolated Web Worker with stdin line queue, pure-Python statistics & csv subsets, streaming stdout/stderr, clickable traceback jumps & Stop button. (NOT full CPython 3.12 / pip / NumPy / pandas / matplotlib / seaborn / SciPy / scikit-learn.)',
      'TypeScript (.ts / .tsx): Official Apache-2.0 TypeScript 5.8.3 compiler (tsc) with strict syntax/type diagnostics, clickable jump chips & isolated JS Sandbox execution.',
      'SQL (.sql): Real SQLite 3 (sql.js v1.13.0 WASM) with optional persistent DB, Reset DB, multi-statement tables & CSV/JSON export.',
      'JavaScript (.js / .mjs): Isolated sandboxed iframe with console capture, error jumps & 5 s timeout.',
      'HTML / CSS / SVG: Multi-file Live Preview with sibling CSS/JS bundling, responsive viewports & isolated iframe.',
      'Extensions (150 Astra-Native Modules): Fresh install starts at 150 available / 0 installed (opt-in bundled activation). Modules 101–150 cover bounded non-eval language helpers, diagnostics, formatters, converters & templates. Selecting any row opens its matching canonical center tab.',
      'External AI (Optional BYO Key): Configure Gemini (x-goog-api-key), OpenAI (Chat/Responses) or HTTPS compatible endpoints in center Settings → AI Providers. Keys are encrypted via Android Keystore (AES-256-GCM). Every prompt requires consent before sending project context; Agent edits render unified diffs with Approve/Reject.',
      'Not bundled: Native OS C/C++/Java/Kotlin/R/Rust/Go compilers, full CPython/data-science wheels, OS PTY shell, remote GitHub push.',
    ].forEach(t => list.append(el('li', 'muted-small', t)));
    body.append(list);
  } else {
    $('#dlg-info-title').textContent = 'Astra Codex';
    body.append(
      el('p', '', 'Astra Codex — compact desktop-class offline-first Android coding IDE built on TechNovaLabsX/Astra-Codex.'),
      el('p', 'muted-small', 'Version: 1.5.0-rc4 · versionCode 11 · Application ID: io.technovalabsx.astracodex.preview · Android API 26–36'),
      el('p', 'muted-small', 'Permissions: INTERNET (user-authorized HTTPS AI only) and POST_NOTIFICATIONS (optional, requested once on first launch; configurable later in Settings). usesCleartextTraffic="false", allowBackup="false", zero native .so libraries (16 KB page-size safe).'),
      el('p', 'muted-small', 'Storage & Security: Persistent Android SAF folder grants, safe ZIP import/export with traversal guards, Android Keystore AES-256-GCM for optional AI API keys.'),
    );
  }
  $('#dlg-info').showModal();
}

/* --- EDITOR TRANSFORM HELPERS --- */
function runFormatDocument() {
  const f = activeFile();
  if (!f) { setStatus('Open a file to format.'); return; }
  try {
    const next = formatDocument(f.name, f.text, state.settings.tabSize);
    if (next !== f.text) { mutateFileText(f, next); setStatus(`Formatted ${f.name} (Undo available).`); }
    else setStatus(`${f.name} already formatted.`);
  } catch (e) { setStatus(`Format error: ${e.message}`); }
}

function runToggleComment() {
  const f = activeFile(); if (!f) return;
  const ta = $('#code-input');
  const r = toggleLineComment(f.text, ta.selectionStart || 0, ta.selectionEnd || 0, f.name);
  if (r.changed) mutateFileText(f, r.text, r.start, r.end);
  else setStatus(`No line comment syntax for ${detectLanguage(f.name)}.`);
}

function runDuplicateLine() {
  const f = activeFile(); if (!f) return;
  const ta = $('#code-input');
  const r = duplicateCurrentLine(f.text, ta.selectionStart || 0, ta.selectionEnd || 0);
  mutateFileText(f, r.text, r.start, r.end);
}

function runDeleteLine() {
  const f = activeFile(); if (!f) return;
  const ta = $('#code-input');
  const r = deleteCurrentLine(f.text, ta.selectionStart || 0, ta.selectionEnd || 0);
  mutateFileText(f, r.text, r.start, r.end);
}

function runMoveLine(dir) {
  const f = activeFile(); if (!f) return;
  const ta = $('#code-input');
  const r = moveSelectedLines(f.text, ta.selectionStart || 0, ta.selectionEnd || 0, dir);
  if (r.changed) mutateFileText(f, r.text, r.start, r.end);
}

function runSortLines() {
  const f = activeFile(); if (!f) return;
  const ta = $('#code-input');
  const s = ta.selectionStart || 0, ed = ta.selectionEnd || 0;
  if (ed > s) {
    const chunk = sortLines(f.text.slice(s, ed));
    mutateFileText(f, f.text.slice(0, s) + chunk + f.text.slice(ed), s, s + chunk.length);
  } else {
    mutateFileText(f, sortLines(f.text));
  }
  setStatus('Sorted lines (Undo available).');
}

function runTrimWhitespace() {
  const f = activeFile(); if (!f) return;
  const next = trimTrailingSpaces(f.text);
  if (next !== f.text) { mutateFileText(f, next); setStatus('Trimmed trailing whitespace (Undo available).'); }
  else setStatus('No trailing whitespace found.');
}

function runCaseConvert(mode) {
  const f = activeFile(); if (!f) return;
  const ta = $('#code-input');
  const s = ta.selectionStart || 0, ed = ta.selectionEnd || 0;
  if (ed > s) {
    const next = convertTextCase(f.text.slice(s, ed), mode);
    mutateFileText(f, f.text.slice(0, s) + next + f.text.slice(ed), s, s + next.length);
    setStatus(`Converted selection to ${mode}.`);
  } else {
    const next = convertTextCase(f.text, mode);
    mutateFileText(f, next);
    setStatus(`Converted file text to ${mode}.`);
  }
}

function continueWorkspace() {
  const targetTab = state.openTabs.find(id => id !== WELCOME_ID && state.files.some(f => f.id === id));
  if (targetTab) { openTab(targetTab); return; }
  if (state.files.length) { openTab(state.files[0].id); return; }
  openSampleWorkspace();
}

function exportOutputLog() {
  if (!state.outputRaw.trim()) { setStatus('Output log is empty.'); return; }
  downloadOrSaveText('output-export', 'astra-output.log', state.outputRaw, 'text/plain;charset=utf-8');
  setStatus('Exported output log.');
}

function cycleDensity() {
  const order = ['ultra', 'compact', 'comfortable'];
  const idx = order.indexOf(state.settings.density || 'compact');
  state.settings.density = order[(idx + 1) % order.length];
  persistSettings();
  applySettings();
  setStatus(`UI Density: ${state.settings.density}`);
}

function runGotoDefinition() {
  const f = activeFile(); if (!f) return;
  const ta = $('#code-input');
  const sym = wordAtCursor(f.text, ta.selectionStart || 0);
  if (!sym) { setStatus('Place cursor on a symbol name.'); return; }
  const hits = findDefinition(state.files, sym);
  if (!hits.length) { setStatus(`No definition found for "${sym}" in workspace.`); return; }
  const target = hits[0];
  jumpToLine(target.fileId, target.line, target.col);
  setStatus(`Definition: ${target.path}:${target.line} (${hits.length} match)`);
}

/* --- EXTERNAL AI PROVIDERS, CONSENT & AGENT DIFF REVIEW --- */
const aiPending = new Map();

function aiPresetFor(providerId) {
  return AI_PROVIDER_PRESETS[providerId] || AI_PROVIDER_PRESETS.gemini;
}

function renderAiStatus() {
  const cfg = state.aiConfig;
  const hasKey = !!cfg.hasKey;
  const live = hasKey && !!cfg.connected;
  const badgeText = live ? 'Connected' : (hasKey ? 'Key Saved' : 'Not connected');
  const shortBadge = live ? 'LIVE' : (hasKey ? 'KEY' : 'OFF');
  const cls = live ? 'rt-ok' : (hasKey ? 'rt-ok' : 'rt-off');

  const hdr = $('#ai-header-badge');
  if (hdr) { hdr.textContent = shortBadge; hdr.className = cls; }
  const stRt = $('#st-runtime');
  if (stRt) stRt.textContent = live ? 'Offline · AI Live' : 'Offline Ready';
  const setSt = $('#ai-set-status');
  if (setSt) { setSt.textContent = badgeText; setSt.className = cls; }
  const acctSt = $('#acct-ai-badge');
  if (acctSt) { acctSt.textContent = badgeText; acctSt.className = cls; }
  const conn = $('#ai-conn-state');
  const ctxCount = ['ai-ctx-file', 'ai-ctx-diag', 'ai-ctx-out', 'ai-ctx-tree'].filter(id => $('#' + id)?.checked).length;
  const ctxPill = $('#ai-ctx-count');
  if (ctxPill) ctxPill.textContent = ctxCount ? String(ctxCount) : '';
  if (conn) {
    const host = hostFromEndpoint(cfg.endpoint);
    const ctxTxt = ctxCount ? `${ctxCount} context attached` : 'no context shared';
    conn.textContent = hasKey ? `${cfg.provider.toUpperCase()} · ${cfg.model}${host ? ` (${host})` : ''} · ${ctxTxt}` : `Offline · ${ctxTxt}`;
  }
  const cardTitle = $('#ai-card-title');
  if (cardTitle) {
    cardTitle.textContent = hasKey ? `${cfg.provider.toUpperCase()} · ${cfg.model}` : 'Ready for your question';
  }
  const hint = $('#ai-set-key-hint');
  if (hint) {
    if (!globalThis.NovaAndroid?.saveAiConfig) {
      hint.textContent = 'Browser preview: Android Keystore unavailable — keys are never stored in localStorage.';
    } else if (hasKey) {
      hint.textContent = `Keystore encrypted key stored (${cfg.keyHint || '••••'}). Leave key blank to keep it.`;
    } else {
      hint.textContent = 'No key stored.';
    }
  }
  const modeDesc = $('#ai-mode-desc');
  if (modeDesc) {
    if (state.aiMode === 'agent') {
      modeDesc.textContent = hasKey
        ? 'Agent mode: proposes file edits as unified diffs. You must approve each edit or command before it runs.'
        : 'Agent mode: requires your API key in Settings → AI Providers. Offline coding works fully when disconnected.';
    } else {
      modeDesc.textContent = hasKey
        ? 'Ask mode: explains code & diagnoses errors using your Keystore-encrypted API key. Every prompt shows consent first.'
        : 'Ask mode: explains code & errors using your own API key (Settings → AI Providers). Offline coding works fully when disconnected.';
    }
  }
  if ($('#ai-set-provider') && cfg.provider) $('#ai-set-provider').value = cfg.provider;
  if ($('#ai-set-endpoint') && cfg.endpoint && document.activeElement !== $('#ai-set-endpoint')) $('#ai-set-endpoint').value = cfg.endpoint;
  if ($('#ai-set-model') && cfg.model && document.activeElement !== $('#ai-set-model')) $('#ai-set-model').value = cfg.model;
}

function loadAiConfig() {
  if (globalThis.NovaAndroid?.getAiConfig) {
    try {
      const parsed = JSON.parse(globalThis.NovaAndroid.getAiConfig());
      if (parsed && typeof parsed === 'object') {
        state.aiConfig = {
          nativeVault: true,
          provider: parsed.provider || 'gemini',
          endpoint: parsed.endpoint || aiPresetFor(parsed.provider).endpoint,
          model: parsed.model || aiPresetFor(parsed.provider).defaultModel,
          hasKey: !!parsed.hasKey,
          keyHint: parsed.keyHint || '',
          connected: !!parsed.connected,
        };
      }
    } catch {}
  }
  renderAiStatus();
}

function openAiSettings() {
  openSettingsTab('ai');
}

function saveAiProvider() {
  const provider = $('#ai-set-provider')?.value || 'gemini';
  const endpoint = ($('#ai-set-endpoint')?.value || '').trim();
  const model = ($('#ai-set-model')?.value || '').trim();
  const apiKey = ($('#ai-set-key')?.value || '').trim();
  const msg = $('#ai-set-msg');
  if (!endpoint.startsWith('https://')) {
    if (msg) msg.textContent = 'Endpoint must start with https:// (cleartext HTTP is disabled).';
    return;
  }
  if (!model) {
    if (msg) msg.textContent = 'Enter a valid model ID.';
    return;
  }
  if (!globalThis.NovaAndroid?.saveAiConfig) {
    if (msg) msg.textContent = 'Android Keystore is unavailable in browser preview. Keys are never saved to localStorage — install the APK on Android to save keys.';
    setStatus('Keystore unavailable in browser preview.');
    return;
  }
  const reqId = nextReq('aicfg');
  aiPending.set(reqId, { kind: 'save' });
  if (msg) msg.textContent = 'Encrypting & saving in Android Keystore...';
  globalThis.NovaAndroid.saveAiConfig(reqId, provider, endpoint, model, apiKey);
  if ($('#ai-set-key')) $('#ai-set-key').value = '';
}

function testAiProvider() {
  const msg = $('#ai-set-msg');
  if (!globalThis.NovaAndroid?.testAiConnection) {
    if (msg) msg.textContent = 'Connection test requires Android APK with Keystore-stored API key.';
    return;
  }
  if (!state.aiConfig.hasKey) {
    if (msg) msg.textContent = 'Save an API key first.';
    return;
  }
  const reqId = nextReq('aitest');
  aiPending.set(reqId, { kind: 'test' });
  if (msg) msg.textContent = 'Testing HTTPS connection...';
  globalThis.NovaAndroid.testAiConnection(reqId);
}

async function clearAiProvider() {
  const msg = $('#ai-set-msg');
  state.aiTrustedHosts.clear();
  if (!globalThis.NovaAndroid?.clearAiConfig) {
    state.aiConfig.hasKey = false;
    state.aiConfig.connected = false;
    state.aiConfig.keyHint = '';
    renderAiStatus();
    if (msg) msg.textContent = 'Cleared local session state.';
    return;
  }
  const ok = await astraConfirm('Disconnect and permanently remove your encrypted API key from Android Keystore?', 'Remove AI Key', 'Remove');
  if (!ok) return;
  const reqId = nextReq('aiclr');
  aiPending.set(reqId, { kind: 'clear' });
  globalThis.NovaAndroid.clearAiConfig(reqId);
}

function appendAiCodeCard(parent, lang, code) {
  const wrap = el('div', 'ai-code-block');
  const head = el('div', 'ai-code-head');
  head.append(el('span', '', lang || 'code'));
  const btns = el('div', 'row-gap');
  const copyBtn = el('button', 'crumb-btn', 'Copy');
  copyBtn.type = 'button';
  copyBtn.onclick = () => {
    void astraCopyText(code, 'Copied snippet to clipboard.');
  };
  const insBtn = el('button', 'crumb-btn', 'Insert');
  insBtn.type = 'button';
  insBtn.onclick = () => {
    const f = activeFile();
    if (!f) { setStatus('Open a file to insert code.'); return; }
    const ta = $('#code-input');
    const pos = ta?.selectionStart ?? f.text.length;
    mutateFileText(f, f.text.slice(0, pos) + code + f.text.slice(pos), pos + code.length, pos + code.length);
    setStatus('Inserted code into active editor.');
  };
  btns.append(copyBtn, insBtn);
  head.append(btns);
  const pre = el('pre', '');
  pre.append(el('code', '', code));
  wrap.append(head, pre);
  parent.append(wrap);
}

function appendAiMessageContent(container, text) {
  const parts = splitMarkdownCodeBlocks(text);
  if (!parts.length) {
    container.append(el('div', '', text));
    return;
  }
  for (const p of parts) {
    if (p.type === 'code') appendAiCodeCard(container, p.lang, p.value);
    else if (p.value.trim()) container.append(el('div', '', p.value.trim()));
  }
}

function applyAgentEdit(edit) {
  const clean = sanitizeRelPath(edit.path);
  if (!clean) return 'Rejected unsafe path.';
  if (edit.action === 'delete') {
    const target = state.files.find(f => f.path === clean);
    if (!target) return `File not found: ${clean}`;
    state.files = state.files.filter(f => f.id !== target.id);
    closeTab(target.id);
    renderAll();
    persistWorkspace();
    return `Deleted ${clean}`;
  }
  const existing = state.files.find(f => f.path === clean);
  if (existing) {
    existing.past.push(existing.text);
    existing.text = edit.content;
    openTab(existing.id);
    renderEditor();
    renderTree();
    renderTabs();
    persistWorkspace();
    return `Updated ${clean} (Undo available)`;
  }
  createVirtualFile(clean, edit.content, { baseline: null });
  return `Created ${clean}`;
}

function appendAgentProposalCard(box, proposal) {
  const card = el('div', 'ai-diff-card');
  card.append(el('strong', '', `Proposed Changes: ${proposal.summary}`));
  for (const edit of proposal.edits) {
    const existing = state.files.find(f => f.path === edit.path);
    const before = existing ? existing.text : '';
    const after = edit.action === 'delete' ? '' : edit.content;
    const item = el('div', 'info-card');
    const row = el('div', 'row-between');
    row.append(
      el('strong', '', `${edit.action.toUpperCase()} · ${edit.path}`),
      el('span', 'ext-badge-status st-diag', 'PENDING')
    );
    const statusPill = row.lastChild;
    const pre = el('pre', 'ai-diff-pre');
    for (const line of computeCompactDiff(before, after)) {
      const cls = line.kind === 'add' ? 'diff-add' : line.kind === 'del' ? 'diff-del' : line.kind === 'meta' ? 'diff-meta' : 'diff-ctx';
      pre.append(el('span', cls, line.text));
    }
    const acts = el('div', 'row-gap');
    const approveBtn = el('button', 'btn-blue', 'Approve & Apply');
    approveBtn.type = 'button';
    const rejectBtn = el('button', 'pill-action', 'Reject');
    rejectBtn.type = 'button';
    approveBtn.onclick = () => {
      const resMsg = applyAgentEdit(edit);
      statusPill.textContent = 'APPLIED';
      statusPill.className = 'ext-badge-status st-ready';
      approveBtn.disabled = true;
      rejectBtn.disabled = true;
      setStatus(resMsg);
    };
    rejectBtn.onclick = () => {
      statusPill.textContent = 'REJECTED';
      statusPill.className = 'ext-badge-status st-req';
      approveBtn.disabled = true;
      rejectBtn.disabled = true;
      setStatus(`Rejected edit for ${edit.path}`);
    };
    acts.append(approveBtn, rejectBtn);
    item.append(row, pre, acts);
    card.append(item);
  }
  for (const cmd of proposal.commands) {
    const cmdRow = el('div', 'info-card');
    const top = el('div', 'row-between');
    top.append(el('strong', '', 'Suggested Console Command'));
    const runBtn = el('button', 'pill-action', 'Run');
    runBtn.type = 'button';
    runBtn.onclick = () => {
      switchPanel('terminal');
      void execTerminal(cmd);
    };
    top.append(runBtn);
    cmdRow.append(top, el('small', '', cmd));
    card.append(cmdRow);
  }
  box.append(card);
}

function sendConsentedAiRequest(pending) {
  if (!pending) return;
  if (pending.imagePayload?.length && !globalThis.NovaAndroid?.sendAiRequestWithAttachments) {
    setStatus('Image transport is unavailable. Attachments were not sent.');
    $('#ai-messages')?.append(el('div', 'ai-msg', 'This build cannot send image contents. Choose a supported provider/build or remove the image and retry.'));
    return;
  }
  const reqId = nextReq('aichat');
  aiPending.set(reqId, { kind: 'chat', mode: pending.mode });
  state.aiInFlight = true;
  if ($('#ai-send-btn')) $('#ai-send-btn').disabled = true;
  setStatus(`Sending ${pending.mode.toUpperCase()} prompt to ${pending.host}...`);
  const box = $('#ai-messages');
  if (pending.promptText) box?.append(el('div', 'ai-msg user', `[${pending.mode.toUpperCase()}] ${pending.promptText}`));
  const wait = el('div', 'ai-msg ai-wait', `Waiting for ${pending.provider.toUpperCase()} (${pending.model})...`);
  wait.id = `wait-${reqId}`;
  box?.append(wait);
  if (box) box.scrollTop = box.scrollHeight;
  const maxTok = pending.mode === 'agent' ? 2048 : 1200;
  if (pending.imagePayload?.length && globalThis.NovaAndroid?.sendAiRequestWithAttachments) {
    globalThis.NovaAndroid.sendAiRequestWithAttachments(reqId, pending.systemPrompt, pending.userPrompt, maxTok, JSON.stringify(pending.imagePayload));
  } else {
    globalThis.NovaAndroid.sendAiRequest(reqId, pending.systemPrompt, pending.userPrompt, maxTok);
  }
}

function showAiConsentModal(pending) {
  state.aiPendingConsent = pending;
  const box = $('#ai-consent-summary');
  if (box) {
    box.replaceChildren(
      el('div', '', `Provider: ${pending.provider.toUpperCase()} · Model: ${pending.model}`),
      el('div', '', `Host: https://${pending.host}`),
      el('div', '', `Mode: ${pending.mode.toUpperCase()}`),
      el('div', '', `Context attached: ${pending.manifest.length ? pending.manifest.join(', ') : 'Prompt text only (no files)'}`),
      el('div', '', `Payload size: ~${pending.totalBytes} bytes (API keys redacted)`),
    );
  }
  if ($('#ai-consent-session')) $('#ai-consent-session').checked = false;
  $('#dlg-ai-consent')?.showModal();
}

function handleAiSubmit(text) {
  const promptText = String(text || '').trim();
  if (!promptText || state.aiInFlight) return;
  const box = $('#ai-messages');
  if (!box) return;
  if (!state.aiConfig.hasKey || !globalThis.NovaAndroid?.sendAiRequest) {
    box.append(el('div', 'ai-msg', 'Not connected: Configure your API key in Settings → AI Providers (Android Keystore encrypted). Your prompt stayed local and zero data left this device.'));
    box.scrollTop = box.scrollHeight;
    return;
  }
  const host = hostFromEndpoint(state.aiConfig.endpoint);
  if (!host) {
    box.append(el('div', 'ai-msg', 'Invalid HTTPS endpoint. Check Settings → AI Providers.'));
    box.scrollTop = box.scrollHeight;
    return;
  }
  const bundle = buildContextBundle({
    activeFile: activeFile(),
    diagnostics: [
      ...(state.lastDiagnostics || []),
      ...(state.tsDiagnostics?.fileId === activeFile()?.id ? state.tsDiagnostics.items : []),
    ],
    lastOutput: state.outputRaw,
    files: state.files,
    includeFile: !!$('#ai-ctx-file')?.checked,
    includeDiagnostics: !!$('#ai-ctx-diag')?.checked,
    includeOutput: !!$('#ai-ctx-out')?.checked,
    includeTree: !!$('#ai-ctx-tree')?.checked,
  });
  const stagedTexts = [];
  const imagePayload = [];
  const attachManifest = [];
  let attachImgBytes = 0;
  for (const att of (state.stagedAiFiles || [])) {
    if (att.kind === 'image' && att.base64) {
      imagePayload.push({ mime: att.type, base64: att.base64, name: att.name });
      attachManifest.push(`Image: ${att.name} (${Math.max(1, Math.round(att.size / 1024))} KB)`);
      attachImgBytes += att.size;
    } else if (att.textContent) {
      stagedTexts.push(`### Attached: ${att.name} (${att.kind})\n${att.textContent}`);
      attachManifest.push(`${att.name} (${Math.max(1, Math.round(att.size / 1024))} KB)`);
    } else {
      attachManifest.push(`${att.name} (${att.note || 'metadata only — binary format unsupported'})`);
    }
  }
  const systemPrompt = buildSystemPrompt(state.aiMode);
  const parts = [];
  if (bundle.text) parts.push(bundle.text);
  if (stagedTexts.length) parts.push(stagedTexts.join('\n\n'));
  parts.push(`### User Request\n${promptText}`);
  const userPrompt = parts.join('\n\n');
  const pending = {
    provider: state.aiConfig.provider,
    model: state.aiConfig.model,
    host,
    mode: state.aiMode,
    promptText,
    systemPrompt,
    userPrompt,
    imagePayload,
    manifest: [...bundle.manifest, ...attachManifest],
    totalBytes: byteLen(systemPrompt) + byteLen(userPrompt) + attachImgBytes,
    hasNewAttachments: attachManifest.length > 0,
  };
  if (state.aiTrustedHosts.has(host) && !pending.hasNewAttachments) sendConsentedAiRequest(pending);
  else showAiConsentModal(pending);
}

window.astraAiConfigResult = (res) => {
  if (!res || typeof res !== 'object') return;
  const ctx = aiPending.get(res.reqId);
  aiPending.delete(res.reqId);
  const msg = $('#ai-set-msg');
  if (res.ok) {
    state.aiConfig = {
      nativeVault: true,
      provider: res.provider || state.aiConfig.provider,
      endpoint: res.endpoint || state.aiConfig.endpoint,
      model: res.model || state.aiConfig.model,
      hasKey: !!res.hasKey,
      keyHint: res.keyHint || '',
      connected: !!res.connected,
    };
    renderAiStatus();
    if (msg) msg.textContent = ctx?.kind === 'clear' ? 'API key removed from Android Keystore.' : 'Saved securely in Android Keystore. Tap Test to verify.';
    setStatus(ctx?.kind === 'clear' ? 'AI key removed.' : 'AI configuration saved.');
  } else {
    if (msg) msg.textContent = res.error || 'Failed to update AI settings.';
    setStatus('AI config error.');
  }
};

window.astraAiResult = (res) => {
  if (!res || typeof res !== 'object') return;
  const ctx = aiPending.get(res.reqId);
  aiPending.delete(res.reqId);
  state.aiInFlight = false;
  if ($('#ai-send-btn')) $('#ai-send-btn').disabled = false;
  $(`#wait-${res.reqId}`)?.remove();

  if (ctx?.kind === 'test') {
    const msg = $('#ai-set-msg');
    state.aiConfig.connected = !!res.ok;
    renderAiStatus();
    if (res.ok) {
      if (msg) msg.textContent = `Connected (${res.provider.toUpperCase()} · ${res.model} · HTTP ${res.statusCode}).`;
      setStatus('AI connection verified.');
    } else {
      if (msg) msg.textContent = `Connection failed: ${res.error || 'Unknown error'}`;
      setStatus('AI connection test failed.');
    }
    return;
  }

  const box = $('#ai-messages');
  if (!box) return;
  if (!res.ok) {
    box.append(el('div', 'ai-msg', `Provider error: ${res.error || 'Request failed.'}`));
    setStatus('AI request failed.');
    emitAstraEvent('ai-error', 'AI request failed. Check provider settings.', 'ai', 'error');
    box.scrollTop = box.scrollHeight;
    return;
  }
  state.aiConfig.connected = true;
  renderAiStatus();

  const reply = el('div', 'ai-msg');
  if (ctx?.mode === 'agent') {
    const parsed = parseAgentProposal(res.text || '');
    appendAiMessageContent(reply, parsed.explanation || (parsed.proposal ? parsed.proposal.summary : res.text || ''));
    box.append(reply);
    if (parsed.parseError) box.append(el('div', 'ai-msg', `Note: ${parsed.parseError}`));
    if (parsed.proposal) appendAgentProposalCard(box, parsed.proposal);
  } else {
    appendAiMessageContent(reply, res.text || '(empty response)');
    box.append(reply);
  }
  setStatus(`AI replied (${res.model}${res.usage ? ' · ' + res.usage : ''}).`);
  emitAstraEvent('ai-done', ctx?.mode === 'agent' ? 'Agent diff proposal ready for review' : 'AI answer ready', 'ai', 'ok');
  box.scrollTop = box.scrollHeight;
};

/* --- COMMAND PALETTE --- */
const COMMANDS = [
  ['new-file', 'File: New File...', 'Ctrl+N', () => promptNewFile()],
  ['new-folder', 'File: New Folder...', '', () => promptNewFolder()],
  ['open-file', 'File: Open File...', 'Ctrl+O', () => openFile()],
  ['open-folder', 'File: Open Folder (SAF)...', '', () => openFolder()],
  ['open-sample', 'File: Open Sample Workspace', '', () => openSampleWorkspace()],
  ['continue-ws', 'File: Continue Workspace', '', () => continueWorkspace()],
  ['import-zip', 'File: Import Workspace ZIP...', '', () => importWorkspaceZip()],
  ['save', 'File: Save', 'Ctrl+S', () => saveActive()],
  ['save-as', 'File: Save As...', '', () => saveAsActive()],
  ['export-zip', 'File: Export Workspace ZIP...', '', () => exportWorkspaceZip()],
  ['rename-file', 'File: Rename Active File...', '', () => renameFile(activeFile())],
  ['delete-file', 'File: Delete Active File', '', () => deleteFile(activeFile())],
  ['close-tab', 'File: Close Editor', '', () => closeTab(state.activeTab)],
  ['toggle-autosave', 'File: Toggle Auto Save', '', () => { state.settings.autoSave = !state.settings.autoSave; persistSettings(); applySettings(); setStatus(`Auto Save ${state.settings.autoSave ? 'on' : 'off'}`); }],
  ['undo', 'Edit: Undo', 'Ctrl+Z', () => { const f = activeFile(); if (f?.past.length) { f.future.push(f.text); mutateFileText(f, f.past.pop()); } }],
  ['redo', 'Edit: Redo', 'Ctrl+Y', () => { const f = activeFile(); if (f?.future.length) { f.past.push(f.text); mutateFileText(f, f.future.pop()); } }],
  ['format-doc', 'Edit: Format Document', 'Alt+Shift+F', () => runFormatDocument()],
  ['toggle-comment', 'Selection: Toggle Line Comment', 'Ctrl+/', () => runToggleComment()],
  ['dup-line', 'Selection: Duplicate Line', 'Alt+Shift+D', () => runDuplicateLine()],
  ['del-line', 'Selection: Delete Line', 'Ctrl+Shift+K', () => runDeleteLine()],
  ['move-line-up', 'Selection: Move Line Up', 'Alt+Up', () => runMoveLine(-1)],
  ['move-line-down', 'Selection: Move Line Down', 'Alt+Down', () => runMoveLine(1)],
  ['sort-lines', 'Selection: Sort Lines', '', () => runSortLines()],
  ['trim-ws', 'Selection: Trim Trailing Whitespace', '', () => runTrimWhitespace()],
  ['case-upper', 'Selection: Transform to UPPERCASE', '', () => runCaseConvert('upper')],
  ['case-lower', 'Selection: Transform to lowercase', '', () => runCaseConvert('lower')],
  ['case-title', 'Selection: Transform to Title Case', '', () => runCaseConvert('title')],
  ['find', 'Edit: Find', 'Ctrl+F', () => { $('#findbar').hidden = false; $('#find-input').focus(); }],
  ['replace', 'Edit: Find & Replace', 'Ctrl+H', () => { $('#findbar').hidden = false; $('#replace-input').focus(); }],
  ['goto-def', 'Go: Go to Definition', 'F12', () => runGotoDefinition()],
  ['suggest', 'Edit: Trigger Code Suggestions', 'Ctrl+Space', () => showSuggest(true)],
  ['select-all', 'Selection: Select All', '', () => { $('#code-input').focus(); $('#code-input').select(); }],
  ['open-toolkit', 'Tools: Offline Toolkit (26)', '', () => openToolkit()],
  ['open-lab', 'Tools: Workspace Lab (7 tabs)', '', () => openLab()],
  ['open-studio', 'Astra Studio: 12 Exclusive Student & Dev Tools', '', () => studio?.openStudio('lab')],
  ['studio-lab', 'Astra Studio: Student Lab (Guided Practice)', '', () => studio?.openStudio('lab')],
  ['studio-runtimes', 'Astra Studio: Offline Runtime Center', '', () => studio?.openStudio('runtimes')],
  ['studio-notebook', 'Astra Studio: Code & Output Notebook (.ipynb)', '', () => studio?.openStudio('notebook')],
  ['studio-assign', 'Astra Studio: Assignment Workspace & Report', '', () => studio?.openStudio('assign')],
  ['studio-errors', 'Astra Studio: Smart Error Guide (Offline)', '', () => studio?.openStudio('errors')],
  ['studio-checkpoints', 'Astra Studio: Workspace Checkpoints & Diff', '', () => studio?.openStudio('checkpoints')],
  ['studio-quickkeys', 'Astra Studio: Customize Mobile Quick Keys', '', () => studio?.openStudio('quickkeys')],
  ['studio-templates', 'Astra Studio: Project Templates', '', () => studio?.openStudio('templates')],
  ['studio-library', 'Astra Studio: Offline Learning Library', '', () => studio?.openStudio('library')],
  ['studio-bench', 'Astra Studio: Runtime Benchmark Lab', '', () => studio?.openStudio('bench')],
  ['studio-data', 'Astra Studio: Data Science Studio (CSV/SVG)', '', () => studio?.openStudio('data')],
  ['open-fold', 'View: Code Folding Regions...', '', () => studio?.openFoldNavigator()],
  ['open-icons', 'Help: Design Icon Catalog (120)', '', () => openIcons()],
  ['open-shortcuts', 'Help: Keyboard Shortcuts Reference', '', () => $('#dlg-shortcuts')?.showModal()],
  ['open-docs', 'Help: Offline Runtime Guide', '', () => openInfoModal('docs')],
  ['open-about', 'Help: About Astra Codex', '', () => openInfoModal('about')],
  ['open-welcome', 'View: Welcome Page', '', () => openTab(WELCOME_ID)],
  ['palette', 'View: Command Palette', 'Ctrl+K', () => openPalette()],
  ['toggle-sidebar', 'View: Toggle Primary Sidebar', 'Ctrl+B', () => { state.sidebarOpen = !state.sidebarOpen; applyLayout(); }],
  ['toggle-panel', 'View: Toggle Bottom Panel', 'Ctrl+J', () => { state.panelOpen = !state.panelOpen; applyLayout(); }],
  ['toggle-split', 'View: Toggle Split Editor', 'Ctrl+\\', () => { state.splitOpen = !state.splitOpen; applyLayout(); }],
  ['toggle-ai', 'View: Toggle AI Chat', '', () => { state.aiOpen = !state.aiOpen; if (isPortrait() && state.aiOpen) state.sidebarOpen = false; applyLayout(); }],
  ['toggle-focus', 'View: Toggle Focus Mode', '', () => { state.focusMode = !state.focusMode; applyLayout(); setStatus(`Focus Mode ${state.focusMode ? 'on' : 'off'}`); }],
  ['cycle-density', 'View: Cycle UI Density (Ultra/Compact/Comfortable)', '', () => cycleDensity()],
  ['toggle-wrap', 'View: Toggle Word Wrap', '', () => { state.settings.wrap = !state.settings.wrap; persistSettings(); applySettings(); }],
  ['toggle-minimap', 'View: Toggle Minimap', '', () => { state.settings.minimap = !state.settings.minimap; persistSettings(); applySettings(); }],
  ['zoom-in', 'View: Editor Zoom In', 'Ctrl+=', () => adjustEditorFontSize(1)],
  ['zoom-out', 'View: Editor Zoom Out', 'Ctrl+-', () => adjustEditorFontSize(-1)],
  ['zoom-reset', 'View: Editor Reset Zoom', 'Ctrl+0', () => adjustEditorFontSize(0)],
  ['goto-line', 'Go: Go to Line...', 'Ctrl+G', async () => { const f = activeFile(); if (!f) return; const v = await astraPrompt('Line number:', '', { title: 'Go to Line', okLabel: 'Go', validate: x => /^\d+$/.test((x || '').trim()) ? null : 'Enter a valid line number.' }); if (v && /^\d+$/.test(v.trim())) jumpToLine(f.id, Number(v.trim()), 1); }],
  ['view-explorer', 'View: Show Explorer', '', () => switchView('explorer')],
  ['view-search', 'View: Show Search', '', () => switchView('search')],
  ['view-scm', 'View: Show Source Control', '', () => switchView('scm')],
  ['view-run', 'View: Show Run & Debug', '', () => switchView('run')],
  ['view-extensions', 'View: Show Extensions (227)', '', () => switchView('extensions')],
  ['open-notifications', 'Settings: Notifications & Permissions', '', () => openSettingsTab('notifications')],
  ['open-about-me', 'Settings: About Me (E Hemanathan)', '', () => openSettingsTab('about-me')],
  ['ai-settings', 'AI: Configure AI Providers (BYO Key)...', '', () => openAiSettings()],
  ['ai-ask', 'AI: Open Ask Mode', '', () => { state.aiOpen = true; state.aiMode = 'ask'; applyLayout(); $$('.ai-mode-pill').forEach(x => x.classList.toggle('is-active', x.dataset.aiMode === 'ask')); renderAiStatus(); $('#ai-input')?.focus(); }],
  ['ai-agent', 'AI: Open Agent Mode (Diff Review)', '', () => { state.aiOpen = true; state.aiMode = 'agent'; applyLayout(); $$('.ai-mode-pill').forEach(x => x.classList.toggle('is-active', x.dataset.aiMode === 'agent')); renderAiStatus(); $('#ai-input')?.focus(); }],
  ['run-file', 'Run: Run Active File', 'Ctrl+Enter', () => runActiveFile()],
  ['stop-run', 'Run: Stop Running Task', '', () => { if (cancelActiveRun()) setStatus('Task stopped.'); }],
  ['preview', 'Run: Live Preview', '', () => openPreview()],
  ['run-diagnostics', 'Run: Check Problems', '', () => switchPanel('problems')],
  ['output-export', 'Terminal: Export Output Log', '', () => exportOutputLog()],
  ['panel-terminal', 'Terminal: Focus Workspace Console', '', () => { switchPanel('terminal'); $('#term-input').focus(); }],
  ['panel-output', 'Terminal: Focus Output', '', () => switchPanel('output')],
  ['panel-problems', 'Terminal: Focus Problems', '', () => switchPanel('problems')],
  ['panel-debug', 'Terminal: Focus Debug Console', '', () => switchPanel('debug')],
];

function execCmd(id) {
  closeMenus();
  const c = COMMANDS.find(x => x[0] === id);
  if (c) c[3]();
}

function openPalette() {
  const dlg = $('#dlg-palette');
  const inp = $('#palette-input');
  const list = $('#palette-list');
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    list.replaceChildren();
    for (const f of state.files) {
      if (q && !(f.path + f.name).toLowerCase().includes(q)) continue;
      const b = el('button', ''); b.type = 'button';
      b.append(el('span', '', `File: ${f.path}`), el('small', '', detectLanguage(f.name)));
      b.onclick = () => { dlg.close(); openTab(f.id); };
      list.append(b);
    }
    for (const [id, label, kb] of COMMANDS) {
      if (q && !label.toLowerCase().includes(q)) continue;
      const b = el('button', ''); b.type = 'button';
      b.append(el('span', '', label), el('small', '', kb));
      b.onclick = () => { dlg.close(); execCmd(id); };
      list.append(b);
    }
  };
  inp.value = ''; inp.oninput = draw;
  inp.onkeydown = (e) => { if (e.key === 'Enter') list.querySelector('button')?.click(); };
  draw(); dlg.showModal(); inp.focus();
}

/* --- MENUS, POPOVERS & RESIZERS --- */
function closePopovers() {
  state.openPopover = null;
  $$('.rail-popover').forEach(p => { p.hidden = true; });
  $('#btn-rail-account')?.setAttribute('aria-expanded', 'false');
  $('#btn-rail-manage')?.setAttribute('aria-expanded', 'false');
}

function togglePopover(popId, triggerBtn) {
  const pop = $(`#${popId}`);
  if (!pop) return;
  const wasOpen = !pop.hidden;
  closeMenus();
  closePopovers();
  if (!wasOpen) {
    pop.hidden = false;
    state.openPopover = popId;
    triggerBtn?.setAttribute('aria-expanded', 'true');
  }
}

function closeMenus() {
  $$('.menu-dropdown').forEach(d => { d.hidden = true; });
  $$('.menu-trigger').forEach(b => b.setAttribute('aria-expanded', 'false'));
}

function wireResizer(handleId, onDrag, onCommit) {
  const h = $(handleId);
  if (!h) return;
  h.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    e.preventDefault();
    let raf = 0;
    let lastEv = null;
    let active = true;
    const pid = e.pointerId;
    h.classList.add('is-dragging');
    document.body.classList.add('is-resizing');
    try { h.setPointerCapture(pid); } catch {}
    const flush = () => {
      raf = 0;
      if (active && lastEv) onDrag(lastEv);
    };
    const move = (ev) => {
      if (!active || ev.pointerId !== pid) return;
      lastEv = ev;
      if (!raf) raf = requestAnimationFrame(flush);
    };
    const end = (ev) => {
      if (!active || (ev && ev.pointerId !== undefined && ev.pointerId !== pid)) return;
      active = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      h.classList.remove('is-dragging');
      document.body.classList.remove('is-resizing');
      try { h.releasePointerCapture(pid); } catch {}
      h.removeEventListener('pointermove', move);
      h.removeEventListener('pointerup', end);
      h.removeEventListener('pointercancel', end);
      h.removeEventListener('lostpointercapture', end);
      onCommit?.();
    };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', end);
    h.addEventListener('pointercancel', end);
    h.addEventListener('lostpointercapture', end);
  });
}

function renderAll() {
  renderTree();
  renderTabs();
  renderEditor();
  renderRecents();
  applyLayout();
}

/* --- WIRE EVENTS --- */
function init() {
  loadSaved();
  if (isPortrait()) { state.sidebarOpen = false; state.aiOpen = false; }

  // Menus & popovers
  $$('.menu-trigger').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const dd = $(`#menu-${btn.dataset.menu}`);
      const wasOpen = !dd.hidden;
      closeMenus();
      closePopovers();
      if (!wasOpen) { dd.hidden = false; btn.setAttribute('aria-expanded', 'true'); }
    };
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#file-context-menu') && !e.target.closest('.tree-row') && !e.target.closest('#tree-root-btn')) dismissFileMenu();
    if (!e.target.closest('.menu-item')) closeMenus();
    if (!e.target.closest('.rail-popover') && !e.target.closest('#btn-rail-account') && !e.target.closest('#btn-rail-manage')) closePopovers();
    if (!e.target.closest('.suggest-popup') && !e.target.closest('#code-input')) hideSuggest();
    if (!e.target.closest('#ai-ctx-popover') && !e.target.closest('#ai-attach-btn')) {
      const pop = $('#ai-ctx-popover');
      if (pop && !pop.hidden) { pop.hidden = true; $('#ai-attach-btn')?.setAttribute('aria-expanded', 'false'); }
    }
  });
  $$('[data-cmd]').forEach(b => b.addEventListener('click', () => execCmd(b.dataset.cmd)));
  $$('[data-close-dialog]').forEach(b => b.addEventListener('click', () => {
    const dlg = $(`#${b.dataset.closeDialog}`);
    if (dlg?.id === 'dlg-preview') releasePreview();
    dlg?.close();
  }));
  $('#dlg-preview').addEventListener('close', releasePreview);
  $('#preview-allow-js').addEventListener('change', () => { if ($('#dlg-preview').open) openPreview(); });
  $('#preview-viewport')?.addEventListener('change', applyPreviewViewport);

  // Topbar controls
  $('#btn-brand').onclick = () => openInfoModal('about');
  $('#btn-command-center').onclick = openPalette;
  $('#btn-run-top').onclick = runActiveFile;
  $('#btn-mobile-menu').onclick = () => { state.sidebarOpen = !state.sidebarOpen; if (isPortrait() && state.sidebarOpen) state.aiOpen = false; applyLayout(); };
  $('#toggle-sidebar').onclick = () => { state.sidebarOpen = !state.sidebarOpen; if (isPortrait() && state.sidebarOpen) state.aiOpen = false; applyLayout(); };
  $('#toggle-panel').onclick = () => { state.panelOpen = !state.panelOpen; applyLayout(); };
  $('#toggle-split').onclick = () => { state.splitOpen = !state.splitOpen; applyLayout(); };
  $('#toggle-ai').onclick = () => { state.aiOpen = !state.aiOpen; if (isPortrait() && state.aiOpen) state.sidebarOpen = false; applyLayout(); };
  $('#drawer-backdrop').onclick = () => { state.sidebarOpen = false; state.aiOpen = false; closePopovers(); applyLayout(); };

  // Activity bar (top 5 views) & anchored rail popovers (Account & Manage)
  $$('.act-btn[data-view]').forEach(b => b.onclick = () => {
    closePopovers();
    if (state.activeView === b.dataset.view && state.sidebarOpen) state.sidebarOpen = false;
    else { switchView(b.dataset.view); return; }
    applyLayout();
  });
  $('#btn-rail-account')?.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover('pop-account', $('#btn-rail-account'));
  });
  $('#btn-rail-manage')?.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover('pop-manage', $('#btn-rail-manage'));
  });
  $$('[data-pop]').forEach(btn => btn.addEventListener('click', () => {
    const action = btn.dataset.pop;
    closePopovers();
    if (action === 'acct-google') openInfoModal('google-oauth');
    else if (action === 'acct-profile') openSettingsTab('accounts');
    else if (action === 'acct-sync') openInfoModal('settings-sync');
    else if (action === 'acct-help') openInfoModal('docs');
    else if (action === 'mgr-palette') openPalette();
    else if (action === 'mgr-settings') openSettingsTab('editor');
    else if (action === 'mgr-shortcuts') $('#dlg-shortcuts')?.showModal();
    else if (action === 'mgr-profiles') openSettingsTab('accounts');
    else if (action === 'mgr-theme') openSettingsTab('workbench');
    else if (action === 'mgr-ai') openSettingsTab('ai');
    else if (action === 'mgr-studio') studio?.openStudio('lab');
    else if (action === 'mgr-notifications') openSettingsTab('notifications');
    else if (action === 'mgr-about-me') openSettingsTab('about-me');
    else if (action === 'mgr-about') openInfoModal('about');
  }));

  // Center Settings tab navigation, search & SAF forget
  $$('.settings-nav-btn').forEach(b => b.addEventListener('click', () => {
    if ($('#center-settings-search')) $('#center-settings-search').value = '';
    selectSettingsSection(b.dataset.setNav || 'editor');
  }));
  $('#center-settings-search')?.addEventListener('input', () => selectSettingsSection(state.settingsSection || 'editor'));
  $('#set-saf-forget')?.addEventListener('click', async () => {
    const ok = await astraConfirm('Forget the saved folder link? Your actual files on disk are NOT deleted.', 'Forget Folder', 'Forget');
    if (!ok) return;
    state.treeUri = null;
    try { globalThis.NovaAndroid?.releasePersistedWorkspace?.(); } catch {}
    persistWorkspace();
    renderTree();
    selectSettingsSection('files');
    setStatus('Forgot saved folder link.');
  });

  const saveNotifPref = (id, key) => {
    $(id)?.addEventListener('change', (e) => {
      state.notifPrefs[key] = !!e.target.checked;
      try { localStorage.setItem(LS_NOTIFS, JSON.stringify(state.notifPrefs)); } catch {}
    });
  };
  saveNotifPref('#notif-inapp', 'inApp');
  saveNotifPref('#notif-welcome', 'welcomeToast');
  saveNotifPref('#notif-ai', 'ai');
  saveNotifPref('#notif-runtime', 'runtime');
  saveNotifPref('#notif-ext', 'extensions');
  saveNotifPref('#notif-workspace', 'workspace');
  $('#notif-enable-btn')?.addEventListener('click', () => {
    try { globalThis.NovaAndroid?.requestNotificationPermission?.(); } catch {}
  });
  $('#notif-history-btn')?.addEventListener('click', openNotifHistory);
  $('#notif-os-settings-btn')?.addEventListener('click', () => {
    try { globalThis.NovaAndroid?.openNotificationSettings?.(); } catch {}
  });
  $('#about-edit-save')?.addEventListener('click', () => {
    const nm = ($('#about-edit-name')?.value || '').trim().slice(0, 80) || 'E Hemanathan';
    const bio = ($('#about-edit-bio')?.value || '').trim().slice(0, 160) || 'B.Sc. Computer Science · Software Developer · Cybersecurity Researcher';
    state.aboutMe = { name: nm, bio };
    try { localStorage.setItem(LS_ABOUT, JSON.stringify(state.aboutMe)); } catch {}
    renderAboutMe();
    emitAstraEvent('about-saved', 'Profile bio updated locally.', 'workspace', 'ok');
  });
  $('#run-header-new')?.addEventListener('click', () => promptNewFile());
  $('#term-copy-btn')?.addEventListener('click', () => {
    const txt = $('#term-log')?.textContent || '';
    if (!txt) { setStatus('Console is empty.'); return; }
    void astraCopyText(txt, 'Copied console output.').then(ok => { if (ok) emitAstraEvent('term-copy', 'Copied console output.', 'workspace', 'info'); });
  });
  $('#term-clear-btn')?.addEventListener('click', () => { logTerm('', true); setStatus('Console cleared.'); });

  $('#exp-new-file').onclick = () => promptNewFile();
  $('#exp-new-folder').onclick = () => promptNewFolder();
  $('#exp-refresh').onclick = () => {
    if (state.treeUri && globalThis.NovaAndroid?.reopenFolder) {
      const reqId = nextReq('ref'); safPending.set(reqId, 'folder');
      globalThis.NovaAndroid.reopenFolder(reqId, state.treeUri);
    } else renderTree();
    setStatus('Explorer refreshed.');
  };
  $('#exp-collapse').onclick = () => { state.folders.forEach(fp => state.collapsed.add(fp)); renderTree(); };
  $('#exp-more').onclick = openPalette;
  $('#tree-root-btn').onclick = () => {
    const btn = $('#tree-root-btn');
    const expanded = btn.getAttribute('aria-expanded') !== 'false';
    btn.setAttribute('aria-expanded', String(!expanded));
    btn.querySelector('.chev').textContent = expanded ? '▸' : '▾';
    renderTree();
  };

  // Search view
  $('#ws-search-btn').onclick = runWorkspaceSearch;
  $('#ws-search-input').onkeydown = (e) => { if (e.key === 'Enter') runWorkspaceSearch(); };
  $('#ws-replace-all-btn').onclick = async () => {
    const q = $('#ws-search-input').value;
    const rep = $('#ws-replace-input').value;
    if (!q) return;
    const ok = await astraConfirm(`Replace all occurrences of "${q}" across ${state.files.length} workspace file(s)?`, 'Replace All', 'Replace');
    if (!ok) return;
    let changed = 0;
    for (const f of state.files) {
      if (f.text.includes(q)) { f.past.push(f.text); f.text = f.text.split(q).join(rep); changed++; }
    }
    renderAll(); persistWorkspace(); runWorkspaceSearch();
    setStatus(`Replaced in ${changed} file(s).`);
  };

  // SCM / Git
  $('#git-refresh').onclick = refreshGit;
  $('#git-stage-btn').onclick = async () => {
    if (!isExtEnabled('astra.local-git')) { setStatus('Local Git extension is disabled.'); return; }
    const f = activeFile(); if (!f) return;
    try { const api = await gitEngine(); state.gitState = await api.stage(f.name, f.text); refreshGit(); setStatus(`Staged ${f.name} locally.`); }
    catch (e) { setStatus(e.message); }
  };
  $('#git-commit-btn').onclick = async () => {
    if (!isExtEnabled('astra.local-git')) { setStatus('Local Git extension is disabled.'); return; }
    const msg = $('#git-commit-msg').value.trim();
    if (!msg) { setStatus('Enter a commit message.'); return; }
    try { const api = await gitEngine(); state.gitState = await api.commit(msg); $('#git-commit-msg').value = ''; refreshGit(); setStatus('Committed locally.'); }
    catch (e) { setStatus(e.message); }
  };
  $('#git-diff-btn').onclick = () => { state.splitMode = 'diff'; state.splitOpen = true; applyLayout(); renderSplitPane(); };

  // Run & Debug view
  $('#run-active-btn').onclick = runActiveFile;
  $('#tab-run-btn').onclick = runActiveFile;
  $('#tab-new-btn').onclick = () => promptNewFile();
  $('#panel-run-btn').onclick = runActiveFile;
  $('#stop-active-btn').onclick = () => { if (cancelActiveRun()) setStatus('Stopped.'); };
  $('#panel-stop-btn').onclick = () => { if (cancelActiveRun()) setStatus('Stopped.'); };
  $('#preview-active-btn').onclick = () => openPreview();
  $('#open-toolkit-btn').onclick = openToolkit;
  $('#open-lab-btn').onclick = () => openLab();
  $('#open-studio-btn')?.addEventListener('click', () => studio?.openStudio('lab'));
  $('#py-stdin')?.addEventListener('input', (e) => { state.settings.pyStdin = e.target.value; persistSettings(); });
  $('#sql-keep-db')?.addEventListener('change', (e) => { state.settings.sqlKeepDb = e.target.checked; persistSettings(); });
  $('#sql-reset-btn')?.addEventListener('click', async () => {
    const ok = await astraConfirm('Reset the local SQLite database? All in-memory tables and rows will be cleared.', 'Reset SQLite Database', 'Reset');
    if (!ok) return;
    await resetSqlDatabase();
    $('#sql-results').replaceChildren();
    setStatus('SQLite database reset.');
    logOutput('[SQLite 3] Database reset to empty state.');
  });

  // Extensions, Account, Settings
  const extCat = $('#ext-category');
  if (extCat) {
    extCat.replaceChildren(...EXTENSION_CATEGORIES_RC4.map(c => {
      const o = el('option', '', c === 'All' ? 'All Groups' : c);
      o.value = c;
      return o;
    }));
    extCat.onchange = renderExtensions;
  }
  $('#ext-filter')?.addEventListener('change', renderExtensions);
  $('#ext-search').oninput = renderExtensions;
  $('#ext-icons-btn').onclick = openIcons;
  let roadmapAllCache = null;
  let roadmapDevCache = null;
  let roadmapTab = 'dev';
  $('#ext-roadmap-btn')?.addEventListener('click', async () => {
    const dlg = $('#dlg-roadmap');
    const list = $('#roadmap-list');
    const search = $('#roadmap-search');
    const tDev = $('#rm-tab-dev');
    const tAll = $('#rm-tab-all');
    if (!dlg || !list) return;
    if (!roadmapDevCache) {
      try { const r = await fetch('developer-roadmap.json'); roadmapDevCache = r.ok ? await r.json() : []; } catch { roadmapDevCache = []; }
    }
    if (!roadmapAllCache) {
      try { const r = await fetch('catalog-roadmap.json'); roadmapAllCache = r.ok ? await r.json() : []; } catch { roadmapAllCache = []; }
    }
    const draw = () => {
      tDev?.classList.toggle('is-active', roadmapTab === 'dev');
      tAll?.classList.toggle('is-active', roadmapTab === 'all');
      const src = roadmapTab === 'dev' ? (roadmapDevCache || []) : (roadmapAllCache || []);
      const q = (search?.value || '').trim().toLowerCase();
      const hits = src.filter(it => !q || (`${it.num} ${it.name} ${it.category} ${it.desc}`).toLowerCase().includes(q)).slice(0, 80);
      list.replaceChildren();
      if (!hits.length) { list.append(el('p', 'muted-small', 'No matching planned specs.')); return; }
      for (const it of hits) {
        const card = el('div', 'roadmap-item');
        const main = el('div', 'roadmap-item-main');
        if (it.icon) {
          const im = document.createElement('img');
          im.src = it.icon; im.alt = ''; im.className = 'roadmap-row-icon'; im.loading = 'lazy';
          main.append(im);
        }
        const meta = el('div', 'ext-row-meta');
        const head = el('div', 'roadmap-item-head');
        head.append(el('strong', '', `#${it.num} ${it.name}`), el('span', 'roadmap-badge', 'PLANNED'));
        meta.append(head, el('small', 'muted-small', `${it.category} · ${it.id}`), el('span', '', it.desc));
        main.append(meta);
        card.append(main);
        list.append(card);
      }
    };
    if (tDev) tDev.onclick = () => { roadmapTab = 'dev'; draw(); };
    if (tAll) tAll.onclick = () => { roadmapTab = 'all'; draw(); };
    if (search) { search.value = ''; search.oninput = draw; }
    draw();
    dlg.showModal();
  });
  $('#ext-validate-btn').onclick = async () => {
    const raw = await astraPrompt('Paste extension manifest JSON (validated only, never executed):', '', { title: 'Validate Extension Manifest', okLabel: 'Validate', multiline: true });
    if (!raw) return;
    try {
      const m = JSON.parse(raw);
      const res = validateExtensionManifest(m);
      if (!res.ok) { setStatus(`Invalid manifest: ${res.error}`); return; }
      if (!state.customExtensions.some(x => x.id === m.id) && !EXTENSIONS_ALL.some(x => x.id === m.id)) {
        state.customExtensions.push({ id: m.id, name: m.name, version: m.version, publisher: m.publisher || 'Local', enabled: false, desc: m.description || 'Validated manifest (offline stub — untrusted code is never executed).' });
        try { localStorage.setItem(LS_EXT, JSON.stringify(state.customExtensions)); } catch {}
        renderExtensions();
        setStatus(`Manifest validated & cataloged: ${m.id}`);
      }
    } catch (e) { setStatus(`Invalid JSON: ${e.message}`); }
  };
  $('#acct-name').value = state.profile.name;
  $('#acct-email').value = state.profile.email;
  $('#acct-save').onclick = () => {
    state.profile = { name: $('#acct-name').value.trim() || 'Developer', email: $('#acct-email').value.trim() || 'dev@local.invalid' };
    try { localStorage.setItem(LS_PROFILE, JSON.stringify(state.profile)); } catch {}
    setStatus('Local developer profile saved.');
  };
  $('#acct-open-ai-settings')?.addEventListener('click', openAiSettings);
  $('#set-density')?.addEventListener('change', e => { state.settings.density = e.target.value; persistSettings(); applySettings(); });
  $('#set-zoom')?.addEventListener('change', e => { state.settings.zoom = Number(e.target.value) || 1; persistSettings(); applySettings(); });
  $('#set-focus-btn')?.addEventListener('click', () => execCmd('toggle-focus'));
  $('#set-autosave').onchange = e => { state.settings.autoSave = e.target.checked; persistSettings(); };
  $('#set-wrap').onchange = e => { state.settings.wrap = e.target.checked; persistSettings(); applySettings(); };
  $('#set-linenums').onchange = e => { state.settings.lineNums = e.target.checked; persistSettings(); applySettings(); };
  $('#set-minimap').onchange = e => { state.settings.minimap = e.target.checked; persistSettings(); applySettings(); };
  $('#set-brackets').onchange = e => { state.settings.brackets = e.target.checked; persistSettings(); };
  $('#set-contrast').onchange = e => { state.settings.contrast = e.target.checked; persistSettings(); applySettings(); };
  $('#set-fontsize').onchange = e => { state.settings.fontSize = Number(e.target.value); persistSettings(); applySettings(); };
  $('#set-tabsize').onchange = e => { state.settings.tabSize = Number(e.target.value); persistSettings(); applySettings(); };
  $('#ai-set-provider')?.addEventListener('change', (e) => {
    const preset = aiPresetFor(e.target.value);
    if ($('#ai-set-endpoint')) $('#ai-set-endpoint').value = preset.endpoint;
    if ($('#ai-set-model')) $('#ai-set-model').value = preset.defaultModel;
    const msg = $('#ai-set-msg');
    if (msg) msg.textContent = `${preset.label}: ${preset.docs} Auth header: ${preset.authHeader}.`;
  });
  $('#ai-set-save')?.addEventListener('click', saveAiProvider);
  $('#ai-set-test')?.addEventListener('click', testAiProvider);
  $('#ai-set-clear')?.addEventListener('click', clearAiProvider);
  $('#set-docs-btn').onclick = () => openInfoModal('docs');

  // Editor events
  const ta = $('#code-input');
  ta.addEventListener('input', (e) => {
    const f = activeFile(); if (!f) return;
    mutateFileText(f, ta.value);
    if (e.isComposing) { hideSuggest(); return; }
    showSuggest(false);
  });
  ta.addEventListener('compositionstart', hideSuggest);
  ta.addEventListener('compositionend', () => { const f = activeFile(); if (f) { mutateFileText(f, ta.value); showSuggest(false); } });
  ta.addEventListener('scroll', syncScroll);
  ta.addEventListener('click', updateCursorStatus);
  ta.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) updateCursorStatus();
  });
  ta.addEventListener('keydown', (e) => {
    const f = activeFile(); if (!f) return;
    if (e.isComposing || e.keyCode === 229) return;
    if (!$('#suggest-popup').hidden) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        state.suggestIdx = (state.suggestIdx + (e.key === 'ArrowDown' ? 1 : -1) + state.suggestItems.length) % state.suggestItems.length;
        $$('#suggest-popup .suggest-item').forEach((n, i) => n.classList.toggle('is-active', i === state.suggestIdx));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault(); acceptSuggest(state.suggestItems[state.suggestIdx]); return;
      }
      if (e.key === 'Escape') { e.preventDefault(); hideSuggest(); return; }
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = ta.selectionStart, ed = ta.selectionEnd;
      const unit = ' '.repeat(state.settings.tabSize);
      mutateFileText(f, f.text.slice(0, s) + unit + f.text.slice(ed), s + unit.length, s + unit.length);
      return;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const r = handleAutoIndent(f.text, ta.selectionStart, ta.selectionEnd, ' '.repeat(state.settings.tabSize));
      mutateFileText(f, r.text, r.start, r.end);
      return;
    }
    if (state.settings.brackets && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
      const pair = handleBracketPair(f.text, ta.selectionStart, ta.selectionEnd, e.key);
      if (pair.handled) { e.preventDefault(); mutateFileText(f, pair.text, pair.start, pair.end); return; }
    }
  });

  // Breadcrumb, Split, Find
  $('#crumb-save').onclick = saveActive;
  $('#crumb-format')?.addEventListener('click', runFormatDocument);
  $('#crumb-preview').onclick = () => openPreview();
  $('#crumb-find').onclick = () => { $('#findbar').hidden = !$('#findbar').hidden; if (!$('#findbar').hidden) $('#find-input').focus(); };
  $('#crumb-suggest').onclick = () => showSuggest(true);
  $('#split-mode')?.addEventListener('change', (e) => { state.splitMode = e.target.value; renderSplitPane(); });
  $('#split-close').onclick = () => { state.splitOpen = false; applyLayout(); };
  $('#find-input').oninput = () => updateFindMatches(0);
  $('#find-case').onchange = () => updateFindMatches(0);
  $('#find-regex').onchange = () => updateFindMatches(0);
  $('#find-next').onclick = () => updateFindMatches(1);
  $('#find-prev').onclick = () => updateFindMatches(-1);
  $('#find-close').onclick = () => { $('#findbar').hidden = true; };
  $('#find-replace-one').onclick = () => {
    const f = activeFile(); if (!f || !state.findMatches.length) return;
    const [s, e] = state.findMatches[state.findIdx >= 0 ? state.findIdx : 0];
    mutateFileText(f, f.text.slice(0, s) + $('#replace-input').value + f.text.slice(e));
    updateFindMatches(0);
  };
  $('#find-replace-all').onclick = () => {
    const f = activeFile(); const q = $('#find-input').value; if (!f || !q) return;
    const rep = $('#replace-input').value;
    mutateFileText(f, f.text.split(q).join(rep));
    updateFindMatches(0);
  };

  // Dynamic customizable Mobile Quick Keys + Astra Studio (12 exclusive tools)
  const refreshKeybar = () => {
    renderMobileKeybar($('#mobile-keybar'), loadQuickKeys(), {
      onInsert: (val) => {
        const f = activeFile(); if (!f) return;
        const s = ta.selectionStart || 0, ed = ta.selectionEnd || 0;
        mutateFileText(f, f.text.slice(0, s) + val + f.text.slice(ed), s + Math.min(1, val.length), s + Math.min(1, val.length));
        ta.focus();
      },
      onCmd: execCmd,
    });
  };
  studio = createStudioController({
    getState: () => state,
    activeFile,
    createFiles: (list) => {
      let lastId = null;
      for (const item of list) {
        const clean = sanitizeRelPath(item.path);
        if (!clean) continue;
        const existing = state.files.find(x => x.path === clean);
        if (existing) { lastId = existing.id; continue; }
        const d = dirName(clean);
        if (d && !state.folders.includes(d)) state.folders.push(d);
        const nf = { id: uid(), path: clean, name: baseName(clean), text: item.text, baseline: item.text, safUri: null, writable: false, past: [], future: [] };
        state.files.push(nf);
        lastId = nf.id;
      }
      if (lastId) openTab(lastId);
      renderAll();
      persistWorkspace();
    },
    openTab,
    mutateFileText,
    execCmd,
    logOutput,
    switchPanel,
    setStatus,
    downloadOrSaveText,
    openAiSettings,
    prefillAi: (draft) => {
      state.aiOpen = true;
      state.aiMode = 'ask';
      applyLayout();
      $$('.ai-mode-pill').forEach(x => x.classList.toggle('is-active', x.dataset.aiMode === 'ask'));
      renderAiStatus();
      if ($('#ai-input')) { $('#ai-input').value = draft; $('#ai-input').focus(); }
    },
    jumpToLine,
    getLabCheckpoints: () => state.lab.checkpoints,
    saveCheckpoint: (label) => {
      const af = activeFile();
      const cp = {
        id: uid(),
        fileId: af?.id || '',
        path: af?.path || '',
        text: af?.text || '',
        label,
        ts: Date.now(),
        files: state.files.slice(0, 60).map(f => ({ path: f.path, text: f.text })),
      };
      state.lab.checkpoints.unshift(cp);
      state.lab.checkpoints = state.lab.checkpoints.slice(0, 20);
      try { localStorage.setItem(LS_LAB, JSON.stringify(state.lab)); } catch {}
      setStatus(`Saved snapshot: ${label}`);
    },
    restoreCheckpoint: (cp) => {
      if (Array.isArray(cp.files) && cp.files.length) {
        for (const sf of cp.files) {
          const target = state.files.find(f => f.path === sf.path);
          if (target) { target.past.push(target.text); target.text = sf.text; }
        }
        renderAll();
        persistWorkspace();
        setStatus(`Restored snapshot: ${cp.label}`);
        return;
      }
      const target = state.files.find(f => f.id === cp.fileId || f.path === cp.path);
      if (target) { mutateFileText(target, cp.text || ''); setStatus(`Restored ${target.path}`); }
    },
    refreshKeybar,
  });
  refreshKeybar();

  // Bottom panel & consoles
  $$('.ptab').forEach(b => b.onclick = () => switchPanel(b.dataset.panel));
  $('#panel-close-btn').onclick = () => { state.panelOpen = false; applyLayout(); };
  $('#panel-clear-btn').onclick = () => {
    if (state.activePanel === 'output') { logOutput('', true); $('#sql-results').replaceChildren(); }
    else if (state.activePanel === 'terminal') logTerm('', true);
    else if (state.activePanel === 'debug') logDebug('', true);
  };
  $('#output-filter')?.addEventListener('input', renderOutputView);
  $('#out-wrap-btn')?.addEventListener('click', (e) => {
    state.outputWrap = !state.outputWrap;
    e.currentTarget.classList.toggle('is-active', state.outputWrap);
    renderOutputView();
  });
  $('#out-autoscroll-btn')?.addEventListener('click', (e) => {
    state.outputAutoScroll = !state.outputAutoScroll;
    e.currentTarget.classList.toggle('is-active', state.outputAutoScroll);
  });
  $('#out-copy-btn')?.addEventListener('click', () => {
    const txt = $('#output-log')?.textContent || state.outputRaw;
    if (!txt) { setStatus('Output is empty.'); return; }
    void astraCopyText(txt, 'Copied output to clipboard.');
  });
  $('#out-export-btn')?.addEventListener('click', exportOutputLog);
  $('#out-hist-btn')?.addEventListener('click', () => {
    const box = $('#output-history');
    if (box) box.hidden = !box.hidden;
  });
  $('#out-ask-ai-btn')?.addEventListener('click', () => {
    state.aiOpen = true;
    state.aiMode = 'ask';
    applyLayout();
    $$('.ai-mode-pill').forEach(x => x.classList.toggle('is-active', x.dataset.aiMode === 'ask'));
    if ($('#ai-ctx-out')) $('#ai-ctx-out').checked = true;
    renderAiStatus();
    if ($('#ai-input')) {
      $('#ai-input').value = 'Explain this output/error and suggest a fix (does not auto-send).';
      $('#ai-input').focus();
    }
  });
  $('#term-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#term-input').value; $('#term-input').value = '';
    void execTerminal(v);
  });
  $('#debug-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const expr = $('#debug-input').value.trim(); $('#debug-input').value = '';
    if (!expr) return;
    logDebug(`> ${expr}`);
    const f = activeFile();
    if (f && extOf(f.name) === 'js') {
      const r = await runJsSandboxed(`return (${expr});`);
      logDebug(r.stdout || r.stderr || '(no output)');
    } else {
      const r = await runPythonOffline(`print(repr(${expr}))`, state.files);
      logDebug((r.stdout || r.stderr || '').trim() || '(no output)');
    }
  });

  // AI Chat (Android Keystore BYO key + consent modal + Ask/Agent diff review)
  $$('.ai-mode-pill').forEach(b => b.onclick = () => {
    state.aiMode = b.dataset.aiMode;
    $$('.ai-mode-pill').forEach(x => x.classList.toggle('is-active', x === b));
    renderAiStatus();
  });
  $('#ai-attach-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('#ai-ctx-popover');
    if (!pop) return;
    const nextOpen = pop.hidden;
    pop.hidden = !nextOpen;
    $('#ai-attach-btn').setAttribute('aria-expanded', String(nextOpen));
  });
  state.stagedAiFiles = [];
  const renderAiChips = () => {
    const host = $('#ai-attach-chips');
    if (!host) return;
    host.hidden = !state.stagedAiFiles.length;
    host.replaceChildren(...state.stagedAiFiles.map((item, idx) => {
      const chip = el('span', 'ai-chip' + (item.unsupported ? ' is-warn' : ''));
      if (item.thumbUrl) {
        const th = document.createElement('img');
        th.src = item.thumbUrl; th.alt = ''; th.className = 'ai-chip-thumb';
        chip.append(th);
      } else {
        const glyph = document.createElement('img');
        glyph.src = item.kind === 'zip-list' ? 'icons/action/archive.svg' : item.unsupported ? 'icons/action/file.svg' : 'icons/action/file-text.svg';
        glyph.alt = ''; glyph.className = 'ai-chip-thumb ai-chip-type-icon';
        chip.append(glyph);
      }
      const kb = Math.max(1, Math.round(item.size / 1024));
      chip.append(el('span', '', `${item.name} (${kb} KB)${item.unsupported ? ' · binary' : ''}`));
      const x = el('button', '', '×');
      x.type = 'button';
      x.setAttribute('aria-label', `Remove ${item.name}`);
      x.onclick = () => { state.stagedAiFiles.splice(idx, 1); renderAiChips(); };
      chip.append(x);
      return chip;
    }));
  };
  $$('[data-ai-pick]').forEach(btn => btn.addEventListener('click', () => {
    const pop = $('#ai-ctx-popover');
    if (pop && !pop.hidden) { pop.hidden = true; $('#ai-attach-btn')?.setAttribute('aria-expanded', 'false'); }
    const picker = $('#ai-file-picker');
    if (!picker) return;
    picker.accept = btn.dataset.aiPick || '*/*';
    picker.value = '';
    picker.click();
  }));
  $('#ai-file-picker')?.addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    let added = 0;
    for (const f of files) {
      if (state.stagedAiFiles.length >= 4) { setStatus('Maximum 4 staged attachments.'); break; }
      if (f.size > 2 * 1024 * 1024) { setStatus(`${f.name} exceeds 2 MB limit.`); continue; }
      const lower = f.name.toLowerCase();
      const entry = { name: f.name.slice(0, 80), type: f.type || 'application/octet-stream', size: f.size, kind: 'file' };
      try {
        if (/^image\/(png|jpeg|webp)$/.test(f.type) || /\.(png|jpe?g|webp)$/.test(lower)) {
          const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '')); fr.onerror = rej; fr.readAsDataURL(f); });
          entry.kind = 'image';
          entry.type = /^image\/(png|jpeg|webp)$/.test(f.type) ? f.type : (lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
          entry.thumbUrl = dataUrl;
          entry.base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
        } else if (lower.endsWith('.zip') || f.type === 'application/zip') {
          const entries = await parseZipBytes(new Uint8Array(await f.arrayBuffer()));
          entry.kind = 'zip-list';
          entry.textContent = `Safe ZIP listing (${entries.length} text entries):\n` + entries.slice(0, 40).map(x => `- ${x.path}`).join('\n');
        } else if (/\.(txt|md|py|js|mjs|ts|tsx|java|kt|c|cpp|h|rs|go|rb|php|sql|json|csv|tsv|xml|yaml|yml|toml|html|css|sh)$/.test(lower) || f.type.startsWith('text/')) {
          const txt = await f.text();
          entry.kind = 'text';
          entry.textContent = txt.slice(0, 64 * 1024);
        } else {
          entry.kind = 'binary';
          entry.unsupported = true;
          entry.note = 'Binary format — local parser not bundled';
        }
        state.stagedAiFiles.push(entry);
        added++;
      } catch (err) {
        setStatus(`Could not read ${f.name}: ${err?.message || 'error'}`);
      }
    }
    renderAiChips();
    if (added) setStatus(`Staged ${added} file(s) locally (never uploaded until approved).`);
  });
  ['ai-ctx-file', 'ai-ctx-diag', 'ai-ctx-out', 'ai-ctx-tree'].forEach(id => {
    $('#' + id)?.addEventListener('change', () => renderAiStatus());
  });
  $('#ai-close').onclick = () => { state.aiOpen = false; applyLayout(); };
  $('#ai-new').onclick = () => {
    if (state.aiInFlight) { setStatus('Wait for the current AI response.'); return; }
    state.aiMessages = []; $('#ai-messages').replaceChildren();
    state.stagedAiFiles = []; renderAiChips();
  };
  $('#ai-refresh').onclick = () => { $('#ai-input').value = ''; };
  $('#ai-settings-btn').onclick = openAiSettings;
  $('#ai-footer-setup')?.addEventListener('click', openAiSettings);
  $('#ai-input')?.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      $('#ai-form')?.requestSubmit();
    }
  });
  $('#ai-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#ai-input').value.trim(); if (!text) return;
    if (state.aiInFlight) { setStatus('Wait for the current AI response.'); return; }
    const box = $('#ai-messages');
    if (!state.aiConfig.hasKey || !globalThis.NovaAndroid?.sendAiRequest) {
      const msg = 'Not connected: Configure your API key in Settings → AI Providers. Your message and attachments are retained locally.';
      setStatus('Connect an AI provider first. Your message and attachments are retained.');
      if (box) { box.append(el('div', 'ai-msg', msg)); box.scrollTop = box.scrollHeight; }
      return;
    }
    const unsupported = (state.stagedAiFiles || []).filter(x => x.unsupported);
    if (unsupported.length) {
      const msg = 'Remove unsupported attachments or select a supported file. Nothing was sent.';
      setStatus(msg);
      if (box) { box.append(el('div', 'ai-msg', msg)); box.scrollTop = box.scrollHeight; }
      return;
    }
    handleAiSubmit(text);
    // The consent dialog may be canceled; preserve the draft until transmission is approved.
    if (!state.aiPendingConsent && state.aiInFlight) $('#ai-input').value = '';
  });
  $('#ai-consent-cancel')?.addEventListener('click', () => {
    state.aiPendingConsent = null;
    $('#dlg-ai-consent')?.close();
    setStatus('AI transmission canceled.');
  });
  $('#ai-consent-send')?.addEventListener('click', () => {
    const pending = state.aiPendingConsent;
    state.aiPendingConsent = null;
    if (pending && $('#ai-consent-session')?.checked) state.aiTrustedHosts.add(pending.host);
    $('#dlg-ai-consent')?.close();
    if (pending) {
      sendConsentedAiRequest(pending);
      if (state.aiInFlight) $('#ai-input').value = '';
    }
  });

  // Status bar links
  $('#st-branch').onclick = () => switchView('scm');
  $('#st-errors')?.addEventListener('click', () => switchPanel('problems'));
  $('#st-indent')?.addEventListener('click', () => {
    state.settings.tabSize = state.settings.tabSize === 4 ? 2 : 4;
    persistSettings();
    applySettings();
    setStatus(`Indentation: Spaces: ${state.settings.tabSize}`);
  });
  $('#st-pos').onclick = () => execCmd('goto-line');
  $('#st-wrap').onclick = () => execCmd('toggle-wrap');

  // Fallback file picker (browser)
  $('#fallback-file-picker').onchange = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (f.size > MAX_BYTES) { setStatus('File exceeds 256 KiB limit.'); return; }
    try {
      const txt = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
      if (txt.includes('\0')) throw Error('Binary file');
      createVirtualFile(f.name, txt, { baseline: txt });
      setStatus(`Opened ${f.name}`);
    } catch { setStatus('Only valid UTF-8 text files are supported.'); }
  };
  $('#fallback-zip-picker')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (f) await handleZipFileSelection(f);
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveActive(); }
    else if (mod && e.key.toLowerCase() === 'k' && !e.shiftKey) { e.preventDefault(); openPalette(); }
    else if (mod && e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); runDeleteLine(); }
    else if (mod && e.key === '/') { e.preventDefault(); runToggleComment(); }
    else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); runFormatDocument(); }
    else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); runDuplicateLine(); }
    else if (e.altKey && !e.shiftKey && e.key === 'ArrowUp') { e.preventDefault(); runMoveLine(-1); }
    else if (e.altKey && !e.shiftKey && e.key === 'ArrowDown') { e.preventDefault(); runMoveLine(1); }
    else if (e.key === 'F12') { e.preventDefault(); runGotoDefinition(); }
    else if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); execCmd('find'); }
    else if (mod && e.key.toLowerCase() === 'h') { e.preventDefault(); execCmd('replace'); }
    else if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); execCmd('goto-line'); }
    else if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); execCmd('toggle-sidebar'); }
    else if (mod && e.key.toLowerCase() === 'j') { e.preventDefault(); execCmd('toggle-panel'); }
    else if (mod && e.key === '\\') { e.preventDefault(); execCmd('toggle-split'); }
    else if (mod && e.key === 'Enter') { e.preventDefault(); runActiveFile(); }
    else if (mod && e.code === 'Space') { e.preventDefault(); showSuggest(true); }
    else if (e.key === 'Escape') { closeMenus(); closePopovers(); const p = $('#ai-ctx-popover'); if (p && !p.hidden) { p.hidden = true; $('#ai-attach-btn')?.setAttribute('aria-expanded', 'false'); } }
    else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); promptNewFile(); }
    else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); adjustEditorFontSize(1); }
    else if (mod && e.key === '-') { e.preventDefault(); adjustEditorFontSize(-1); }
    else if (mod && e.key === '0') { e.preventDefault(); adjustEditorFontSize(0); }
    else if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openFile(); }
  });

  // Draggable panel resizers (pointer-captured, rAF-throttled, persist once on release)
  const effectiveZoom = () => Math.max(0.7, Number(state.settings.zoom) || 1);
  wireResizer('#resizer-left', (ev) => {
    const z = effectiveZoom();
    const wbRect = document.querySelector('.workbench')?.getBoundingClientRect();
    const railRect = document.querySelector('.activity-bar')?.getBoundingClientRect();
    const railW = Math.round((railRect?.width ?? 32) / z);
    const originX = (railRect?.right ?? wbRect?.left ?? 32);
    const totalW = (wbRect?.width ?? window.innerWidth) / z;
    const raw = Math.max(130, Math.min(380, Math.round((ev.clientX - originX) / z)));
    const clamped = clampPanels({ width: totalW, rail: railW, leftOpen: true, rightOpen: state.aiOpen && !isPortrait(), left: raw, right: state.layoutSizes.aiW || 192 });
    const w = clamped.left || raw;
    state.layoutSizes.sidebarW = w;
    document.documentElement.style.setProperty('--sidebar-w', `${w}px`);
  }, () => { persistLayout(); applyLayout(); });
  wireResizer('#resizer-right', (ev) => {
    const z = effectiveZoom();
    const wbRect = document.querySelector('.workbench')?.getBoundingClientRect();
    const railRect = document.querySelector('.activity-bar')?.getBoundingClientRect();
    const railW = Math.round((railRect?.width ?? 32) / z);
    const rightEdge = wbRect?.right ?? window.innerWidth;
    const totalW = (wbRect?.width ?? window.innerWidth) / z;
    const raw = Math.max(140, Math.min(380, Math.round((rightEdge - ev.clientX) / z)));
    const clamped = clampPanels({ width: totalW, rail: railW, leftOpen: state.sidebarOpen && !isPortrait(), rightOpen: true, left: state.layoutSizes.sidebarW || 172, right: raw });
    const w = clamped.right || raw;
    state.layoutSizes.aiW = w;
    document.documentElement.style.setProperty('--ai-w', `${w}px`);
  }, () => { persistLayout(); applyLayout(); });
  wireResizer('#resizer-bottom', (ev) => {
    const z = effectiveZoom();
    const centerRect = document.querySelector('#center-pane')?.getBoundingClientRect();
    const bottomEdge = centerRect?.bottom ?? (window.innerHeight - 18);
    const centerH = (centerRect?.height ?? (window.innerHeight - 48)) / z;
    const raw = (bottomEdge - ev.clientY) / z;
    const h = clampBottomHeight(centerH, raw);
    state.layoutSizes.bottomH = h;
    document.documentElement.style.setProperty('--bottom-h', `${h}px`);
  }, () => { persistLayout(); applyLayout(); });

  // Android Back handler
  window.astraHandleBack = () => {
    if (state.openPopover) {
      closePopovers();
      return true;
    }
    const openDlgs = $$('dialog[open]');
    if (openDlgs.length) {
      const top = openDlgs[openDlgs.length - 1];
      if (top.id === 'dlg-preview') releasePreview();
      top.close();
      return true;
    }
    if (isPortrait() && (state.sidebarOpen || state.aiOpen)) {
      state.sidebarOpen = false; state.aiOpen = false; applyLayout();
      return true;
    }
    return false;
  };

  // Re-clamp sidebars & prevent overlapping drawers when viewport changes
  window.addEventListener('resize', () => {
    if (isPortrait() && state.sidebarOpen && state.aiOpen) {
      state.sidebarOpen = false;
      state.aiOpen = false;
    }
    applyLayout();
  });

  // Auto-restore last persisted Android SAF folder without showing the picker again
  const autoRestorePersistedWorkspace = () => {
    if (!globalThis.NovaAndroid?.getPersistedWorkspace || !globalThis.NovaAndroid?.reopenFolder) return;
    try {
      const info = JSON.parse(globalThis.NovaAndroid.getPersistedWorkspace());
      if (Array.isArray(info?.recentTrees)) {
        for (const rt of info.recentTrees) {
          if (rt?.treeUri && !state.recents.some(r => r.treeUri === rt.treeUri)) {
            state.recents.push({ name: rt.name || 'Workspace', mode: 'saf', treeUri: rt.treeUri, ts: rt.ts || Date.now() });
          }
        }
        renderRecents();
      }
      if (info?.hasGrant && info?.canRead && info?.treeUri) {
        const reqId = nextReq('autorestore');
        safPending.set(reqId, 'auto-restore');
        globalThis.NovaAndroid.reopenFolder(reqId, info.treeUri);
        setStatus(`Restoring ${info.rootName || 'workspace'}...`);
      } else if (state.treeUri && info?.hasGrant === false) {
        setStatus('Saved folder permission expired — tap Open Folder to re-grant.');
      }
    } catch {}
  };

  // If a workspace already has open files, reopen the active editor tab directly instead of Welcome
  if (state.files.length > 0 && !state.welcomeDismissed && state.activeTab === WELCOME_ID) {
    const firstFileTab = state.openTabs.find(t => t !== WELCOME_ID && state.files.some(f => f.id === t));
    state.activeTab = firstFileTab || state.files[0].id;
    if (!state.openTabs.includes(state.activeTab)) state.openTabs.push(state.activeTab);
  } else if (state.welcomeDismissed && state.openTabs.includes(WELCOME_ID) && state.activeTab === WELCOME_ID) {
    state.openTabs = state.openTabs.filter(t => t !== WELCOME_ID);
    state.activeTab = state.openTabs[0] || null;
  }

  const branchSpan = $('#st-branch span');
  if (branchSpan) branchSpan.textContent = state.gitState.log?.length ? 'main' : 'local';

  // Boot log
  logOutput(`Opened ${state.rootName} · ${state.files.length} file(s).`, true);
  logTerm('Astra Codex Workspace Console (virtual) · ls, tree, head, tail, diff, stat, du, find, grep, sort, uniq, runtimes, git. Type "help".', true);
  applySettings();
  loadAiConfig();
  renderNotifSettings();
  renderAboutMe();
  renderAll();
  renderExtensions();
  renderProblems();
  autoRestorePersistedWorkspace();
  setTimeout(()=>{try{globalThis.NovaAndroid?.requestFirstLaunchNotificationPermission?.();}catch{}},500);
  emitAstraEvent('app-open', 'Welcome back to Astra Codex', 'workspace', 'info', 'session-welcome-v1');
}

const LANG_REC_MAP = {
  py: 'astra.01.py-lang', js: 'astra.02.js-lang', mjs: 'astra.02.js-lang', ts: 'astra.03.ts-lang', tsx: 'astra.03.ts-lang',
  html: 'astra.04.html-lang', htm: 'astra.04.html-lang', css: 'astra.05.css-lang', sql: 'astra.06.sql-lang',
  json: 'astra.07.json-lang', md: 'astra.08.md-lang', java: 'astra.09.java-lang', c: 'astra.10.cpp-lang', cpp: 'astra.10.cpp-lang',
  kt: 'astra.101.kotlin', rs: 'astra.102.rust', go: 'astra.103.go', swift: 'astra.104.swift', dart: 'astra.105.dart', r: 'astra.106.r',
  kts: 'astra.101.kotlin', php: 'astra.107.php', rb: 'astra.108.ruby', yaml: 'astra.109.yaml', yml: 'astra.109.yaml', xml: 'astra.110.xml',
  jsx: 'astra.02.js-lang', cjs: 'astra.02.js-lang', cc: 'astra.10.cpp-lang', cxx: 'astra.10.cpp-lang', h: 'astra.10.cpp-lang', hpp: 'astra.10.cpp-lang', markdown: 'astra.08.md-lang',
};
const dismissedRecs = new Set();
try { (JSON.parse(localStorage.getItem('astra-dismissed-recs-v1') || '[]')).forEach(k => dismissedRecs.add(k)); } catch {}
function renderLangRecBanner(f) {
  const banner = $('#lang-rec-banner');
  if (!banner || !f) return;
  const lang = extOf(f.name);
  const extId = LANG_REC_MAP[lang];
  if (!extId || dismissedRecs.has(lang)) { banner.hidden = true; return; }
  const st = getExt100State(extId);
  if (st.installed) { banner.hidden = true; return; }
  const ext = EXTENSIONS_ALL.find(x => x.id === extId);
  if (!ext) { banner.hidden = true; return; }
  banner.replaceChildren();
  const icon = document.createElement('img');
  icon.src = extensionIconPath(ext); icon.alt = '';
  const msg = el('span', 'lang-rec-text', `Recommended for ${detectLanguage(f.name)}: ${ext.name}`);
  const inst = el('button', 'btn-blue', 'Install'); inst.type = 'button';
  inst.onclick = () => {
    setExt100State(ext.id, { installed: true, enabled: true });
    renderExtensions(); renderLangRecBanner(f);
    emitAstraEvent('ext-install', `Installed ${ext.name}`, 'extensions', 'ok');
  };
  const det = el('button', 'pill-action', 'Details'); det.type = 'button';
  det.onclick = () => openExtDetailTab(ext);
  const dis = el('button', 'mini-btn', '×'); dis.type = 'button'; dis.setAttribute('aria-label', 'Dismiss recommendation');
  dis.onclick = () => {
    dismissedRecs.add(lang);
    try { localStorage.setItem('astra-dismissed-recs-v1', JSON.stringify([...dismissedRecs])); } catch {}
    banner.hidden = true;
  };
  banner.append(icon, msg, inst, det, dis);
  banner.hidden = false;
}

// Android touch events: reserve two-finger pinch inside the editor only.
// One-finger scrolling, long press and text selection retain browser/native behavior.
(() => {
  const ta = $('#code-input');
  if (!ta) return;
  let startDist = 0, startSize = 12, frame = 0, desiredSize = 12;
  const distance = (touches) => touches.length !== 2 ? 0 : Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  const apply = () => {
    frame = 0;
    if (desiredSize === state.settings.fontSize) return;
    const start = ta.selectionStart, end = ta.selectionEnd;
    const scrollTop = ta.scrollTop, scrollLeft = ta.scrollLeft;
    const previousSize = Number(state.settings.fontSize) || 12;
    state.settings.fontSize = desiredSize;
    applySettings();
    ta.setSelectionRange(start, end);
    ta.scrollTop = scrollTop * desiredSize / previousSize;
    ta.scrollLeft = scrollLeft * desiredSize / previousSize;
    syncScroll();
  };
  ta.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return;
    startDist = distance(e.touches);
    startSize = Number(state.settings.fontSize) || 12;
    desiredSize = startSize;
    hideSuggest();
    if (e.cancelable) e.preventDefault();
  }, {passive:false});
  ta.addEventListener('touchmove', e => {
    if (!startDist || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    if (startDist < 12) return;
    desiredSize = Math.max(10, Math.min(28, Math.round(startSize * distance(e.touches) / startDist)));
    if (!frame) frame = requestAnimationFrame(apply);
  }, {passive:false});
  const finish = e => {
    if (!startDist || e.touches.length === 2) return;
    startDist = 0;
    if (frame) { cancelAnimationFrame(frame); apply(); }
    persistSettings();
  };
  ta.addEventListener('touchend', finish, {passive:true});
  ta.addEventListener('touchcancel', finish, {passive:true});
})();

init();
