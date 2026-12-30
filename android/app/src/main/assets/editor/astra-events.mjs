// Shared pure layout clamping, tab closing, Welcome dismissal, and deduplicated event bus rules.
// Zero DOM dependency so it runs cleanly in both browser WebView and Node unit tests.

export function clampPanels({
  width,
  rail = 32,
  left = 172,
  right = 192,
  editorMin = 300,
  leftOpen = true,
  rightOpen = false,
} = {}) {
  const safeW = Number.isFinite(width) ? Math.max(0, width) : 915;
  const available = Math.max(0, safeW - rail);
  const minLeft = 130;
  const minRight = 140;
  let L = leftOpen ? Math.max(minLeft, Math.min(380, Number(left) || 172)) : 0;
  let R = rightOpen ? Math.max(minRight, Math.min(380, Number(right) || 192)) : 0;
  let rightOverlay = false;
  let leftOverlay = false;
  if (L + R + editorMin > available && R) {
    R = 0;
    rightOverlay = rightOpen;
  }
  if (L + editorMin > available && L) {
    L = 0;
    leftOverlay = leftOpen;
  }
  return {
    left: L,
    right: R,
    editor: Math.max(0, available - L - R),
    rightOverlay,
    leftOverlay,
  };
}

export function clampBottomHeight(viewportH, desiredH, chromeH = 118) {
  const maxH = Math.max(70, (Number(viewportH) || 412) - chromeH);
  return Math.max(70, Math.min(maxH, Math.round(Number(desiredH) || 108)));
}

export function closeTabState(tabs, active, id) {
  const list = Array.isArray(tabs) ? tabs : [];
  const remaining = list.filter(t => t !== id);
  return {
    tabs: remaining,
    active: active === id ? (remaining.at(-1) ?? null) : active,
  };
}

export function completeOpen(state, fileId, success, welcomeId = '__welcome__') {
  if (!success) return state;
  const filtered = (state.tabs || []).filter(t => t !== welcomeId);
  if (!fileId) return { tabs: filtered, active: null };
  return {
    tabs: [...new Set([...filtered, fileId])],
    active: fileId,
  };
}

export const DEFAULT_NOTIFICATION_PREFS = Object.freeze({
  inApp: true,
  welcomeToast: true,
  ai: true,
  runtime: true,
  extensions: true,
  workspace: true,
  study: true,
});

const SYSTEM_EXCLUDED_TYPES = new Set(['app-open', 'file-saved', 'draft-saved']);

export function makeEventBus({
  clock = () => Date.now(),
  onToast = () => {},
  onSystem = () => {},
  systemAllowed = () => false,
  enabled = () => true,
  maxHistory = 200,
} = {}) {
  const seen = new Set();
  const history = [];

  return {
    history,
    clear() {
      history.length = 0;
    },
    emit(event) {
      if (!event?.id || !event.type || seen.has(event.id)) return false;
      seen.add(event.id);
      const rawMsg = String(event.publicMessage || 'Task updated.');
      // Strip any accidental newlines or secret-looking bearer/API keys before surfacing.
      const sanitized = rawMsg
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/(sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{8,})/g, '[redacted]')
        .slice(0, 180);
      const safe = {
        id: String(event.id),
        type: String(event.type),
        category: String(event.category || 'workspace'),
        severity: String(event.severity || 'info'),
        time: clock(),
        message: sanitized,
      };
      history.unshift(safe);
      if (history.length > maxHistory) history.length = maxHistory;
      if (enabled(safe.category, safe.type)) {
        onToast(safe);
        if (systemAllowed(safe.category, safe.type) && !SYSTEM_EXCLUDED_TYPES.has(safe.type)) {
          onSystem(safe);
        }
      }
      return true;
    },
  };
}
