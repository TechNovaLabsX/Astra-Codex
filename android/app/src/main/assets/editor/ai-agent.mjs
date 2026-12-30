import { sanitizeRelPath } from './ide-state.mjs';

export const AI_PROVIDER_PRESETS = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-4-hydrogen'],
    authHeader: 'x-goog-api-key',
    docs: 'Google AI Studio API key (free/paid tiers per Google policy).',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-6.2-sol',
    models: ['gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-4.1-mini'],
    authHeader: 'Authorization: Bearer',
    docs: 'Supports /v1/chat/completions and /v1/responses endpoints.',
  },
  compatible: {
    id: 'compatible',
    label: 'OpenAI-Compatible',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'meta-llama/llama-3.3-70b-instruct', 'mistralai/mistral-small-latest'],
    authHeader: 'Authorization: Bearer',
    docs: 'Any official HTTPS endpoint matching OpenAI Chat Completions JSON schema.',
  },
};

const MAX_CONTEXT_BYTES = 48 * 1024;
const MAX_EDIT_BYTES = 256 * 1024;
const MAX_EDITS = 10;
const MAX_COMMANDS = 3;

export function redactSecrets(input = '') {
  return String(input || '')
    .replace(/\b(sk-[A-Za-z0-9_-]{16,})\b/g, '[REDACTED_KEY]')
    .replace(/\b(AIza[A-Za-z0-9_-]{20,})\b/g, '[REDACTED_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi, '$1[REDACTED_TOKEN]');
}

export function hostFromEndpoint(url = '') {
  try {
    const u = new URL(String(url).trim());
    return u.protocol === 'https:' ? u.host : '';
  } catch {
    return '';
  }
}

export function buildSystemPrompt(mode = 'ask') {
  if (mode === 'agent') {
    return [
      'You are Astra AI inside Astra Codex (offline-first Android IDE).',
      'Mode: AGENT. Never claim you already edited files or executed commands.',
      'Only inspect the user-approved context provided in the prompt.',
      'First write a concise plain explanation. If proposing file edits or workspace console commands, append exactly ONE fenced block labeled ```astra-agent containing valid JSON:',
      '```astra-agent',
      '{"summary":"Short summary","edits":[{"path":"src/main.py","action":"update","content":"full updated file"}],"commands":["python src/main.py"]}',
      '```',
      'Allowed actions: "create", "update", "delete" (for delete omit content). Use relative paths only.',
      'If no edit is needed, omit the fenced block.',
    ].join('\n');
  }
  return [
    'You are Astra AI inside Astra Codex (offline-first Android IDE).',
    'Mode: ASK. Explain code clearly, diagnose syntax/runtime errors, and propose concrete fixes.',
    'Note bundled runtimes accurately: MicroPython v1.24.1 (with statistics/csv subsets, not full CPython/NumPy/pandas), TypeScript 5.8.3, SQLite 3 (sql.js), isolated JS sandbox, HTML/CSS/SVG preview.',
    'Never claim you executed code or accessed files not included in the prompt.',
  ].join('\n');
}

export function buildContextBundle({
  activeFile = null,
  diagnostics = [],
  lastOutput = '',
  files = [],
  includeFile = true,
  includeDiagnostics = true,
  includeOutput = false,
  includeTree = false,
} = {}) {
  const sections = [];
  const manifest = [];
  const enc = new TextEncoder();

  if (includeTree && files.length) {
    const list = files.slice(0, 80).map(f => f.path || f.name).join('\n');
    sections.push(`### Workspace Files (${files.length})\n${list}`);
    manifest.push(`File list (${files.length} files)`);
  }
  if (includeFile && activeFile && typeof activeFile.text === 'string') {
    const clipped = redactSecrets(activeFile.text).slice(0, 24000);
    sections.push(`### Active File: ${activeFile.path}\n\`\`\`\n${clipped}\n\`\`\``);
    manifest.push(`${activeFile.path} (${enc.encode(clipped).length} B)`);
  }
  if (includeDiagnostics && Array.isArray(diagnostics) && diagnostics.length) {
    const lines = diagnostics.slice(0, 25).map(d => `- [${d.severity}] ${d.code ? d.code + ' ' : ''}Ln ${d.line}:${d.col} — ${d.message}`).join('\n');
    sections.push(`### Diagnostics (${diagnostics.length})\n${lines}`);
    manifest.push(`Diagnostics (${Math.min(25, diagnostics.length)} items)`);
  }
  if (includeOutput && lastOutput && lastOutput.trim()) {
    const out = redactSecrets(lastOutput.trim()).slice(-6000);
    sections.push(`### Recent Output\n\`\`\`\n${out}\n\`\`\``);
    manifest.push(`Output log (${enc.encode(out).length} B)`);
  }

  let text = sections.join('\n\n');
  if (enc.encode(text).length > MAX_CONTEXT_BYTES) {
    text = text.slice(0, MAX_CONTEXT_BYTES) + '\n... [context truncated at 48 KiB]';
  }
  return {
    text,
    manifest,
    bytes: enc.encode(text).length,
    hasProjectData: manifest.length > 0,
  };
}

export function parseAgentProposal(rawText = '') {
  const src = String(rawText || '');
  const re = /```astra-agent\s*([\s\S]*?)```/i;
  const match = src.match(re);
  if (!match) {
    return { explanation: src.trim(), proposal: null, parseError: null };
  }
  const explanation = (src.slice(0, match.index) + src.slice(match.index + match[0].length)).trim();
  let parsed;
  try {
    parsed = JSON.parse(match[1].trim());
  } catch (e) {
    return { explanation: src.trim(), proposal: null, parseError: `Invalid agent JSON: ${e.message}` };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { explanation, proposal: null, parseError: 'Agent block must be a JSON object.' };
  }
  const enc = new TextEncoder();
  const rawEdits = Array.isArray(parsed.edits) ? parsed.edits : [];
  const edits = [];
  for (const item of rawEdits.slice(0, MAX_EDITS)) {
    if (!item || typeof item !== 'object') continue;
    const rawPath = String(item.path || '');
    if (!rawPath || rawPath.includes('..') || rawPath.startsWith('/') || rawPath.startsWith('\\')) continue;
    const clean = sanitizeRelPath(rawPath);
    if (!clean) continue;
    const action = ['create', 'update', 'delete'].includes(item.action) ? item.action : 'update';
    const content = action === 'delete' ? '' : String(item.content ?? '');
    if (enc.encode(content).length > MAX_EDIT_BYTES) continue;
    edits.push({ path: clean, action, content });
  }
  const rawCmds = Array.isArray(parsed.commands) ? parsed.commands : [];
  const commands = rawCmds
    .map(c => String(c || '').trim())
    .filter(c => c && c.length <= 200 && !/[\r\n]/.test(c))
    .slice(0, MAX_COMMANDS);

  if (!edits.length && !commands.length) {
    return { explanation, proposal: null, parseError: null };
  }
  return {
    explanation,
    proposal: {
      summary: String(parsed.summary || 'Proposed workspace changes').slice(0, 180),
      edits,
      commands,
    },
    parseError: null,
  };
}

export function computeCompactDiff(beforeText = '', afterText = '', maxLines = 120) {
  const a = String(beforeText ?? '').split('\n');
  const b = String(afterText ?? '').split('\n');
  if (beforeText === afterText) return [{ kind: 'ctx', text: '  (no changes)' }];
  let start = 0;
  let endA = a.length;
  let endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }

  const out = [];
  if (start > 0) out.push({ kind: 'meta', text: `@@ line ${start + 1} @@` });
  const ctxBefore = Math.max(0, start - 2);
  for (let i = ctxBefore; i < start; i++) out.push({ kind: 'ctx', text: `  ${a[i]}` });
  for (let i = start; i < endA && out.length < maxLines; i++) out.push({ kind: 'del', text: `- ${a[i]}` });
  for (let i = start; i < endB && out.length < maxLines; i++) out.push({ kind: 'add', text: `+ ${b[i]}` });
  const ctxAfter = Math.min(a.length, endA + 2);
  for (let i = endA; i < ctxAfter && out.length < maxLines; i++) out.push({ kind: 'ctx', text: `  ${a[i]}` });
  if (out.length >= maxLines) out.push({ kind: 'meta', text: '… diff truncated' });
  return out;
}

export function splitMarkdownCodeBlocks(text = '') {
  const parts = [];
  const re = /```([A-Za-z0-9_+-]*)\n([\s\S]*?)```/g;
  let last = 0;
  for (const m of String(text || '').matchAll(re)) {
    if (m.index > last) parts.push({ type: 'text', value: String(text).slice(last, m.index) });
    parts.push({ type: 'code', lang: m[1] || '', value: m[2].replace(/\n$/, '') });
    last = m.index + m[0].length;
  }
  if (last < String(text || '').length) parts.push({ type: 'text', value: String(text).slice(last) });
  return parts;
}
