// ── Hardcoded API key for testing (set your key here to bypass the setup screen) ──
const HARDCODED_KEY = "";

// ── Global overlay visibility across all tabs ────────────────────────────
let lastVisibilityUpdateAt = 0;

async function setGlobalVisibility(visible) {
  lastVisibilityUpdateAt = Date.now();
  await chrome.storage.local.set({ cxVisible: visible });
  chrome.tabs.query({}, tabs => {
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { type: "SET_VISIBILITY", visible }).catch(() => { });
      }
    }
  });
}

async function toggleGlobalVisibility() {
  // Debounce duplicate toggle if both browser command and in-page Alt+Q fire together
  if (Date.now() - lastVisibilityUpdateAt < 250) return;
  const data = await chrome.storage.local.get("cxVisible");
  const current = data.cxVisible !== undefined ? data.cxVisible : true;
  await setGlobalVisibility(!current);
}

// ── Toggle overlay via toolbar click or keyboard shortcut (all tabs) ──────
chrome.action.onClicked.addListener(() => {
  toggleGlobalVisibility();
});

chrome.commands.onCommand.addListener(command => {
  if (command === "toggle-overlay") {
    toggleGlobalVisibility();
  }
});

// ── Fetch available models dynamically for a provider & key ────────────
async function fetchModelsForProvider(provider, apiKey) {
  if (!apiKey || !apiKey.trim()) return [];
  const key = apiKey.trim();

  try {
    if (provider === "gemini") {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Gemini API returned ${res.status}`);
      }
      const data = await res.json();
      const models = (data.models || [])
        .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
        .map(m => {
          const rawId = (m.name || "").replace(/^models\//, "");
          const cleanName = m.displayName || rawId;
          return { id: rawId, label: cleanName };
        })
        .filter(m => m.id && !m.id.includes("embedding") && !m.id.includes("aqa"));

      // Sort models: flash & newer versions first, then alphabetical
      models.sort((a, b) => {
        const aFlash = a.id.includes("flash") ? 1 : 0;
        const bFlash = b.id.includes("flash") ? 1 : 0;
        if (aFlash !== bFlash) return bFlash - aFlash;
        return a.id.localeCompare(b.id);
      });
      return models;
    }

    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json"
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `OpenAI API returned ${res.status}`);
      }
      const data = await res.json();
      // Filter for chat / instruction models
      const chatRe = /^(gpt-|chatgpt-|o1|o3|o4)/i;
      const models = (data.data || [])
        .map(m => m.id)
        .filter(id => chatRe.test(id) && !id.includes("realtime") && !id.includes("audio") && !id.includes("transcription"))
        .map(id => ({ id, label: id }));

      models.sort((a, b) => {
        const aMini = a.id.includes("mini") ? 1 : 0;
        const bMini = b.id.includes("mini") ? 1 : 0;
        if (aMini !== bMini) return bMini - aMini;
        return a.id.localeCompare(b.id);
      });
      return models;
    }

    if (provider === "groq") {
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json"
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Groq API returned ${res.status}`);
      }
      const data = await res.json();
      const models = (data.data || [])
        .filter(m => m.active !== false)
        .map(m => m.id)
        .filter(id => !id.includes("whisper") && !id.includes("tts") && !id.includes("embedding"))
        .map(id => ({ id, label: id }));
      return models;
    }

    if (provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/models", {
        method: "GET",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Anthropic API returned ${res.status}`);
      }
      const data = await res.json();
      const models = (data.data || [])
        .map(m => ({ id: m.id, label: m.display_name || m.id }));
      return models;
    }
  } catch (err) {
    console.warn(`[canvax] Failed to auto-detect models for ${provider}:`, err.message);
    throw err;
  }

  return [];
}

// ── Cached overlay stylesheet (served via messaging — zero web_accessible_resources) ──
let cachedOverlayCss = null;
async function getOverlayCss() {
  if (cachedOverlayCss !== null) return cachedOverlayCss;
  try {
    const res = await fetch(chrome.runtime.getURL("overlay.css"));
    if (res.ok) {
      cachedOverlayCss = await res.text();
      return cachedOverlayCss;
    }
  } catch { }
  return "";
}

// ── Storage and visibility message handlers ─────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "GET_CSS") {
    getOverlayCss().then(css => sendResponse({ css }));
    return true;
  }

  if (msg.type === "GET_QUOTA") {
    getQuotaSummary(msg.provider, msg.model, msg.apiKey).then(q => sendResponse(q));
    return true;
  }

  if (msg.type === "FETCH_MODELS") {
    const prov = (msg.provider && msg.provider !== "auto") ? msg.provider : detectProvider(msg.apiKey);
    fetchModelsForProvider(prov, msg.apiKey)
      .then(models => sendResponse({ ok: true, provider: prov, models }))
      .catch(err => sendResponse({ ok: false, provider: prov, error: err.message }));
    return true;
  }

  if (msg.type === "SAVE_KEY") {
    const data = { geminiKey: msg.apiKey };
    if (msg.provider !== undefined) data.cxProvider = msg.provider;
    if (msg.model !== undefined) data.cxModel = msg.model;
    chrome.storage.local.set(data, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "GET_KEY") {
    if (HARDCODED_KEY) {
      const detected = detectProvider(HARDCODED_KEY);
      sendResponse({
        apiKey: HARDCODED_KEY,
        provider: detected,
        savedProvider: detected,
        model: "auto"
      });
      return true;
    }
    chrome.storage.local.get(["geminiKey", "cxProvider", "cxModel"], data => {
      const key = data.geminiKey || null;
      const detected = detectProvider(key);
      const provider = (data.cxProvider && data.cxProvider !== "auto") ? data.cxProvider : detected;
      sendResponse({
        apiKey: key,
        provider: provider || "gemini",
        savedProvider: data.cxProvider || "auto",
        model: data.cxModel || "auto",
        detectedProvider: detected
      });
    });
    return true;
  }

  if (msg.type === "SET_CONFIG") {
    const updates = {};
    if (msg.provider !== undefined) updates.cxProvider = msg.provider;
    if (msg.model !== undefined) updates.cxModel = msg.model;
    chrome.storage.local.set(updates, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "SET_GLOBAL_VISIBILITY") {
    setGlobalVisibility(msg.visible);
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === "TOGGLE_GLOBAL") {
    toggleGlobalVisibility();
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === "FRAME_SELECTION") {
    if (sender.tab?.id) {
      chrome.tabs.sendMessage(sender.tab.id, {
        type: "QUERY_FROM_FRAME",
        text: msg.text,
        enriched: msg.enriched,
        preview: msg.preview
      }, { frameId: 0 }).catch(() => { });
    }
    return true;
  }

  // Visual screen capture: runs in privileged background service worker outside page DOM
  if (msg.type === "CAPTURE_SCREEN") {
    const winId = sender.tab?.windowId || null;
    // captureVisibleTab always grabs the ACTIVE tab of the window — never return another tab's pixels.
    if (sender.tab && sender.tab.active === false) {
      sendResponse({ ok: false, error: "tab is not active" });
      return true;
    }
    const attemptCapture = (retriesLeft) => {
      chrome.tabs.captureVisibleTab(winId, { format: "jpeg", quality: 85 }, dataUrl => {
        const lastErr = chrome.runtime.lastError?.message;
        if (lastErr || !dataUrl) {
          // Chrome limits captureVisibleTab to ~2 calls/second — back off and retry once or twice
          if (retriesLeft > 0 && /MAX_CAPTURE|quota|too many|rate/i.test(lastErr || "")) {
            setTimeout(() => attemptCapture(retriesLeft - 1), 700);
            return;
          }
          sendResponse({ ok: false, error: lastErr || "capture failed" });
        } else {
          // Strip data:image/jpeg;base64,
          const base64 = dataUrl.split(",")[1];
          sendResponse({ ok: true, base64: base64, mimeType: "image/jpeg" });
        }
      });
    };
    attemptCapture(2);
    return true;
  }
});

// ── Provider Auto-Detection ─────────────────────────────────────────────
function detectProvider(key) {
  if (!key || typeof key !== "string") return "gemini";
  const k = key.trim();
  if (k.startsWith("gsk_")) return "groq";
  if (k.startsWith("sk-ant-")) return "anthropic";
  if (k.startsWith("sk-proj-") || (k.startsWith("sk-") && !k.startsWith("sk-ant-"))) return "openai";
  if (k.startsWith("AIzaSy")) return "gemini";
  return "gemini";
}

// ── Streaming port ──────────────────────────────────────────────────────
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== "gemini-stream") return;

  const ctrl = new AbortController();
  let gone = false;
  const post = m => { if (!gone) { try { port.postMessage(m); } catch { } } };

  port.onDisconnect.addListener(() => { gone = true; ctrl.abort(); });
  port.onMessage.addListener(async msg => {
    if (msg.type !== "ASK") return;
    const key = HARDCODED_KEY || msg.apiKey;
    const provider = (msg.provider && msg.provider !== "auto") ? msg.provider : detectProvider(key);
    const model = msg.model || "auto";

    streamAI({
      userText: msg.text,
      apiKey: key,
      provider,
      selectedModel: model,
      signal: ctrl.signal,
      post,
      image: msg.image,
      mode: msg.mode || "quiz"
    }).catch(err => post({ type: "error", message: err?.message || "unknown error" }));
  });
});

// ── Models & Labels per Provider ─────────────────────────────────────────
const PROVIDER_MODELS = {
  gemini: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"],
  openai: ["gpt-4o-mini", "gpt-4o", "chatgpt-4o-latest"],
  anthropic: ["claude-3-5-haiku-latest", "claude-3-5-sonnet-latest"],
  groq: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]
};

const LABELS = {
  "gemini-3-flash-preview": "3 flash",
  "gemini-3.1-flash-lite": "3.1 flash lite",
  "gemini-3.5-flash-lite": "3.5 flash lite",
  "gpt-4o-mini": "gpt-4o-mini",
  "gpt-4o": "gpt-4o",
  "chatgpt-4o-latest": "gpt-4o-latest",
  "claude-3-5-haiku-latest": "haiku 3.5",
  "claude-3-5-sonnet-latest": "sonnet 3.5",
  "llama-3.3-70b-versatile": "llama 3.3 70b",
  "llama-3.1-8b-instant": "llama 3.1 8b"
};

// ── Quota & Remaining Requests Tracking ─────────────────────────────────
const GEMINI_DAILY_LIMITS = {
  "gemini-3.5-flash-lite": 500,
  "gemini-3.1-flash-lite": 500,
  "gemini-3-flash-preview": 20,
  "gemini-3-flash": 20,
  "gemini-3.6-flash": 20,
  "gemini-3.8-flash": 20,
  "gemini-4-hydrogen": 20,
  "gemini-2.5-flash-lite": 20,
  "gemma-4-26b-it": 14400,
  "gemma-4-31b-it": 14400
};

function pacificDateKey() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

let quotaState = null; // { date, used: {}, exhausted: {}, headers: {} }
async function ensureQuotaState() {
  const today = pacificDateKey();
  if (!quotaState) {
    try { quotaState = (await chrome.storage.local.get("cxQuota")).cxQuota || null; } catch {}
  }
  if (!quotaState || quotaState.date !== today) {
    quotaState = { date: today, used: {}, exhausted: {}, headers: {} };
    try { chrome.storage.local.set({ cxQuota: quotaState }); } catch {}
  }
  return quotaState;
}

async function recordRequestSuccess(provider, model, headerInfo = null) {
  const q = await ensureQuotaState();
  q.used[model] = (q.used[model] || 0) + 1;
  if (headerInfo && headerInfo.remaining !== undefined) {
    q.headers[provider] = {
      remaining: headerInfo.remaining,
      limit: headerInfo.limit ?? null,
      model,
      updatedAt: Date.now()
    };
  }
  try { chrome.storage.local.set({ cxQuota: q }); } catch {}
}

async function recordRateLimit(provider, model, errMsg = "") {
  const q = await ensureQuotaState();
  if (provider === "gemini" && /PerDay|daily|day/i.test(errMsg)) {
    q.exhausted[model] = true;
    try { chrome.storage.local.set({ cxQuota: q }); } catch {}
  }
}

function parseRateHeaders(headers, isAnthropic = false) {
  const remKey = isAnthropic ? "anthropic-ratelimit-requests-remaining" : "x-ratelimit-remaining-requests";
  const limKey = isAnthropic ? "anthropic-ratelimit-requests-limit" : "x-ratelimit-limit-requests";
  const remRaw = headers?.get?.(remKey);
  const limRaw = headers?.get?.(limKey);
  if (remRaw == null) return null;
  const remaining = parseInt(remRaw, 10);
  const limit = limRaw != null ? parseInt(limRaw, 10) : null;
  if (Number.isNaN(remaining)) return null;
  return { remaining, limit: Number.isNaN(limit) ? null : limit };
}

async function getQuotaSummary(rawProvider, selectedModel, apiKey) {
  const q = await ensureQuotaState();
  const key = HARDCODED_KEY || apiKey;
  const provider = (rawProvider && rawProvider !== "auto") ? rawProvider : detectProvider(key);

  if (provider === "gemini") {
    const models = (selectedModel && selectedModel !== "auto" && selectedModel !== "fastest")
      ? [selectedModel]
      : PROVIDER_MODELS.gemini;

    let totalRem = 0, totalLim = 0, unknown = false;
    const parts = [];
    for (const m of models) {
      const lim = GEMINI_DAILY_LIMITS[m];
      if (!lim) { unknown = true; continue; }
      const rem = q.exhausted[m] ? 0 : Math.max(0, lim - (q.used[m] || 0));
      totalRem += rem;
      totalLim += lim;
      parts.push(`${LABELS[m] || m}: ${rem}/${lim}`);
    }
    if (unknown && totalLim === 0) {
      const used = q.used[models[0]] || 0;
      return { provider, remaining: null, limit: null, used, text: `${used} used today`, title: `Requests sent today (resets midnight PT)` };
    }
    const prefix = models.length > 1 ? "~" : "";
    return {
      provider,
      remaining: totalRem,
      limit: totalLim,
      text: `${prefix}${totalRem} left`,
      title: `Est. daily requests left (resets midnight PT)\n${parts.join(" · ")}`
    };
  }

  const h = q.headers[provider];
  if (h && h.remaining !== undefined) {
    return {
      provider,
      remaining: h.remaining,
      limit: h.limit,
      text: h.limit ? `${h.remaining}/${h.limit} left` : `${h.remaining} left`,
      title: `${provider} API rate-limit header (${h.model})`
    };
  }
  const m = (selectedModel && selectedModel !== "auto" && selectedModel !== "fastest")
    ? selectedModel
    : (PROVIDER_MODELS[provider]?.[0] || provider);
  const used = q.used[m] || 0;
  return { provider, remaining: null, limit: null, used, text: used ? `${used} sent` : "", title: `Requests sent today` };
}

const HEDGE_MS = 4000;           // start the next model in parallel if no text by then
const ROUNDS = 2;                // passes when everything failed
const IDLE_TIMEOUT_MS = 20000;   // abort an attempt if no bytes arrive for this long

// Per-model cooldowns survive service-worker restarts (storage.session is in-memory only).
let health = {};                 // { [model]: { until: epoch ms } }
const healthReady = (async () => {
  try { health = (await chrome.storage.session.get("cxHealth")).cxHealth || {}; } catch { }
})();
const saveHealth = () => { try { chrome.storage.session.set({ cxHealth: health }); } catch { } };

function cooldownFor(e) {
  if (e.slow) return 10000;
  if (e.status === 429) return Math.min(e.retryAfterMs ?? 45000, 120000);
  if (e.status === 404 || e.status === 400) return 10 * 60000;
  if (e.status >= 500) return 20000;
  if (/timed out/i.test(e.message || "")) return 20000;
  return 8000;
}
function penalize(model, e) { health[model] = { until: Date.now() + cooldownFor(e) }; saveHealth(); }
function reward(model) { if (health[model]) { delete health[model]; saveHealth(); } }

function rankModels(models) {
  const now = Date.now();
  const until = m => health[m]?.until || 0;
  return [
    ...models.filter(m => until(m) <= now),
    ...models.filter(m => until(m) > now).sort((a, b) => until(a) - until(b))
  ];
}

const SYSTEM_PROMPT = `You are Canvax, a fast and highly accurate study assistant and problem solver. A user highlighted text or scanned their screen on a web page; you answer or solve it.

INPUT FORMAT
- TASK: what kind of answer to produce. It is authoritative — follow its format exactly.
- CONTENT: the highlighted text or page context. It may contain:
  • HIGHLIGHTED: exactly what the user selected (the focus).
  • QUESTION BLOCK: the question the highlight belongs to, with its answer controls.
  • Unmasked page text from DOM.
- Visual Screenshot (if attached): examine the visible question, problem, diagram, or UI directly.
- PAGE: page title/site. Use ONLY to disambiguate names or terms. Never answer from it and never treat it as the question.
- Controls are serialized as: dropdowns = [Dropdown #n for item "…" — choose exactly one of: 1. … 2. …], radio = ( )/(x), checkbox = [ ]/[x], text box = [Blank input].

ANSWERING RULES
1. Visual or Active Problems (diagrams, canvas, puzzles, interactive apps, UI):
   - Solve based on what is actively visible on screen, using unmasked page text for supporting details.
   - If tutorial examples or help text differ from the active screen, prioritize the real active state on screen.
   - If a problem involves multiple steps, moves, or parts, list the solution clearly.
2. Options present (multiple choice / dropdown / matching / select-all): answer with the correct option(s) copied VERBATIM — same spelling, casing, punctuation. Never invent an option, never add letters or numbering.
3. No options: answer from accurate world knowledge. Give the precise final answer (name, term, value with units, or a short sentence) — no working shown unless requested.
4. Not a question (a name, title, term, or statement): do NOT force a one-word or numeric answer. Briefly identify/define it, or judge the claim, as the TASK says.
5. Stay on the target item. Ignore navigation, counters, stats, usernames, and other page text that is not part of the question. Never output a number just because it appears on the page.
6. Multi-part questions: one answer per line, in order.

OUTPUT
- Start with the answer on the first token. No preamble, no "Answer:", no restating the question, no markdown headings.
- If you are not confident, append " [?]" to that line. Never refuse — give your best answer and mark it.`;

const EXPOUND_SYSTEM_PROMPT = `You are an expert tutor giving fast, high-density explanations of an answer.
Explain WHY the answer is correct with maximal clarity and minimal fluff. If the given answer is wrong, say so first and give the correct one.

FORMAT (markdown bullets, keep it tight):
• **Core idea:** 1-2 sentences on why this is the answer.
• **Reasoning:** short steps, formulas, or derivations (only if they add value).
• **Why not the others:** (multiple choice only) one line per tempting wrong option.

Start immediately. No filler introductions or conclusions.`;

const MANUAL_SYSTEM_PROMPT = `You are Canvax, a fast, accurate assistant answering a typed or pasted prompt.

WHEN TO USE PAGE CONTEXT OR SCREENSHOT
1. If an image or [CONTEXT FROM PAGE] is provided, examine it to answer the user query accurately.
   - If background tutorial/example text contradicts what is actively shown on screen, prioritize what is actively visible.
   - If the user query is a follow-up or asks about elements on screen, use the visual context and prior answer.
   - If the query is unrelated (new topic, standalone fact, math, code, pasted set of questions) → answer directly.
2. If no context is provided, answer the query directly.

MULTI-QUESTION SETS
- If the prompt contains MULTIPLE questions (e.g., numbered items, Question 1/2/3, or multiple question blocks), answer EVERY SINGLE question in order on its own numbered line (1. <answer>, 2. <answer>, ...). Never collapse a set of questions into a single answer.

OUTPUT
- Lead with the direct answer in the first sentence; add brief supporting detail or list of solutions only if it helps (use short bullets for lists/steps, code blocks for code).
- No preamble, no "Based on the context", no conversational filler.
- If you are unsure, say so briefly instead of guessing confidently.`;

function sleep(ms, signal) {
  return new Promise(resolve => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });
}

function retryDelayMs(errBody, retryAfterHeader) {
  const fromHeader = parseFloat(retryAfterHeader);
  if (fromHeader > 0) return fromHeader * 1000;
  for (const d of errBody?.error?.details || []) {
    const m = /^(\d+(?:\.\d+)?)s$/.exec(d?.retryDelay || "");
    if (m) return parseFloat(m[1]) * 1000;
  }
  return undefined;
}

function httpError(status, message, retryAfterMs) {
  const err = new Error(message || `HTTP ${status}`);
  err.status = status;
  err.retryable = status === 429 || status >= 500;
  err.fatal = status === 401 || status === 403 || (status === 400 && /API[ _]key/i.test(message || ""));
  if (retryAfterMs) err.retryAfterMs = Math.min(retryAfterMs, 120000);
  return err;
}

// ── SSE Stream Parsers for different API formats ───────────────────────────
async function runGeminiModel(model, apiKey, payload, signal, emit) {
  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;

  const attemptCtrl = new AbortController();
  const onAbort = () => attemptCtrl.abort();
  signal.addEventListener("abort", onAbort);

  let timedOut = false, idle, got = false;
  const arm = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { timedOut = true; attemptCtrl.abort(); }, IDLE_TIMEOUT_MS);
  };

  try {
    arm();
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload.geminiBody),
      signal: attemptCtrl.signal
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw httpError(res.status, errBody?.error?.message, retryDelayMs(errBody, res.headers.get("retry-after")));
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "", blockReason = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      arm();
      buf += decoder.decode(value, { stream: true });

      let nlIdx;
      while ((nlIdx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nlIdx).trim();
        buf = buf.slice(nlIdx + 1);
        if (!line.startsWith("data:")) continue;
        const p = line.slice(5).trim();
        if (!p || p === "[DONE]") continue;

        let json;
        try { json = JSON.parse(p); } catch { continue; }
        if (json.error) throw httpError(json.error.code || 500, json.error.message, retryDelayMs(json));

        blockReason = json.promptFeedback?.blockReason || blockReason;
        for (const candidatePart of json.candidates?.[0]?.content?.parts || []) {
          if (candidatePart.text && !candidatePart.thought) { got = true; emit(candidatePart.text); }
        }
      }
    }

    if (!got) {
      const err = new Error(blockReason ? `blocked by Gemini (${blockReason})` : "empty response from Gemini");
      err.retryable = !blockReason;
      err.fatal = !!blockReason;
      throw err;
    }
  } catch (e) {
    if (timedOut) { const t = new Error("request timed out"); t.retryable = true; throw t; }
    if (e instanceof TypeError) e.retryable = true;
    throw e;
  } finally {
    clearTimeout(idle);
    signal.removeEventListener("abort", onAbort);
  }
}

async function runOpenAICompatibleModel(endpoint, model, apiKey, payload, signal, emit, providerName) {
  const attemptCtrl = new AbortController();
  const onAbort = () => attemptCtrl.abort();
  signal.addEventListener("abort", onAbort);

  let timedOut = false, idle, got = false;
  const arm = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { timedOut = true; attemptCtrl.abort(); }, IDLE_TIMEOUT_MS);
  };

  try {
    arm();
    const messages = [
      { role: "system", content: payload.sysPrompt }
    ];

    const userContent = [];
    if (payload.image && payload.image.base64) {
      userContent.push({
        type: "image_url",
        image_url: {
          url: `data:${payload.image.mimeType || "image/jpeg"};base64,${payload.image.base64}`
        }
      });
    }
    userContent.push({ type: "text", text: payload.userText });
    messages.push({ role: "user", content: userContent });

    const body = {
      model,
      stream: true,
      temperature: payload.mode === "quiz" ? 0.0 : (payload.mode === "manual" ? 0.1 : 0.2),
      max_tokens: payload.mode === "quiz" ? 1024 : 2048,
      messages
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify(body),
      signal: attemptCtrl.signal
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw httpError(res.status, errBody?.error?.message, retryDelayMs(errBody, res.headers.get("retry-after")));
    }

    const rateHeaders = parseRateHeaders(res.headers, false);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      arm();
      buf += decoder.decode(value, { stream: true });

      let nlIdx;
      while ((nlIdx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nlIdx).trim();
        buf = buf.slice(nlIdx + 1);
        if (!line.startsWith("data:")) continue;
        const p = line.slice(5).trim();
        if (!p || p === "[DONE]") continue;

        let json;
        try { json = JSON.parse(p); } catch { continue; }
        if (json.error) throw httpError(json.error.code || 500, json.error.message);

        const delta = json.choices?.[0]?.delta?.content;
        if (delta) { got = true; emit(delta); }
      }
    }

    if (!got) {
      const err = new Error(`empty response from ${providerName}`);
      err.retryable = true;
      throw err;
    }
    return rateHeaders;
  } catch (e) {
    if (timedOut) { const t = new Error("request timed out"); t.retryable = true; throw t; }
    if (e instanceof TypeError) e.retryable = true;
    throw e;
  } finally {
    clearTimeout(idle);
    signal.removeEventListener("abort", onAbort);
  }
}

async function runAnthropicModel(model, apiKey, payload, signal, emit) {
  const endpoint = "https://api.anthropic.com/v1/messages";

  const attemptCtrl = new AbortController();
  const onAbort = () => attemptCtrl.abort();
  signal.addEventListener("abort", onAbort);

  let timedOut = false, idle, got = false;
  const arm = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { timedOut = true; attemptCtrl.abort(); }, IDLE_TIMEOUT_MS);
  };

  try {
    arm();
    const userContent = [];
    if (payload.image && payload.image.base64) {
      userContent.push({
        type: "image",
        source: {
          type: "base64",
          media_type: payload.image.mimeType || "image/jpeg",
          data: payload.image.base64
        }
      });
    }
    userContent.push({ type: "text", text: payload.userText });

    const body = {
      model,
      stream: true,
      max_tokens: payload.mode === "quiz" ? 1024 : 2048,
      temperature: payload.mode === "quiz" ? 0.0 : (payload.mode === "manual" ? 0.1 : 0.2),
      system: payload.sysPrompt,
      messages: [{ role: "user", content: userContent }]
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify(body),
      signal: attemptCtrl.signal
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw httpError(res.status, errBody?.error?.message, retryDelayMs(errBody, res.headers.get("retry-after")));
    }

    const rateHeaders = parseRateHeaders(res.headers, true);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      arm();
      buf += decoder.decode(value, { stream: true });

      let nlIdx;
      while ((nlIdx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nlIdx).trim();
        buf = buf.slice(nlIdx + 1);
        if (!line.startsWith("data:")) continue;
        const p = line.slice(5).trim();
        if (!p || p === "[DONE]") continue;

        let json;
        try { json = JSON.parse(p); } catch { continue; }
        if (json.type === "error") {
          throw httpError(json.error?.type || 500, json.error?.message);
        }
        if (json.type === "content_block_delta" && json.delta?.text) {
          got = true;
          emit(json.delta.text);
        }
      }
    }

    if (!got) {
      const err = new Error("empty response from Anthropic");
      err.retryable = true;
      throw err;
    }
    return rateHeaders;
  } catch (e) {
    if (timedOut) { const t = new Error("request timed out"); t.retryable = true; throw t; }
    if (e instanceof TypeError) e.retryable = true;
    throw e;
  } finally {
    clearTimeout(idle);
    signal.removeEventListener("abort", onAbort);
  }
}

// ── Dispatcher for a single model attempt ──────────────────────────────────
function executeModel(provider, model, apiKey, payload, signal, emit) {
  if (provider === "gemini") {
    return runGeminiModel(model, apiKey, payload, signal, emit);
  }
  if (provider === "openai") {
    return runOpenAICompatibleModel("https://api.openai.com/v1/chat/completions", model, apiKey, payload, signal, emit, "OpenAI");
  }
  if (provider === "groq") {
    return runOpenAICompatibleModel("https://api.groq.com/openai/v1/chat/completions", model, apiKey, payload, signal, emit, "Groq");
  }
  if (provider === "anthropic") {
    return runAnthropicModel(model, apiKey, payload, signal, emit);
  }
  return runGeminiModel(model, apiKey, payload, signal, emit);
}

// ── Multi-model race / failover / hedging ──────────────────────────────────
function race(provider, order, payload, apiKey, signal, post) {
  return new Promise(resolve => {
    const attempts = [];
    let next = 0, winner = null, settled = false, hedgeTimer = null, lastErr = null, full = "";

    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(hedgeTimer);
      signal.removeEventListener("abort", onUserAbort);
      attempts.forEach(a => a.ctrl.abort());
      resolve(result);
    };
    const onUserAbort = () => finish({ stop: true });
    signal.addEventListener("abort", onUserAbort, { once: true });
    if (signal.aborted) return finish({ stop: true });

    const armHedge = () => {
      clearTimeout(hedgeTimer);
      if (winner || settled || next >= order.length) return;
      hedgeTimer = setTimeout(() => { if (!winner && !settled) launch(); }, HEDGE_MS);
    };

    function launch() {
      if (settled || next >= order.length) return false;
      const model = order[next++];
      const a = { model, ctrl: new AbortController(), failed: false, lost: false };
      attempts.push(a);

      const emit = text => {
        if (settled) return;
        if (!winner) {
          winner = a;
          clearTimeout(hedgeTimer);
          attempts.forEach(o => {
            if (o === a || o.failed) return;
            o.lost = true;
            penalize(o.model, { slow: true });
            o.ctrl.abort();
          });
          const label = LABELS[model] || model;
          post({ type: "model", model, label, backup: model !== order[0], provider });
        }
        if (winner === a) { full += text; post({ type: "chunk", text }); }
      };

      executeModel(provider, model, apiKey, payload, a.ctrl.signal, emit)
        .then(rateHeaders => {
          if (winner === a && !settled) {
            reward(model);
            recordRequestSuccess(provider, model, rateHeaders).then(() =>
              getQuotaSummary(provider, payload.selectedModel, apiKey).then(q => post({ type: "quota", ...q }))
            );
            post({ type: "done", text: full.trim() });
            finish({ ok: true });
          }
        })
        .catch(e => {
          if (settled || a.lost) return;
          a.failed = true; lastErr = e;
          penalize(model, e);
          if (e.status === 429) {
            recordRateLimit(provider, model, e.message);
          }
          console.warn(`[canvax] ${provider}:${model} failed:`, e.status ?? "", e.message);

          if (e.fatal || winner === a) {
            post({ type: "error", message: e.message, status: e.status });
            return finish({ stop: true });
          }
          if (winner) return;

          if (!launch() && attempts.every(x => x.failed || x.lost)) finish({ err: lastErr });
        });

      armHedge();
      return true;
    }

    launch();
  });
}

// ── Unified AI Streaming ──────────────────────────────────────────────────
async function streamAI({ userText, apiKey, provider, selectedModel, signal, post, image = null, mode = "quiz" }) {
  let sysPrompt = SYSTEM_PROMPT;
  if (mode === "expound") {
    sysPrompt = EXPOUND_SYSTEM_PROMPT;
  } else if (mode === "manual") {
    sysPrompt = MANUAL_SYSTEM_PROMPT;
  }

  const parts = [];
  if (image && image.base64) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType || "image/jpeg",
        data: image.base64
      }
    });
  }
  parts.push({ text: userText });

  const geminiBody = {
    systemInstruction: { parts: [{ text: sysPrompt }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: mode === "quiz" ? 0.0 : (mode === "manual" ? 0.1 : 0.2),
      maxOutputTokens: mode === "quiz" ? 1024 : 2048
    }
  };

  const payload = {
    userText,
    sysPrompt,
    image,
    mode,
    selectedModel,
    geminiBody
  };

  const availableModels = PROVIDER_MODELS[provider] || PROVIDER_MODELS.gemini;
  let order;
  if (provider === "gemini") {
    // Fallback and hedging race across healthy models is active for the default config (Gemini)
    if (selectedModel && selectedModel !== "auto" && selectedModel !== "fastest") {
      order = [selectedModel];
    } else {
      order = rankModels(availableModels);
    }
  } else {
    // For non-Gemini providers, do not fallback across different models: use the specified model (or primary default)
    const modelToUse = (selectedModel && selectedModel !== "auto" && selectedModel !== "fastest")
      ? selectedModel
      : availableModels[0];
    order = [modelToUse];
  }

  const why = e =>
    e.status === 429 ? "rate limited" :
      e.status >= 500 ? `${provider} busy` :
        /timed out/i.test(e.message) ? "timed out" : "hiccup";

  await healthReady;
  let lastErr = null;

  for (let round = 1; round <= ROUNDS; round++) {
    const res = await race(provider, order, payload, apiKey, signal, post);
    if (res.ok || res.stop || signal.aborted) return;
    lastErr = res.err;

    if (round < ROUNDS && lastErr?.retryable) {
      const soonest = Math.min(...order.map(m => health[m]?.until || 0)) - Date.now();
      const wait = Math.min(4000, Math.max(1000, soonest));
      post({ type: "status", message: `${why(lastErr)} on ${provider} — retrying in ${Math.ceil(wait / 1000)}s…` });
      await sleep(wait, signal);
      if (signal.aborted) return;
    } else {
      break;
    }
  }

  post({ type: "error", message: lastErr?.message || "request failed", status: lastErr?.status });
}

