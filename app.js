/* =========================================================
   VIC-SOUND LISTENER — APP.JS
   ========================================================= */



/* =========================================================
   0. TEST MEDIA DISABLED — Listener catalogue is backend-only.
   ========================================================= */
const VIC_TEST_CONFIG = Object.freeze({ enabled:false, queryFlag:"test", queryValue:"1", cacheName:"vic-sound-tst-audio-v2" });
const VIC_TEST_MODE = false;
const VIC_TEST_COVERS = {};
const VIC_TEST_SONGS = [];
const VIC_TEST_RELEASE_ID = "__test_media_disabled__";
const VIC_TEST_RELEASE = { id:VIC_TEST_RELEASE_ID, title:"", type:"", tracks:[], isTestRelease:true };
const VIC_TEST_RELEASE_WILLIAMS_ID = "__test_media_disabled_2__";
const VIC_TEST_RELEASE_WILLIAMS = { id:VIC_TEST_RELEASE_WILLIAMS_ID, title:"", type:"", tracks:[], isTestRelease:true };

/* =========================================================
   1. SERVICE CONNECTIONS (CONFIGURATION KEYS)
   ========================================================= */
const VIC_CONFIG = Object.freeze({
  SUPABASE: {
    url: "https://gkfivuvtpfetzatzhnaq.supabase.co",
    publishableKey: "", // Listener uses the public server APIs; no client Supabase key is required.
    songsTable: "songs",
    releasesTable: "releases"
  },
  SERVICES: {
    baseUrl: "", // Direct same-origin /api routes are used by the production bridge.
    catalogue: "/api/songs",
    releases: "/api/releases",
    djProfile: "/api/dj-config",
    djChat: "/api/chat",
    downloadPermission: "/api/public-media",
    monetization: ""
  },
  MEDIA: { publicDeliveryBaseUrl: "" },
  PUSH: { vapidPublicKey: "", subscribeEndpoint: "", unsubscribeEndpoint: "" },
  MONETIZATION: { enabled: false, provider: "none", placement: "bottom", format: "banner", refreshSeconds: 0, bannerHeight: 0, maxWidth: "100%", gap: 0, borderRadius: 0 },
  DJ: { fallbackName: "Vic-sound DJ", fallbackSubtitle: "Your personal music companion", fallbackCover: "", autoSuggestionEvery: 10, repeatNoticeThreshold: 5, historyLimit: 100 },
  STORAGE: {
    musicCache: "vic-sound-music-v2", state: "vic-sound-listener-state-v2",
    songs: "vic-sound-songs-v2", releases: "vic-sound-releases-v2",
    favorites: "vic-sound-favorites-v2", collections: "vic-sound-collections-v2",
    history: "vic-sound-listening-history-v2", anonymousId: "vic-sound-anonymous-id-v2",
    notifications: "vic-sound-notifications-v2"
  },
  DOWNLOAD_WORKERS_HOME: 5,
  DOWNLOAD_WORKERS_LATEST: 3,
  REQUEST_TIMEOUT: 12000
});

/* =========================================================
   2. APP STATE
   ========================================================= */
const state = {
  screen: "home", category: "All", query: "", songs: [], releases: [], currentId: null, playing: false,
  queue: [], queueIndex: 0, queueSource: { type: "catalogue", label: "Your Music" },
  shuffle: false, 
  repeatMode: 1, // DEFAULT: REPEAT ALL (GREEN)
  collections: [], favorites: new Set(),
  player: false, queueOpen: false, djOpen: false, lyricsOpen: false,
  timerMode: "end", timerId: null, notifications: false, newRelease: false,
  downloaded: new Set(), downloadBusy: false, anonymousId: null,
  backendConnected: false, backendError: null, monetization: { ...VIC_CONFIG.MONETIZATION }, monetizationReady: false,
  djProfile: { name: VIC_CONFIG.DJ.fallbackName, subtitle: VIC_CONFIG.DJ.fallbackSubtitle, cover: VIC_CONFIG.DJ.fallbackCover },
  djOnline: false, djBusy: false, djCompletedSinceSuggestion: 0, djLastSuggestedId: null,
  djHistory: [], skippedSongs: {}, playedSongs: {}, lastAutoDJMessageAt: 0,
  currentCollection: null, modalOpen: false,
  activeDownloads: new Map(),
  downloadQueue: [],
  isDownloading: false,
  djIntroTimer: null
};

const dbPromise = new Promise((resolve, reject) => {
  const request = indexedDB.open("vic-download-db", 1);
  request.onupgradeneeded = (e) => {
    const db = e.target.result;
    if (!db.objectStoreNames.contains("downloads")) db.createObjectStore("downloads", { keyPath: "id" });
    if (!db.objectStoreNames.contains("chunks")) db.createObjectStore("chunks", { keyPath: ["songId", "index"] });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/* =========================================================
   3. DOM HELPERS & UI UPDATES
   ========================================================= */
const VIC_DEFAULT_COVER = "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20512%20512%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22bg%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23063b29%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23020807%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20id%3D%22t%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%230a5b40%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2302150e%22%2F%3E%3C%2FlinearGradient%3E%3Cfilter%20id%3D%22glow%22%3E%3CfeGaussianBlur%20stdDeviation%3D%228%22%20result%3D%22b%22%2F%3E%3CfeMerge%3E%3CfeMergeNode%20in%3D%22b%22%2F%3E%3CfeMergeNode%20in%3D%22SourceGraphic%22%2F%3E%3C%2FfeMerge%3E%3C%2Ffilter%3E%3C%2Fdefs%3E%3Crect%20width%3D%22512%22%20height%3D%22512%22%20rx%3D%2248%22%20fill%3D%22url%28%23bg%29%22%2F%3E%3Cg%20fill%3D%22none%22%20stroke%3D%22%2300f5a0%22%20stroke-width%3D%225%22%20opacity%3D%22.7%22%3E%3Cpath%20d%3D%22M46%20256h38l18-32%2020%2064%2020-45%2018%2026h30%22%2F%3E%3Cpath%20d%3D%22M322%20256h28l18-30%2018%2060%2020-44%2020%2024h40%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url%28%23glow%29%22%3E%3Crect%20x%3D%2291%22%20y%3D%22150%22%20width%3D%22330%22%20height%3D%22220%22%20rx%3D%2225%22%20fill%3D%22url%28%23t%29%22%20stroke%3D%22%2300f5a0%22%20stroke-width%3D%229%22%2F%3E%3Crect%20x%3D%22112%22%20y%3D%22171%22%20width%3D%22288%22%20height%3D%22112%22%20rx%3D%2214%22%20fill%3D%22%23031a12%22%20stroke%3D%22%2300d98e%22%20stroke-width%3D%225%22%2F%3E%3Ccircle%20cx%3D%22184%22%20cy%3D%22226%22%20r%3D%2237%22%20fill%3D%22%2304110c%22%20stroke%3D%22%2300f5a0%22%20stroke-width%3D%228%22%2F%3E%3Ccircle%20cx%3D%22328%22%20cy%3D%22226%22%20r%3D%2237%22%20fill%3D%22%2304110c%22%20stroke%3D%22%2300f5a0%22%20stroke-width%3D%228%22%2F%3E%3Ccircle%20cx%3D%22184%22%20cy%3D%22226%22%20r%3D%2212%22%20fill%3D%22%2300f5a0%22%2F%3E%3Ccircle%20cx%3D%22328%22%20cy%3D%22226%22%20r%3D%2212%22%20fill%3D%22%2300f5a0%22%2F%3E%3Cpath%20d%3D%22M210%20226h92l-20%2025h-52z%22%20fill%3D%22%2300bd7d%22%2F%3E%3Crect%20x%3D%22145%22%20y%3D%22306%22%20width%3D%22222%22%20height%3D%2238%22%20rx%3D%228%22%20fill%3D%22%2306281c%22%20stroke%3D%22%2300c98a%22%20stroke-width%3D%223%22%2F%3E%3Ctext%20x%3D%22256%22%20y%3D%22332%22%20fill%3D%22%23baffdf%22%20font-family%3D%22Arial%2Csans-serif%22%20font-size%3D%2220%22%20font-weight%3D%22700%22%20text-anchor%3D%22middle%22%3EVIC-SOUND%3C%2Ftext%3E%3C%2Fg%3E%3Cg%20fill%3D%22%2300f5a0%22%20opacity%3D%22.8%22%3E%3Cpath%20d%3D%22M256%2070v36m-18-18h36%22%2F%3E%3Ccircle%20cx%3D%2268%22%20cy%3D%22112%22%20r%3D%224%22%2F%3E%3Ccircle%20cx%3D%22444%22%20cy%3D%22108%22%20r%3D%225%22%2F%3E%3Ccircle%20cx%3D%2268%22%20cy%3D%22410%22%20r%3D%224%22%2F%3E%3Ccircle%20cx%3D%22446%22%20cy%3D%22405%22%20r%3D%224%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E";
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const audio = $("#audio");
const safe = value => String(value ?? "");
const songKey = id => String(id);

function escapeHTML(value) { return safe(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
function formatTime(seconds) { const n = Math.max(0, Math.floor(Number(seconds) || 0)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; }
function makeId() { return globalThis.crypto?.randomUUID?.() || `vic-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function getCurrentSong() { return state.songs.find(song => songKey(song.id) === songKey(state.currentId)) || null; }
function byId(id) { return document.getElementById(id); }

function notify(message) {
  let toast = byId("vicMessage");
  if (!toast) {
    toast = document.createElement("div"); toast.id = "vicMessage"; toast.className = "vic-toast";
    toast.setAttribute("role", "status"); toast.setAttribute("aria-live", "polite"); document.body.appendChild(toast);
  }
  toast.textContent = message; toast.classList.add("show");
  clearTimeout(toast._hideTimer); toast._hideTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

/* =========================================================
   4. NATIVE MODALS
   ========================================================= */
function ensureModal() {
  let modal = byId("vicNativeModal");
  if (modal) return modal;
  modal = document.createElement("section"); modal.id = "vicNativeModal"; modal.className = "modal hidden"; modal.setAttribute("aria-hidden", "true");
  modal.innerHTML = `<div class="confirm" role="dialog" aria-modal="true"></div>`;
  document.querySelector(".app-shell")?.appendChild(modal);
  modal.addEventListener("click", event => { if (event.target === modal) closeModal(); });
  return modal;
}

function openModal({ title, body = "", buttons = [], onOpen = null }) {
  const modal = ensureModal(); const panel = $(".confirm", modal);
  panel.innerHTML = `
    <h2>${escapeHTML(title)}</h2>
    <div class="vic-modal-body">${body}</div>
    <div class="vic-modal-actions">
      ${buttons.map((button, index) => `<button type="button" data-modal-action="${index}" class="${button.danger ? "danger" : ""}">${escapeHTML(button.label)}</button>`).join("")}
    </div>
  `;
  modal.classList.remove("hidden"); modal.setAttribute("aria-hidden", "false"); state.modalOpen = true;
  buttons.forEach((button, index) => {
    $(`[data-modal-action="${index}"]`, panel)?.addEventListener("click", () => {
      if (button.keepOpen !== true) closeModal();
      if (button.action) button.action();
    });
  });
  onOpen?.(panel); $("input:not([type=checkbox]), textarea", panel)?.focus(); return panel;
}

function closeModal() {
  const modal = byId("vicNativeModal"); if (!modal) return;
  modal.classList.add("hidden"); modal.setAttribute("aria-hidden", "true"); state.modalOpen = false;
}

function askText(title, label, initialValue, onDone) {
  openModal({
    title, body: `<label class="vic-field"><span>${escapeHTML(label)}</span><input id="vicModalText" type="text" maxlength="50" value="${escapeHTML(initialValue || "")}" placeholder="Enter a name"></label>`,
    buttons: [{ label: "Cancel" }, { label: "Save", action: () => { const value = $("#vicModalText")?.value.trim(); if (!value) { notify("Please enter a name."); return; } onDone(value); } }]
  });
}

/* =========================================================
   5. LOCAL STORAGE & DATA
   ========================================================= */
function readJSON(key, fallback) { try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; } catch { return fallback; } }
function writeJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { return false; } }
function getAnonymousId() {
  let id = ""; try { id = localStorage.getItem(VIC_CONFIG.STORAGE.anonymousId) || ""; if (!id) { id = makeId(); localStorage.setItem(VIC_CONFIG.STORAGE.anonymousId, id); } } catch { id = makeId(); }
  state.anonymousId = id; return id;
}

function loadLocalData() {
  state.songs = readJSON(VIC_CONFIG.STORAGE.songs, []).map(normaliseSong);
  state.releases = readJSON(VIC_CONFIG.STORAGE.releases, []);
  state.collections = readJSON(VIC_CONFIG.STORAGE.collections, []).filter(item => item && Array.isArray(item.songs)).map(item => ({ id: safe(item.id || makeId()), name: safe(item.name || "My Collection"), songs: [...new Set(item.songs.map(songKey))] }));
  state.favorites = new Set(readJSON(VIC_CONFIG.STORAGE.favorites, []).map(songKey));
  const history = readJSON(VIC_CONFIG.STORAGE.history, {});
  state.djHistory = Array.isArray(history.history) ? history.history : [];
  state.skippedSongs = history.skipped || {}; state.playedSongs = history.played || {};
  state.notifications = localStorage.getItem(VIC_CONFIG.STORAGE.notifications) === "true";
  if (byId("notificationSwitch")) byId("notificationSwitch").checked = state.notifications;
}

function saveLocalData() {
  writeJSON(VIC_CONFIG.STORAGE.songs, state.songs.filter(song => !song.isTestTrack));
  writeJSON(VIC_CONFIG.STORAGE.releases, state.releases);
  writeJSON(VIC_CONFIG.STORAGE.collections, state.collections);
  writeJSON(VIC_CONFIG.STORAGE.favorites, [...state.favorites]);
  writeJSON(VIC_CONFIG.STORAGE.history, { history: state.djHistory.slice(-VIC_CONFIG.DJ.historyLimit), skipped: state.skippedSongs, played: state.playedSongs });
}

/* =========================================================
   6. BACKEND & API
   ========================================================= */
function serviceURL(path) { const base = VIC_CONFIG.SERVICES.baseUrl.replace(/\/$/, ""); return `${base}${path}`; }
async function serviceRequest(path, options = {}) {
  if (!VIC_CONFIG.SERVICES.baseUrl) throw new Error("Vic-sound service endpoint is not configured.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VIC_CONFIG.REQUEST_TIMEOUT);
  try {
    const response = await fetch(serviceURL(path), {
      ...options, signal: controller.signal,
      headers: { "Content-Type": "application/json", "X-Vic-Listener-ID": state.anonymousId || getAnonymousId(), ...(options.headers || {}) }
    });
    if (!response.ok) throw new Error(`Service request failed (${response.status}).`);
    return response.status === 204 ? null : response.json();
  } finally { clearTimeout(timeout); }
}

let supabaseClient = null;
function loadSupabaseLibrary() { return new Promise((resolve, reject) => { if (window.supabase?.createClient) return resolve(window.supabase); const script = document.createElement("script"); script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"; script.onload = () => window.supabase?.createClient ? resolve(window.supabase) : reject(new Error("Supabase library did not load.")); script.onerror = () => reject(new Error("Could not load Supabase library.")); document.head.appendChild(script); }); }

async function connectBackend() {
  const { url, publishableKey } = VIC_CONFIG.SUPABASE;
  if (!publishableKey || publishableKey.includes("PASTE_")) { state.backendConnected = false; return false; }
  try {
    const library = await loadSupabaseLibrary();
    supabaseClient = library.createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { error } = await supabaseClient.from(VIC_CONFIG.SUPABASE.songsTable).select("id").limit(1);
    if (error) throw error;
    state.backendConnected = true; state.backendError = null; return true;
  } catch (error) { state.backendConnected = false; state.backendError = error.message; return false; }
}

function resolveMediaURL(value) { const raw = safe(value).trim(); if (!raw) return ""; if (/^(https?:|data:|blob:)/i.test(raw)) return raw; const base = VIC_CONFIG.MEDIA.publicDeliveryBaseUrl.replace(/\/$/, ""); return base ? `${base}/${raw.replace(/^\/+/, "")}` : raw; }

function normaliseSong(row = {}) {
  const genres = Array.isArray(row.genre) ? row.genre : safe(row.genre || row.cat).split(",").map(x => x.trim()).filter(Boolean);
  const moods = Array.isArray(row.mood) ? row.mood : safe(row.mood).split(",").map(x => x.trim()).filter(Boolean);
  return { 
    id: row.id ?? makeId(), title: safe(row.title || "Untitled"), artist: safe(row.artist || "Unknown artist"), 
    album: safe(row.album), audio: resolveMediaURL(row.audio_url || row.audio || row.music_url), 
    cover: resolveMediaURL(row.cover_url || row.cover), duration: Number(row.duration || 0), 
    cat: genres, mood: moods, lyrics: safe(row.lyrics), lyrics_timed: row.lyrics_timed || null, 
    release_date: safe(row.release_date), release_id: row.release_id || null, 
    track_number: Number(row.track_number || 0), file_size: Number(row.file_size || row.size_bytes || row.filesize || 0), mime_type: safe(row.mime_type || row.content_type), sha256: safe(row.sha256 || row.checksum || ""),
    published: row.published ?? true, isTestTrack: Boolean(row.isTestTrack || row.is_test_track), homeTest: Boolean(row.homeTest || row.home_test), latestTest: Boolean(row.latestTest || row.latest_test) 
  };
}

function applyTestMusic() {
  if (!VIC_TEST_MODE) return state.songs;
  const realSongs = state.songs.filter(song => !song.isTestTrack);
  const ids = new Set(realSongs.map(songKey));
  const tests = VIC_TEST_SONGS.map(normaliseSong).filter(song => !ids.has(songKey(song.id)));
  state.songs = [...tests, ...realSongs]; return state.songs;
}

async function loadSongs() {
  if (VIC_CONFIG.SERVICES.baseUrl) { try { const result = await serviceRequest(VIC_CONFIG.SERVICES.catalogue); state.songs = (result?.songs || result || []).map(normaliseSong); applyTestMusic(); saveLocalData(); renderHome(); return state.songs; } catch (error) {} }
  if (state.backendConnected && supabaseClient) { try { const { data, error } = await supabaseClient.from(VIC_CONFIG.SUPABASE.songsTable).select("*").eq("published", true).order("created_at", { ascending: false }); if (error) throw error; state.songs = (data || []).map(normaliseSong); applyTestMusic(); saveLocalData(); renderHome(); return state.songs; } catch (error) {} }
  applyTestMusic(); renderHome(); return state.songs;
}

async function loadReleases() {
  if (VIC_CONFIG.SERVICES.baseUrl) { try { const result = await serviceRequest(VIC_CONFIG.SERVICES.releases); const old = state.releases.length; state.releases = result?.releases || result || []; saveLocalData(); if (state.releases.length > old) state.newRelease = true; renderLatest(); updateDots(); return state.releases; } catch (error) {} }
  if (state.backendConnected && supabaseClient) { try { const { data, error } = await supabaseClient.from(VIC_CONFIG.SUPABASE.releasesTable).select("*").eq("published", true).order("created_at", { ascending: false }); if (error) throw error; const old = state.releases.length; state.releases = data || []; saveLocalData(); if (state.releases.length > old) state.newRelease = true; } catch (error) {} }
  renderLatest(); updateDots(); return state.releases;
}

/* =========================================================
   7. MONETIZATION & DJ PROFILE
   ========================================================= */
function safeCssLength(value, fallback = "0px") {
  const textValue = String(value ?? "").trim();
  return /^(\d+(\.\d+)?(px|rem|em|vh|vw|%)|0)$/.test(textValue) ? (textValue === "0" ? "0px" : textValue) : fallback;
}

function applyMonetizationSettings(settings = {}) {
  const incoming = settings.display || settings;
  const allowedPlacements = ["bottom", "top", "home-top", "favorites-top", "latest-top"];
  const placement = allowedPlacements.includes(incoming.placement) ? incoming.placement : "bottom";
  state.monetization = {
    enabled: settings.enabled === true, provider: safe(settings.provider || "none").toLowerCase(),
    format: safe(settings.format || "banner").toLowerCase(), placement,
    refreshSeconds: Math.max(0, Math.min(3600, Number(settings.refreshSeconds ?? 0))),
    bannerHeight: safeCssLength(incoming.height ?? settings.bannerHeight, "0px"),
    maxWidth: /^(100%|\d+(\.\d+)?(px|rem|vw))$/.test(String(incoming.maxWidth || "100%")) ? String(incoming.maxWidth || "100%") : "100%",
    gap: safeCssLength(incoming.gap ?? settings.gap, "0px"),
    borderRadius: safeCssLength(incoming.borderRadius ?? settings.borderRadius, "0px")
  };
  const slot = byId("bottomAdPlacement");
  if (slot) {
    const targets = { "bottom": document.body, "home-top": byId("homeScreen"), "favorites-top": byId("favoritesScreen"), "latest-top": byId("latestScreen") };
    const target = targets[placement] || document.body;
    if (placement === "bottom") {
      document.body.appendChild(slot); slot.classList.remove("ad-inline");
      slot.style.position = "fixed"; slot.style.left = "50%"; slot.style.bottom = "calc(var(--nav) + env(safe-area-inset-bottom))";
      slot.style.transform = "translateX(-50%)"; slot.style.width = "min(100%,520px)";
    } else if (target) {
      const anchor = placement === "home-top" ? byId("offlineCard") : placement === "favorites-top" ? $(".favorite-dj-card", target) : $(".latest-heading", target);
      if (anchor) target.insertBefore(slot, anchor); else target.prepend(slot);
      slot.classList.add("ad-inline"); slot.style.position = "relative"; slot.style.left = "auto"; slot.style.bottom = "auto"; slot.style.transform = "none"; slot.style.width = "100%";
    }
    slot.dataset.provider = state.monetization.provider; slot.dataset.format = state.monetization.format; slot.dataset.configuredPlacement = placement;
    slot.style.height = state.monetization.bannerHeight; slot.style.minHeight = "0px"; slot.style.maxWidth = state.monetization.maxWidth;
    slot.style.margin = `${state.monetization.gap} auto`; slot.style.borderRadius = state.monetization.borderRadius;
    slot.hidden = true; document.body.classList.remove("has-ad");
  }
  state.monetizationReady = true;
  const adapters = window.VicSoundAdProviders || {};
  const adapter = adapters[state.monetization.provider];
  if (state.monetization.enabled && state.monetization.format === "banner" && adapter?.mountBanner && slot) {
    Promise.resolve(adapter.mountBanner({ container: slot, settings: state.monetization })).then(result => {
      const filled = result === true || result?.filled === true;
      slot.hidden = !filled;
      if (filled && placement === "bottom") { document.documentElement.style.setProperty("--ad-height", state.monetization.bannerHeight || "54px"); document.body.classList.add("has-ad"); }
    }).catch(() => { slot.hidden = true; });
  }
  return state.monetization;
}

async function loadMonetizationSettings() {
  if (!VIC_CONFIG.SERVICES.baseUrl) { applyMonetizationSettings(VIC_CONFIG.MONETIZATION); return state.monetization; }
  try {
    const settings = await serviceRequest(VIC_CONFIG.SERVICES.monetization);
    applyMonetizationSettings(settings || VIC_CONFIG.MONETIZATION);
  } catch (error) { applyMonetizationSettings(VIC_CONFIG.MONETIZATION); }
  return state.monetization;
}

function applyDJProfile(profile = {}) {
  state.djProfile = { name: safe(profile.name || VIC_CONFIG.DJ.fallbackName), subtitle: safe(profile.subtitle || VIC_CONFIG.DJ.fallbackSubtitle), cover: safe(profile.cover_url || profile.cover || VIC_CONFIG.DJ.fallbackCover) };
  const small = byId("favoriteDjCover"); const large = byId("djCoverLarge");
  [small, large].forEach(element => {
    if (!element) return;
    element.style.backgroundImage = state.djProfile.cover ? `linear-gradient(0deg,rgba(0,0,0,.12),rgba(0,0,0,.12)),url("${state.djProfile.cover.replace(/["\\]/g, "")}")` : "";
    element.style.backgroundSize = "cover"; element.style.backgroundPosition = "center"; element.classList.toggle("has-dj-cover", Boolean(state.djProfile.cover));
  });
  const cardTitle = $(".favorite-dj-card h2"); const cardSubtitle = $(".favorite-dj-card p");
  if (cardTitle) cardTitle.textContent = state.djProfile.name; if (cardSubtitle) cardSubtitle.textContent = state.djProfile.subtitle;
  const djTitle = $("#djOverlay .overlay-head b"); const djSubtitle = $("#djOverlay .overlay-head small");
  if (djTitle) djTitle.textContent = state.djProfile.name; if (djSubtitle) djSubtitle.textContent = state.djProfile.subtitle;
}

async function loadDJProfile() {
  if (!VIC_CONFIG.SERVICES.baseUrl) { applyDJProfile(); return; }
  try { const profile = await serviceRequest(VIC_CONFIG.SERVICES.djProfile); applyDJProfile(profile || {}); } catch (error) { applyDJProfile(); }
}

/* =========================================================
   8. ROBUST DOWNLOAD ENGINE (IndexedDB + Cache API)
   ========================================================= */
async function getMusicCache(song = null) { if (!("caches" in window)) return null; const cacheName = song?.isTestTrack ? VIC_TEST_CONFIG.cacheName : VIC_CONFIG.STORAGE.musicCache; return caches.open(cacheName); }
function formatDataSize(bytes) { const value = Math.max(0, Number(bytes) || 0); if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`; if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`; return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`; }

async function downloadTrackStream(song, onProgress, signal) {
  const cache = await getMusicCache(song);
  const url = new URL(song.audio, location.href).href;
  if (await cache.match(url)) return true;

  const db = await dbPromise;
  let downloadState = await new Promise(res => {
    const tx = db.transaction("downloads", "readonly"); const req = tx.objectStore("downloads").get(song.id); req.onsuccess = () => res(req.result || null); req.onerror = () => res(null);
  });

  let startByte = downloadState ? downloadState.bytes : 0;
  let totalBytes = downloadState ? downloadState.totalBytes : 0;
  let chunks = [];

  if (startByte > 0) {
    chunks = await new Promise(res => {
      const tx = db.transaction("chunks", "readonly"); const req = tx.objectStore("chunks").getAll(IDBKeyRange.bound([song.id, 0], [song.id, Infinity]));
      req.onsuccess = () => res(req.result.map(c => c.data));
      req.onerror = () => res([]);
    });
  }

  const headers = {};
  if (startByte > 0) headers["Range"] = `bytes=${startByte}-`;

  try {
    const response = await fetch(url, { headers, signal });
    if (!response.ok && response.status !== 206) throw new Error("Network error");
    
    if (startByte > 0 && response.status === 200) {
      startByte = 0; chunks = [];
      await new Promise(res => { const tx = db.transaction(["downloads", "chunks"], "readwrite"); tx.objectStore("downloads").delete(song.id); tx.objectStore("chunks").delete(IDBKeyRange.bound([song.id, 0], [song.id, Infinity])); tx.oncomplete = res; });
    }

    if (!totalBytes) {
      const contentRange = response.headers.get("content-range");
      if (contentRange) totalBytes = parseInt(contentRange.split("/")[1], 10);
      else totalBytes = parseInt(response.headers.get("content-length") || "0", 10);
    }

    const reader = response.body.getReader();
    let receivedBytes = startByte;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunkIndex = chunks.length;
      chunks.push(value);
      receivedBytes += value.length;

      await new Promise(res => {
        const tx = db.transaction(["downloads", "chunks"], "readwrite");
        tx.objectStore("chunks").put({ songId: song.id, index: chunkIndex, data: value });
        tx.objectStore("downloads").put({ id: song.id, bytes: receivedBytes, totalBytes });
        tx.oncomplete = res;
      });

      if (onProgress) onProgress(receivedBytes, totalBytes);
    }

    const contentType = response.headers.get("content-type") || "audio/mpeg";
    const blob = new Blob(chunks, { type: contentType });
    const cacheResponse = new Response(blob, { headers: { "Content-Type": contentType, "Content-Length": blob.size } });
    await cache.put(url, cacheResponse);

    await new Promise(res => { const tx = db.transaction(["downloads", "chunks"], "readwrite"); tx.objectStore("downloads").delete(song.id); tx.objectStore("chunks").delete(IDBKeyRange.bound([song.id, 0], [song.id, Infinity])); tx.oncomplete = res; });
    
    return true;
  } catch (error) {
    throw error;
  }
}

async function getDownloadedSongs() {
  state.downloaded.clear(); if (!("caches" in window)) return state.downloaded;
  for (const song of state.songs) {
    if (!song.audio) continue;
    try { const cache = await getMusicCache(song); const url = new URL(song.audio, location.href).href; if (cache && await cache.match(url)) state.downloaded.add(songKey(song.id)); } catch {}
  }
  updateOfflineCount(); return state.downloaded;
}

function updateOfflineCount() {
  const count = byId("offlineCount"); const status = byId("offlineStatus"); const message = byId("offlineMessage"); const card = byId("offlineCard");
  if (!count) return;
  const total = state.songs.filter(song => song.audio).length; const saved = state.downloaded.size;
  count.textContent = `${saved} of ${total}`;
  if (!total) { if (status) status.textContent = "Waiting for music"; if (message) message.textContent = "Music will appear here when it is published."; return; }
  const percent = Math.round(saved / total * 100);
  card?.style.setProperty("--offline-progress", `${percent}%`);
  card?.classList.toggle("is-complete", saved === total);
  card?.classList.toggle("is-preparing", saved > 0 && saved < total);
  if (saved === total) { if (status) status.textContent = "Offline ready"; if (message) message.textContent = "Your saved music is ready for offline listening."; }
  else { if (status) status.textContent = navigator.onLine ? "Offline music" : "Offline"; if (message) message.textContent = navigator.onLine ? "Music can be saved for listening without internet." : "Reconnect to save more music for offline listening."; }
}

async function prepareOfflineMusic() {
  if (!navigator.onLine || state.downloadBusy) return;
  state.downloadBusy = true;
  try {
    await getDownloadedSongs();
    const pending = state.songs.filter(song => song.audio && !song.isTestTrack && !state.downloaded.has(songKey(song.id)));
    let cursor = 0;
    const worker = async () => {
      while (cursor < pending.length && navigator.onLine) {
        const song = pending[cursor++];
        try {
          await downloadTrackStream(song);
          state.downloaded.add(songKey(song.id));
          updateOfflineCount();
        } catch (error) { console.warn("Could not cache", song.title, error); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(VIC_CONFIG.DOWNLOAD_WORKERS_HOME, pending.length) }, worker));
  } finally { state.downloadBusy = false; updateOfflineCount(); }
}


/* =========================================================
   9. LATEST & QUEUE
   ========================================================= */
const vicReleaseDownloadState = new Map();

function renderLatest() {
  const box = byId("latestList"); if (!box) return;
  let displayReleases = [...state.releases];
  if (VIC_TEST_MODE) {
    if (!displayReleases.some(r => songKey(r.id) === VIC_TEST_RELEASE_ID)) displayReleases.push(VIC_TEST_RELEASE);
  }

  if (!displayReleases.length) { box.innerHTML = `<div class="empty-state"><b>No new releases yet</b><span>New music will appear here.</span></div>`; return; }

  box.innerHTML = displayReleases.map(release => {
    const progress = vicReleaseDownloadState.get(songKey(release.id));
    const trackCount = Array.isArray(release.tracks) ? release.tracks.length : Number(release.song_count || release.track_count || 0);
    const status = progress?.complete ? "complete" : progress?.active ? "active" : "";
    let action = "";
    if (status === "complete") {
      action = `<span style="color:var(--green);font-weight:700;display:inline-flex;align-items:center;gap:5px;margin-top:4px;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg> Completed</span>`;
    } else if (status === "active") {
      const downloadedMB = formatDataSize(progress.bytes || 0);
      const totalMB = formatDataSize(progress.totalBytes || 0);
      action = `<div style="width:100%;margin-top:5px;"><div style="width:100%;height:6px;border-radius:99px;background:#203a32;overflow:hidden;margin:5px 0;"><span style="display:block;width:${Math.max(0,Math.min(100,progress.percent || 0))}%;height:100%;background:var(--green);"></span></div><small style="color:var(--muted);font-size:10px;">Downloading — ${downloadedMB} of ${totalMB} (${progress.percent || 0}%)</small></div>`;
    } else {
      action = `<button class="release-action" data-release-download="${escapeHTML(release.id)}" style="margin-top:6px;">⇩ Download　›</button>`;
    }
    return `<article class="release-card"><img class="release-cover" src="${escapeHTML(release.cover_url || release.cover || "")}" alt=""><div class="release-info"><h3>${escapeHTML(release.title || "Untitled release")}</h3><p>${escapeHTML(release.type || "Release")}</p><p>♬ ${trackCount || "—"} songs</p><p>▣ ${escapeHTML(release.release_date || "")}</p>${action}</div><span style="color:var(--muted);">›</span></article>`;
  }).join("");
}

function queueReleaseDownload(id) {
  const release = (songKey(id) === VIC_TEST_RELEASE_ID) ? VIC_TEST_RELEASE : (songKey(id) === VIC_TEST_RELEASE_WILLIAMS_ID) ? VIC_TEST_RELEASE_WILLIAMS : state.releases.find(r => songKey(r.id) === songKey(id));
  if (!release) return;

  const songsToDownload = release.tracks.map(tid => getSong(tid)).filter(Boolean);
  
  if (state.monetization.enabled && state.monetization.provider !== "none") {
    openModal({
      title: "Unlock this download",
      body: `<p>Watch a rewarded advertisement to unlock ${escapeHTML(release.title)}.</p>`,
      buttons: [
        { label: "Not now" },
        { label: "Watch Ad", action: async () => {
            closeModal();
            const verified = await requestVerifiedReward(release);
            if (verified) pushSongsToDownloadQueue(songsToDownload, release.id);
            else notify("Ad not completed. Download locked.");
          }
        }
      ]
    });
  } else {
    pushSongsToDownloadQueue(songsToDownload, release.id);
  }
}

function pushSongsToDownloadQueue(songs, releaseId) {
  if (!songs.length) return;
  const progress = { active: true, complete: false, done: 0, total: songs.length, bytes: 0, totalBytes: 0, percent: 0 };
  vicReleaseDownloadState.set(songKey(releaseId), progress);
  renderLatest();
  
  songs.forEach(s => {
    if (!state.downloadQueue.includes(s.id)) state.downloadQueue.push(s.id);
  });
  
  processDownloadQueue();
}

async function processDownloadQueue() {
  if (state.isDownloading) return;
  state.isDownloading = true;

  while (state.downloadQueue.length > 0) {
    if (state.activeDownloads.size >= VIC_CONFIG.DOWNLOAD_WORKERS_LATEST) {
      await new Promise(r => setTimeout(r, 1000));
      continue;
    }

    const songId = state.downloadQueue.shift();
    const song = getSong(songId);
    if (!song) continue;

    state.activeDownloads.set(songId, song);
    downloadTrackStream(song, (received, total) => {
      // Update specific download UI if needed
    }).then(() => {
      state.downloaded.add(songKey(songId));
      insertDownloadedSong(song);
      saveLocalData(); renderHome(); updateOfflineCount();
    }).catch(e => {
      console.warn("Download failed", song.title);
    }).finally(() => {
      state.activeDownloads.delete(songId);
      processDownloadQueue(); 
    });
  }
  state.isDownloading = false;
}

function insertDownloadedSong(song) {
  if (state.songs.some(s => s.id === song.id)) return;
  
  if (!song.release_id) {
    state.songs.unshift(song);
    return;
  }
  
  const releaseSongs = state.songs.filter(s => s.release_id === song.release_id);
  if (releaseSongs.length === 0) {
    state.songs.unshift(song);
    return;
  }
  
  const insertIndex = state.songs.findIndex(s => 
    s.release_id === song.release_id && 
    (s.track_number || 0) > (song.track_number || 0)
  );
  
  if (insertIndex !== -1) {
    state.songs.splice(insertIndex, 0, song);
  } else {
    const lastIndex = state.songs.map(s => s.release_id).lastIndexOf(song.release_id);
    state.songs.splice(lastIndex + 1, 0, song);
  }
}

async function requestVerifiedReward(release) {
  const adapter = (window.VicSoundAdProviders || {})[state.monetization.provider];
  if (!state.monetization.enabled || !adapter?.showRewarded) return true;
  try {
    const rewardEvent = await adapter.showRewarded({ release });
    return !!rewardEvent?.eventId;
  } catch (error) { return false; }
}

/* =========================================================
   10. HOME RENDERING
   ========================================================= */
function renderHome() {
  const box = byId("homeMusicList"); if (!box) return;
  const songs = filteredSongs();
  if (!songs.length) { box.innerHTML = `<div class="empty-state"><b>No music found</b><span>Try another search or category.</span></div>`; return; }
  box.innerHTML = songs.map(song => `
    <article class="music-row ${songKey(song.id) === songKey(state.currentId) && state.playing ? "playing" : ""}">
      <button class="music-main" data-play="${escapeHTML(song.id)}"><img class="cover ${!song.cover ? "vinyl-fallback" : ""} ${songKey(song.id) === songKey(state.currentId) && state.playing && !song.cover ? "is-playing" : ""}" src="${escapeHTML(song.cover || VIC_DEFAULT_COVER)}" alt=""></button>
      <button class="music-main" data-play="${escapeHTML(song.id)}"><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}</small></button>
      <span class="playing-bars">▮▮▮</span>
      <button class="favorite-toggle ${isSongFavorite(song.id) ? "active" : ""}" data-fav="${escapeHTML(song.id)}">${isSongFavorite(song.id) ? "♥" : "♡"}</button>
    </article>
  `).join("");
}

function filteredSongs() {
  const query = state.query.trim().toLowerCase();
  return state.songs.filter(song => {
    const tags = [...song.cat, ...song.mood].map(x => safe(x).toLowerCase());
    const categoryMatch = state.category === "All" || tags.includes(state.category.toLowerCase());
    const searchMatch = !query || song.title.toLowerCase().includes(query) || song.artist.toLowerCase().includes(query) || song.album.toLowerCase().includes(query);
    return categoryMatch && searchMatch;
  });
}

/* =========================================================
   11. PLAYBACK & QUEUE
   ========================================================= */
function makeQueue(songs, source) {
  state.queue = songs.map(song => ({ id: song.id, repeatTotal: 1, repeatsLeft: 1 }));
  state.queueIndex = 0;
  state.queueSource = source || { type: "catalogue", label: "Your Music" };
  renderQueue();
}

function currentQueueEntry() { return state.queue[state.queueIndex] || null; }

function setCurrentSong(song) {
  if (!song) return;
  state.currentId = song.id;
  updatePlayer(); renderHome(); updateLyrics(); updateMediaSession();
}

async function loadSong(song, shouldPlay = true, { keepQueue = false } = {}) {
  if (!song) return;
  if (!keepQueue) {
    const sourceSongs = state.queueSource?.type === "collection" ? collectionSongs(state.queueSource.id) : state.queueSource?.type === "category" ? filteredSongs() : state.queueSource?.type === "search" ? filteredSongs() : state.songs;
    const index = sourceSongs.findIndex(item => songKey(item.id) === songKey(song.id));
    if (index >= 0 && state.queue[index]) state.queueIndex = index;
  }

  setCurrentSong(song);
  const url = song.audio || "";
  if (!url) { notify("This song does not have an audio file yet."); return; }

  try {
    const cache = await getMusicCache(song);
    const cached = cache ? await cache.match(new URL(url, location.href).href) : null;
    if (cached) {
      const blob = await cached.blob();
      if (audio._objectURL) URL.revokeObjectURL(audio._objectURL);
      audio._objectURL = URL.createObjectURL(blob);
      audio.src = audio._objectURL;
    } else { audio.src = url; }
    audio.load();
    if (shouldPlay) await audio.play();
  } catch (error) {
    state.playing = false; notify("This song could not play. Check your connection or audio file.");
  }
  updatePlayer();
}

function playFromList(songs, index, source) {
  if (!songs.length) { notify("There are no songs in this list yet."); return; }
  const safeIndex = Math.max(0, Math.min(index, songs.length - 1));
  makeQueue(songs, source); state.queueIndex = safeIndex;
  loadSong(songs[safeIndex], true, { keepQueue: true });
}

function playSongById(id) {
  const list = filteredSongs();
  const index = list.findIndex(song => songKey(song.id) === songKey(id));
  if (index >= 0) {
    playFromList(list, index, { type: state.query ? "search" : state.category === "All" ? "catalogue" : "category", label: state.query ? "Search results" : state.category });
    return;
  }
  const song = state.songs.find(item => songKey(item.id) === songKey(id));
  if (song) playFromList([song], 0, { type: "single", label: song.title });
}

function playNextQueueEntry() {
  if (!state.queue.length) { pause(); return; }
  const entry = currentQueueEntry();
  if (entry && entry.repeatsLeft > 1) { entry.repeatsLeft -= 1; loadSong(getSong(entry.id), true, { keepQueue: true }); renderQueue(); return; }
  if (entry) { entry.repeatsLeft = entry.repeatTotal; }
  if (state.shuffle && state.queue.length > 1) {
    let nextIndex = state.queueIndex;
    while (nextIndex === state.queueIndex) { nextIndex = Math.floor(Math.random() * state.queue.length); }
    state.queueIndex = nextIndex; loadSong(getSong(state.queue[nextIndex].id), true, { keepQueue: true }); return;
  }
  if (state.queueIndex < state.queue.length - 1) { state.queueIndex += 1; loadSong(getSong(state.queue[state.queueIndex].id), true, { keepQueue: true }); return; }
  if (state.repeatMode === 1) { state.queueIndex = 0; loadSong(getSong(state.queue[0].id), true, { keepQueue: true }); } else { pause(); }
}

function getSong(id) { return state.songs.find(song => songKey(song.id) === songKey(id)) || null; }
function next() { playNextQueueEntry(); }
function prev() {
  if (audio.currentTime > 4) { recordDJReplayPreference(getCurrentSong()); audio.currentTime = 0; start(); return; }
  if (state.queueIndex > 0) {
    state.queueIndex -= 1; const entry = currentQueueEntry();
    if (entry) { entry.repeatsLeft = entry.repeatTotal; loadSong(getSong(entry.id), true, { keepQueue: true }); }
  } else if (state.repeatMode === 1 && state.queue.length) {
    state.queueIndex = state.queue.length - 1; loadSong(getSong(currentQueueEntry().id), true, { keepQueue: true });
  } else { audio.currentTime = 0; }
}

function start() { if (!getCurrentSong()) { const songs = filteredSongs(); if (songs.length) playFromList(songs, 0, { type: "catalogue", label: "Your Music" }); return; } audio.play().catch(() => notify("This song could not start.")); }
function pause() { audio.pause(); }
function toggle() { audio.paused ? start() : pause(); }

/* =========================================================
   12. PLAYER UI
   ========================================================= */
function updatePlayer() {
  const song = getCurrentSong(); if (!song) return;
  
  const isDJ = state.queueSource?.type === "dj";
  const coverSrc = isDJ && state.djProfile.cover ? state.djProfile.cover : song.cover || VIC_DEFAULT_COVER;
  byId("djCoverLarge")?.classList.toggle("is-active", Boolean(isDJ && state.playing));

  ["playerTitle", "miniTitle"].forEach(id => { if (byId(id)) byId(id).textContent = song.title; });
  ["playerArtist", "miniArtist"].forEach(id => { if (byId(id)) byId(id).textContent = song.artist; });
  ["playerCover", "miniCover"].forEach(id => {
    if (byId(id)) { byId(id).src = coverSrc; byId(id).classList.toggle("vinyl-fallback", !song.cover && !(isDJ && state.djProfile.cover)); byId(id).classList.toggle("is-playing", Boolean(state.playing && !song.cover && !(isDJ && state.djProfile.cover))); }
  });
  
  if (byId("playPause")) byId("playPause").textContent = state.playing ? "Ⅱ" : "▶";
  if (byId("miniPlay")) byId("miniPlay").textContent = state.playing ? "Ⅱ" : "▶";
  if (byId("currentTime")) byId("currentTime").textContent = formatTime(audio.currentTime);
  if (byId("duration")) byId("duration").textContent = formatTime(audio.duration || song.duration);
  if (byId("progress")) byId("progress").value = audio.duration ? audio.currentTime / audio.duration * 100 : 0;
  
  const mini = byId("miniPlayer"); mini?.classList.toggle("visible", Boolean(state.currentId && !state.player));
  byId("playerOverlay")?.classList.toggle("playing", state.playing);

  updateModeButtons(); updateDJPlaybackControls();
  
  if (byId("lyricsPlayPause")) byId("lyricsPlayPause").textContent = state.playing ? "Ⅱ" : "▶";
  if (byId("lyricsProgress")) byId("lyricsProgress").value = audio.duration ? audio.currentTime / audio.duration * 100 : 0;
  if (byId("lyricsCurrentTime")) byId("lyricsCurrentTime").textContent = formatTime(audio.currentTime);
  if (byId("lyricsDuration")) byId("lyricsDuration").textContent = formatTime(audio.duration || song.duration);
}

function updateMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const song = getCurrentSong(); if (!song) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: song.title, artist: song.artist, album: song.album || "Vic-sound", artwork: song.cover ? [{ src: song.cover }] : [] });
    navigator.mediaSession.setActionHandler("play", start); navigator.mediaSession.setActionHandler("pause", pause);
    navigator.mediaSession.setActionHandler("previoustrack", prev); navigator.mediaSession.setActionHandler("nexttrack", next);
  } catch (error) {}
}

function openPlayer() { byId("playerOverlay")?.classList.add("open"); byId("playerOverlay")?.setAttribute("aria-hidden", "false"); state.player = true; updatePlayer(); }
function closePlayer() { byId("playerOverlay")?.classList.remove("open"); byId("playerOverlay")?.setAttribute("aria-hidden", "true"); state.player = false; updatePlayer(); }

function setupPlayerSwipe() {
  const overlay = byId("playerOverlay"); if (!overlay || overlay.dataset.swipeReady === "true") return;
  overlay.dataset.swipeReady = "true";
  let startPoint = null;
  const ignoredGestureTarget = target => Boolean(target?.closest("button, input, textarea, select, a, .progress, .player-actions, .main-controls, [role='slider']"));

  overlay.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" || !state.player || !overlay.classList.contains("open") || state.queueSource?.type === "dj" || ignoredGestureTarget(event.target)) { startPoint = null; return; }
    startPoint = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  }, { passive: true });

  overlay.addEventListener("pointerup", event => {
    if (!startPoint || event.pointerId !== startPoint.pointerId) return;
    const dx = event.clientX - startPoint.x; const dy = event.clientY - startPoint.y; startPoint = null;
    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    if (!state.player || !overlay.classList.contains("open") || state.queueSource?.type === "dj" || ignoredGestureTarget(event.target)) return;
    if (dx < 0) next(); else prev();
  }, { passive: true });
  overlay.addEventListener("pointercancel", () => { startPoint = null; }, { passive: true });
}

audio.addEventListener("play", () => { state.playing = true; updatePlayer(); renderHome(); updateMediaSession(); });
audio.addEventListener("pause", () => { state.playing = false; updatePlayer(); renderHome(); });
audio.addEventListener("timeupdate", () => { updatePlayer(); syncLyrics(); });
audio.addEventListener("loadedmetadata", updatePlayer);
audio.addEventListener("error", () => { state.playing = false; updatePlayer(); });
audio.addEventListener("ended", () => { recordCompletedPlay(); if (state.repeatMode === 2) { audio.currentTime = 0; start(); return; } playNextQueueEntry(); });


/* =========================================================
   13. QUEUE UI
   ========================================================= */
function renderQueue() {
  const box = byId("queueList"); if (!box) return;
  const count = byId("queueCount"); if (count) count.textContent = `${state.queue.length} songs`;
  box.innerHTML = state.queue.map((entry, index) => {
    const song = getSong(entry.id); if (!song) return "";
    const current = index === state.queueIndex;
    return `<article class="queue-row ${current ? "current" : ""}" data-queue-index="${index}" draggable="true">
        <span class="queue-num">${index + 1}</span><img class="${!song.cover ? "vinyl-fallback" : ""} ${!song.cover && current && state.playing ? "is-playing" : ""}" src="${escapeHTML(song.cover || VIC_DEFAULT_COVER)}" alt="">
        <button class="queue-song" data-queue-play="${escapeHTML(song.id)}"><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}</small></button>
        <button class="repeat-badge" data-queue-repeat="${index}" aria-label="Double-tap to increase repeat count, currently ${entry.repeatTotal} times">×${entry.repeatTotal}</button>
        <span class="queue-swipe-hint" aria-hidden="true">Swipe to remove</span></article>`;
  }).join("");
  updateModeButtons();
}

function setQueueRepeat(index, count) { const entry = state.queue[index]; if (!entry) return; entry.repeatTotal = Math.max(1, Math.min(10, count)); entry.repeatsLeft = entry.repeatTotal; renderQueue(); notify(`This song will play ${entry.repeatTotal} time${entry.repeatTotal === 1 ? "" : "s"}.`); }
function removeQueueSong(index) {
  if (!state.queue[index]) return; const removedCurrent = index === state.queueIndex; state.queue.splice(index, 1);
  if (index < state.queueIndex) state.queueIndex -= 1;
  else if (removedCurrent && state.queue.length) { state.queueIndex = Math.min(index, state.queue.length - 1); const entry = currentQueueEntry(); loadSong(getSong(entry.id), true, { keepQueue: true }); }
  else if (!state.queue.length) { state.queueIndex = 0; pause(); } renderQueue();
}
function openQueue() { byId("queueOverlay")?.classList.add("open"); byId("queueOverlay")?.setAttribute("aria-hidden", "false"); state.queueOpen = true; renderQueue(); }
function closeQueue() { byId("queueOverlay")?.classList.remove("open"); byId("queueOverlay")?.setAttribute("aria-hidden", "true"); state.queueOpen = false; }

/* =========================================================
   14. SHUFFLE AND REPEAT (Default: Repeat All)
   ========================================================= */
function updateModeButtons() {
  const shuffleButtons = [byId("shuffle"), byId("queueShuffle")].filter(Boolean);
  const repeatButtons = [byId("repeat"), byId("playerRepeatTop"), byId("queueRepeat")].filter(Boolean);
  shuffleButtons.forEach(button => { button.textContent = "⤨"; button.classList.toggle("active", state.shuffle); button.setAttribute("aria-pressed", String(state.shuffle)); });
  const repeatSymbol = state.repeatMode === 2 ? "↻¹" : "↻";
  repeatButtons.forEach(button => { button.textContent = repeatSymbol; button.classList.toggle("active", state.repeatMode !== 0); button.dataset.mode = String(state.repeatMode); button.setAttribute("aria-label", ["Repeat off", "Repeat all", "Repeat one"][state.repeatMode]); button.setAttribute("aria-pressed", String(state.repeatMode !== 0)); });
}
function toggleShuffle() { state.shuffle = !state.shuffle; updateModeButtons(); notify(state.shuffle ? "Shuffle is on." : "Shuffle is off."); }
function cycleRepeat() { state.repeatMode = (state.repeatMode + 1) % 3; updateModeButtons(); notify(["Repeat is off.", "Repeat all is on.", " one is on."][state.repeatMode]); }

/* =========================================================
   15. FAVORITES AND COLLECTIONS
   ========================================================= */
function collectionContains(collection, id) { return collection.songs.some(songId => songKey(songId) === songKey(id)); }
function isSongFavorite(id) { return state.collections.some(collection => collectionContains(collection, id)); }
function saveCollections() { writeJSON(VIC_CONFIG.STORAGE.collections, state.collections); renderFavorites(); renderHome(); updatePlayer(); }

function toggleFavorite(id) {
  const key = songKey(id); const memberships = state.collections.filter(collection => collectionContains(collection, key));
  if (memberships.length) { openCollectionPicker(key, memberships.map(item => item.id)); }
  else if (!state.collections.length) { createCollectionForSong(key); }
  else { openCollectionPicker(key, []); }
}

function createCollectionForSong(songId) {
  askText("Name your collection", "Collection name", "", name => {
    const collection = { id: makeId(), name, songs: [songKey(songId)] };
    state.collections.push(collection); saveCollections(); closeModal(); notify(`"${name}" has been created.`);
  });
}

function openCollectionPicker(songId, selectedIds = []) {
  const selected = new Set(selectedIds.map(songKey)); const song = getSong(songId);
  const body = `<p class="vic-modal-note">Choose the collections where this song should appear.</p>
    <div class="vic-check-list">
      ${state.collections.map(collection => `<label class="vic-check-row"><input type="checkbox" value="${escapeHTML(collection.id)}" ${selected.has(songKey(collection.id)) ? "checked" : ""}><span>${escapeHTML(collection.name)}</span><small>${collection.songs.length} sounds</small></label>`).join("")}
    </div><button type="button" class="vic-secondary-action" id="vicCreateCollectionFromPicker">+ Create a new collection</button>`;

  openModal({
    title: song ? `Save ${song.title}` : "Choose collections", body,
    buttons: [
      { label: "Cancel" },
      { label: "Done", action: () => {
          const checked = $$(".vic-check-list input:checked").map(input => input.value);
          state.collections.forEach(collection => {
            const has = collectionContains(collection, songId); const wants = checked.includes(songKey(collection.id));
            if (wants && !has) collection.songs.push(songKey(songId));
            if (!wants && has) { collection.songs = collection.songs.filter(id => songKey(id) !== songKey(songId)); }
          });
          saveCollections(); closeModal();
        }
      }
    ],
    onOpen: panel => {
      $("#vicCreateCollectionFromPicker", panel)?.addEventListener("click", () => {
        askText("Name your collection", "Collection name", "", name => {
          state.collections.push({ id: makeId(), name, songs: [songKey(songId)] }); saveCollections(); closeModal();
          openCollectionPicker(songId, [state.collections.at(-1).id]);
        });
      });
    }
  });
}

function renderFavorites() {
  const box = byId("favoriteGrid"); if (!box) return;
  const count = byId("favoriteCount"); if (count) count.textContent = `${state.collections.length} collection${state.collections.length === 1 ? "" : "s"}`;
  
  if (!state.collections.length) { box.innerHTML = `<div class="empty-state"><b>No collections yet</b><span>Tap a song's heart to create your first collection.</span></div>`; return; }
  
  const emptyCover = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="18" fill="#04130f"/><circle cx="80" cy="80" r="53" fill="none" stroke="#00f5a0" stroke-width="3"/><text x="80" y="100" text-anchor="middle" font-size="58" fill="#00f5a0">🎵</text></svg>');

  box.innerHTML = state.collections.map(collection => {
    const firstSong = collectionSongs(collection.id)[0];
    const songCount = collection.songs.length;
    return `<article class="collection-card">
        <button class="collection-open" data-collection-open="${escapeHTML(collection.id)}" aria-label="Open ${escapeHTML(collection.name)}">
          <img src="${escapeHTML(firstSong?.cover || emptyCover)}" alt="">
          <div class="collection-card-info">
            <b>${escapeHTML(collection.name)}</b>
            <small>${songCount} sound${songCount === 1 ? "" : "s"}</small>
          </div>
        </button>
        <button class="collection-card-more" data-collection-menu="${escapeHTML(collection.id)}" aria-label="Collection options">⋮</button>
      </article>`;
  }).join("");
}

function collectionSongs(id) { const collection = state.collections.find(item => songKey(item.id) === songKey(id)); return collection ? collection.songs.map(getSong).filter(Boolean) : []; }

function openCollection(id) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(id));
  if (!collection) return;
  state.currentCollection = collection.id;

  let view = byId("vicCollectionView");
  if (!view) {
    view = document.createElement("section");
    view.id = "vicCollectionView";
    view.innerHTML = `
      <div class="vic-col-header">
        <button class="back-button" id="vicColBack" style="width:40px; height:40px; background:transparent; border:0; color:var(--text); font-size:28px; transform:rotate(90deg); cursor:pointer;">⌄</button>
        <h2 id="vicColTitle" style="margin:0; font-size:20px; color:var(--text);">Collection</h2>
      </div>
      <div class="vic-col-hero">
        <img id="vicColCover" src="" alt="">
      </div>
      <div class="vic-col-tracks" id="vicColTracks"></div>
    `;
    document.body.appendChild(view);
    
    byId("vicColBack").addEventListener("click", () => {
      view.classList.remove("open");
      state.currentCollection = null;
    });

    view.addEventListener("click", event => {
      const trackItem = event.target.closest(".vic-track-item");
      if (trackItem && !event.target.closest(".vic-track-fav")) {
        const songId = trackItem.dataset.songId;
        const songs = collectionSongs(state.currentCollection);
        playFromList(songs, songs.findIndex(s => songKey(s.id) === songKey(songId)), { type: "collection", id: state.currentCollection, label: collection.name });
        return;
      }

      const favBtn = event.target.closest("[data-vic-track-fav]");
      if (favBtn) {
        const songId = favBtn.dataset.vicTrackFav;
        const col = state.collections.find(c => songKey(c.id) === songKey(state.currentCollection));
        if (col) {
           col.songs = col.songs.filter(s => songKey(s) !== songKey(songId));
           saveCollections();
           openCollection(state.currentCollection); // Re-render view
        }
      }
    });
  }

  const songs = collectionSongs(id);
  const emptyCover = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="18" fill="#04130f"/><circle cx="80" cy="80" r="53" fill="none" stroke="#00f5a0" stroke-width="3"/><text x="80" y="100" text-anchor="middle" font-size="58" fill="#00f5a0">🎵</text></svg>');

  byId("vicColTitle").textContent = collection.name;
  byId("vicColCover").src = songs[0]?.cover || emptyCover;
  byId("vicColTracks").innerHTML = songs.length ? songs.map(song => `
    <div class="vic-track-item" data-song-id="${escapeHTML(song.id)}">
      <img src="${escapeHTML(song.cover || VIC_DEFAULT_COVER)}" alt="">
      <div class="vic-track-info">
        <b>${escapeHTML(song.title)}</b>
        <small>${escapeHTML(song.artist)}</small>
      </div>
      <button class="vic-track-fav active" data-vic-track-fav="${escapeHTML(song.id)}">♥</button>
    </div>
  `).join("") : `<p style="color:var(--muted); text-align:center; margin-top:20px;">No songs in this collection.</p>`;

  view.classList.add("open");
}

function collectionMenu(id) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(id)); if (!collection) return;
  openModal({
    title: collection.name, body: `<p class="vic-modal-note">Manage this collection.</p>`,
    buttons: [
      { label: "Cancel" },
      { label: "Add songs", action: () => { closeModal(); openAddSongs(collection.id); } },
      { label: "Remove songs", action: () => { closeModal(); openCollection(collection.id); } }, 
      { label: "Rename", action: () => { closeModal(); askText("Rename collection", "New collection name", collection.name, name => { collection.name = name; saveCollections(); closeModal(); }); } },
      { label: "Remove collection", danger: true, action: () => { state.collections = state.collections.filter(item => songKey(item.id) !== songKey(id)); saveCollections(); closeModal(); notify("Collection removed. Your music is safe."); } }
    ]
  });
}

function openAddSongs(collectionId) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(collectionId)); if (!collection) return;
  const body = `<p class="vic-modal-note">Select one or more songs, then press Done.</p><div class="vic-collection-track-list">${state.songs.map(song => `<label class="vic-track-choice"><input type="checkbox" value="${escapeHTML(song.id)}" ${collectionContains(collection, song.id) ? "checked" : ""}><img src="${escapeHTML(song.cover || VIC_DEFAULT_COVER)}" alt=""><span><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}</small></span></label>`).join("")}</div>`;
  openModal({
    title: `Add to ${collection.name}`, body,
    buttons: [
      { label: "Cancel" },
      { label: "Done", action: () => {
          const selected = $$(".vic-collection-track-list input:checked").map(input => songKey(input.value));
          collection.songs = [...new Set(selected)]; saveCollections(); closeModal(); notify("Collection updated.");
        }
      }
    ]
  });
}


/* =========================================================
   16. LYRICS
   ========================================================= */
function updateLyrics() {
  const song = getCurrentSong(); if (!song) return;
  
  byId("lyricsCover").src = song.cover;
  byId("lyricsTitle").textContent = song.title;
  byId("lyricsArtist").textContent = song.artist;
  byId("lyricsPlayPause").textContent = state.playing ? "Ⅱ" : "▶";

  const box = byId("lyricsContent"); if (!box) return;
  
  if (!song.lyrics || !song.lyrics.trim()) { 
    box.innerHTML = `<p style="color:var(--muted); text-align:center; margin-top:20px;">Lyrics are not available for this song yet.</p>`; 
    return; 
  }
  
  if (Array.isArray(song.lyrics_timed) && song.lyrics_timed.length) {
    box.innerHTML = song.lyrics_timed.map((line, index) => `<p class="lyric-line type-${line.type || 'main'}" data-lyric-time="${Number(line.time) || 0}" data-lyric-index="${index}">${escapeHTML(line.text)}</p>`).join("");
  } else { box.textContent = song.lyrics; }
  syncLyrics();
}

function syncLyrics() {
  if (!state.lyricsOpen) return;
  const lines = $$("[data-lyric-time]"); if (!lines.length) return;
  let active = -1; lines.forEach((line, index) => { if (audio.currentTime >= Number(line.dataset.lyricTime)) active = index; });
  lines.forEach((line, index) => { line.classList.toggle("current", index === active); line.classList.toggle("past", index < active); line.classList.toggle("upcoming", index > active); });
  lines[active]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function openLyrics() { state.lyricsOpen = true; updateLyrics(); byId("lyricsSheet")?.classList.add("open"); byId("lyricsSheet")?.setAttribute("aria-hidden", "false"); }
function closeLyrics() { byId("lyricsSheet")?.classList.remove("open"); byId("lyricsSheet")?.setAttribute("aria-hidden", "true"); state.lyricsOpen = false; }

/* =========================================================
   17. DJ ENGINE (Offline/Online)
   ========================================================= */
function recordCompletedPlay() {
  const song = getCurrentSong(); if (!song) return;
  const key = songKey(song.id); state.playedSongs[key] = (state.playedSongs[key] || 0) + 1;
  state.djHistory.push({ id: key, title: song.title, artist: song.artist, genres: song.cat, moods: song.mood, at: Date.now(), completed: true });
  state.djHistory = state.djHistory.slice(-VIC_CONFIG.DJ.historyLimit); state.djCompletedSinceSuggestion += 1; saveLocalData();
  if (state.djCompletedSinceSuggestion >= VIC_CONFIG.DJ.autoSuggestionEvery) { state.djCompletedSinceSuggestion = 0; autoDJRecommendation(); }
}

function recordSkip(song = getCurrentSong()) { if (!song) return; const key = songKey(song.id); state.skippedSongs[key] = (state.skippedSongs[key] || 0) + 1; saveLocalData(); }
function recordDJReplayPreference(song = getCurrentSong()) {
  if (!song) return; const key = songKey(song.id); state.playedSongs[key] = (state.playedSongs[key] || 0) + 1;
  state.djHistory.push({ id: key, title: song.title, artist: song.artist, genres: song.cat, moods: song.mood, at: Date.now(), replayed: true });
  state.djHistory = state.djHistory.slice(-VIC_CONFIG.DJ.historyLimit); saveLocalData();
}

function scoreSongForDJ(song, request = "") {
  const query = request.toLowerCase(); const tokens = query.split(/\s+/).filter(word => word.length > 2);
  const tags = [song.title, song.artist, song.album, ...(song.cat || []), ...(song.mood || [])].join(" ").toLowerCase();
  let score = 0; tokens.forEach(token => { if (tags.includes(token)) score += 3; });
  const key = songKey(song.id); score += Math.min(5, (state.playedSongs[key] || 0) * 0.5); score -= Math.min(8, (state.skippedSongs[key] || 0) * 1.5);
  const recentlyPlayed = state.djHistory.slice(-8).some(item => item.id === key); if (recentlyPlayed) score -= 4;
  if (state.favorites.has(key) || isSongFavorite(key)) score += 2; return score;
}

function localDJPick(request = "", limit = 8) { return [...state.songs].filter(song => song.audio).map(song => ({ song, score: scoreSongForDJ(song, request) })).sort((a, b) => b.score - a.score).slice(0, limit).map(item => item.song); }

function detectMoodWords(text) {
  const value = text.toLowerCase();
  const map = [
    { words: ["sad", "down", "heartbroken", "cry", "lonely"], tags: ["sad", "calm", "moody"] },
    { words: ["happy", "party", "dance", "energy", "energetic"], tags: ["party", "upbeat", "afrobeats"] },
    { words: ["love", "romantic", "girlfriend", "boyfriend"], tags: ["love", "romantic"] },
    { words: ["sleep", "relax", "calm", "quiet"], tags: ["calm", "soft"] },
    { words: ["rap", "bars", "flow"], tags: ["rap", "hip-hop"] }
  ];
  return map.find(item => item.words.some(word => value.includes(word)))?.tags || [];
}

function localDJReply(text) {
  const moodTags = detectMoodWords(text); const request = `${text} ${moodTags.join(" ")}`; const picks = localDJPick(request, 8);
  if (!picks.length) { return { message: navigator.onLine ? "I'm still getting to know your music taste. Try asking for a genre, mood or artist." : "I'd love to find the right music for you. Reconnect when you can for a more personal DJ experience. I can still use your saved listening history while you're offline.", songs: [] }; }
  const first = picks[0]; const gentle = moodTags.includes("sad") ? "I hear you. Let's find something that fits the moment." : "Alright, I've got a few songs in mind for you.";
  return { message: `${gentle} I'm starting with "${first.title}" by ${first.artist}.`, songs: picks };
}

async function requestOnlineDJ(text) {
  if (!navigator.onLine || !VIC_CONFIG.SERVICES.baseUrl) throw new Error("DJ online service is unavailable.");
  return serviceRequest(VIC_CONFIG.SERVICES.djChat, { method: "POST", body: JSON.stringify({ message: text, currentSong: getCurrentSong(), listeningHistory: state.djHistory.slice(-20), skippedSongs: state.skippedSongs, favoriteIds: [...state.favorites], collections: state.collections.map(item => ({ name: item.name, songIds: item.songs })) }) });
}

async function command(text) {
  const value = safe(text).trim(); if (!value || state.djBusy) return;
  state.djBusy = true; if (byId("djSend")) byId("djSend").disabled = true;
  try {
    let result = null;
    if (navigator.onLine && VIC_CONFIG.SERVICES.baseUrl) { try { result = await requestOnlineDJ(value); state.djOnline = true; } catch (error) {} }
    if (!result) { state.djOnline = false; result = localDJReply(value); if (!navigator.onLine) result.message += " Reconnect to enjoy the DJ's full personalised experience."; }
    if (byId("djReply")) byId("djReply").textContent = result.message || "I've found something for you.";
    if (Array.isArray(result.songs) && result.songs.length) {
      const songs = result.songs.map(item => typeof item === "object" ? getSong(item.id) || normaliseSong(item) : getSong(item)).filter(Boolean);
      if (songs.length) { vicDJResumeState = null; playFromList(songs, 0, { type: "dj", label: "Vic-sound DJ" }); state.djLastSuggestedId = songs[0].id; }
      else resumeAfterDJVoice();
    } else resumeAfterDJVoice();
  } finally { state.djBusy = false; if (byId("djSend")) byId("djSend").disabled = false; }
}

async function autoDJRecommendation() {
  const picks = localDJPick("", 8); if (!picks.length) return;
  const repeated = Object.entries(state.playedSongs).sort((a, b) => b[1] - a[1])[0]; const repeatedSong = repeated ? getSong(repeated[0]) : null;
  let message = "I'm switching things up with a fresh selection for you.";
  if (repeatedSong && (state.playedSongs[songKey(repeatedSong.id)] || 0) >= VIC_CONFIG.DJ.repeatNoticeThreshold) { message = `You've played "${repeatedSong.title}" a lot. Let me bring in something different you may enjoy.`; }
  else { message = `I've picked something new for you. Let's try "${picks[0].title}".`; }
  state.lastAutoDJMessageAt = Date.now(); if (state.djOpen && byId("djReply")) byId("djReply").textContent = message;
  const protectedSource = ["collection", "category", "search"].includes(state.queueSource?.type);
  if (!protectedSource && picks[0].id !== state.djLastSuggestedId) {
    const current = getCurrentSong(); const nextSongs = [...(current ? [current] : []), ...picks.filter(song => songKey(song.id) !== songKey(state.currentId))];
    if (nextSongs.length > 1) { makeQueue(nextSongs, { type: "dj", label: "Vic-sound DJ" }); state.queueIndex = 0; state.djLastSuggestedId = nextSongs[1].id; }
  }
}

/* =========================================================
   18. DJ SCREEN AND VOICE
   ========================================================= */
function ensureDJPlaybackControls() {
  const overlay = byId("djOverlay"); if (!overlay) return;
  let controls = byId("vicDJPlaybackControls");
  if (!controls) {
    controls = document.createElement("div"); controls.id = "vicDJPlaybackControls"; controls.className = "vic-dj-playback"; controls.setAttribute("aria-label", "DJ music controls");
    controls.innerHTML = `<button type="button" id="vicDJPrevious" aria-label="Play previous DJ song" title="Previous song">⏮</button><button type="button" id="vicDJPlayPause" class="vic-dj-main-play" aria-label="Play music" title="Play or pause">▶</button><button type="button" id="vicDJNext" aria-label="Skip this DJ song and choose another" title="Next DJ song">⏭</button>`;
    const anchor = byId("djReply") || overlay.querySelector(".overlay-head");
    if (anchor?.parentNode) anchor.parentNode.insertBefore(controls, anchor.nextSibling); else overlay.appendChild(controls);
    byId("vicDJPrevious").addEventListener("click", playPreviousDJSong); byId("vicDJPlayPause").addEventListener("click", toggle); byId("vicDJNext").addEventListener("click", playNextDJSong);
  }
  updateDJPlaybackControls();
}

function updateDJPlaybackControls() {
  const playButton = byId("vicDJPlayPause"); const previousButton = byId("vicDJPrevious"); const nextButton = byId("vicDJNext");
  if (playButton) { playButton.textContent = state.playing ? "Ⅱ" : "▶"; playButton.setAttribute("aria-label", state.playing ? "Pause music" : "Play music"); }
  if (previousButton) { previousButton.disabled = !(state.queueSource?.type === "dj" && state.queueIndex > 0); }
  if (nextButton) { nextButton.disabled = !state.songs.some(song => song.audio && songKey(song.id) !== songKey(state.currentId)); }
}

function playNextDJSong() {
  const current = getCurrentSong(); if (!current) { playDJNow(); return; }
  recordSkip(current);
  const alternatives = localDJPick("", Math.max(12, state.songs.length)).filter(song => song.audio && songKey(song.id) !== songKey(current.id));
  if (!alternatives.length) { notify("There isn't another playable song in the DJ catalogue yet."); updateDJPlaybackControls(); return; }
  makeQueue([current, ...alternatives], { type: "dj", label: "Vic-sound DJ" }); state.queueIndex = 1; state.djLastSuggestedId = alternatives[0].id;
  if (byId("djReply")) { byId("djReply").textContent = `Let's try something different: "${alternatives[0].title}".`; }
  loadSong(alternatives[0], true, { keepQueue: true }); updateDJPlaybackControls();
}

function playPreviousDJSong() {
  if (state.queueSource?.type !== "dj" || state.queueIndex <= 0) { notify("There is no previous DJ song yet."); return; }
  state.queueIndex -= 1; const entry = currentQueueEntry(); if (!entry) return;
  entry.repeatsLeft = entry.repeatTotal; loadSong(getSong(entry.id), true, { keepQueue: true }); updateDJPlaybackControls();
}

function openDJ() { ensureDJPlaybackControls(); byId("djOverlay")?.classList.add("open"); byId("djOverlay")?.setAttribute("aria-hidden", "false"); state.djOpen = true; }
function closeDJ() { stopVoice(); clearTimeout(state.djIntroTimer); byId("djOverlay")?.classList.remove("open"); byId("djOverlay")?.setAttribute("aria-hidden", "true"); state.djOpen = false; }

function speakDJIntro() { playDJNow(); }

function playDJNow() {
  openDJ();
  const picks = localDJPick("", 12);
  if (!picks.length) { if (byId("djReply")) byId("djReply").textContent = "Your music will appear here when the catalogue is available."; return; }
  if (byId("djReply")) byId("djReply").textContent = `Okay, I'm putting together a selection for you. Starting with "${picks[0].title}".`;
  playFromList(picks, 0, { type: "dj", label: "Vic-sound DJ" });
}

function setupVoice() { /* Text-only DJ input; voice is provided by the configured backend. */ }
function startVoice() { /* Microphone input is disabled. */ }
function stopVoice() { /* No browser speech or microphone session exists. */ }
function setEndTrackTimer() { clearPlaybackTimer(); state.timerMode = "end"; $$(".timer-options button").forEach(button => button.classList.remove("selected")); byId("endTrack")?.classList.add("selected"); byId("timerOff")?.classList.remove("selected"); closeTimer(); }
function offTimer() { clearPlaybackTimer(); state.timerMode = "off"; $$(".timer-options button").forEach(button => button.classList.remove("selected")); byId("endTrack")?.classList.remove("selected"); byId("timerOff")?.classList.add("selected"); closeTimer(); }

async function setNotifications(enabled) {
  if (!enabled) { state.notifications = false; localStorage.setItem(VIC_CONFIG.STORAGE.notifications, "false"); notify("Release notifications turned off."); return; }
  if (!("Notification" in window)) { if (byId("notificationSwitch")) byId("notificationSwitch").checked = false; notify("This browser does not support notifications."); return; }
  const permission = await Notification.requestPermission();
  state.notifications = permission === "granted"; localStorage.setItem(VIC_CONFIG.STORAGE.notifications, String(state.notifications));
  if (!state.notifications && byId("notificationSwitch")) { byId("notificationSwitch").checked = false; }
  notify(state.notifications ? "Release notifications enabled." : "Notification permission was not granted.");
}
function updateDots() { ["latestDot", "navDot", "headerDot"].forEach(id => { byId(id)?.classList.toggle("show", Boolean(state.newRelease)); }); }

/* =========================================================
   20. NAVIGATION, SEARCH, BACK
   ========================================================= */
function go(screen) {
  state.screen = screen;
  byId("homeScreen")?.classList.toggle("active", screen === "home");
  byId("favoritesScreen")?.classList.toggle("active", screen === "favorites");
  byId("latestScreen")?.classList.toggle("active", screen === "latest");
  $$(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.screen === screen));
  const searchToggle = byId("searchToggle"); if (searchToggle) searchToggle.style.visibility = screen === "home" ? "visible" : "hidden";
  if (screen === "latest") { state.newRelease = false; updateDots(); }
  renderHome(); renderFavorites(); renderLatest();
}

function openSearch() { if (state.screen !== "home") return; byId("searchPanel")?.classList.add("open"); byId("searchPanel")?.setAttribute("aria-hidden", "false"); setTimeout(() => byId("searchInput")?.focus(), 50); }
function closeSearch() { state.query = ""; if (byId("searchInput")) byId("searchInput").value = ""; byId("searchPanel")?.classList.remove("open"); byId("searchPanel")?.setAttribute("aria-hidden", "true"); renderHome(); }
function closePopups() { byId("notificationPopover")?.classList.add("hidden"); }

function back() {
  if (byId("vicCollectionView")?.classList.contains("open")) {
    byId("vicCollectionView").classList.remove("open");
    state.currentCollection = null;
    return;
  }
  if (state.modalOpen) { closeModal(); return; }
  if (byId("notificationPopover") && !byId("notificationPopover").classList.contains("hidden")) { closePopups(); return; }
  if (state.lyricsOpen) { closeLyrics(); return; }
  if (byId("timerSheet")?.classList.contains("open")) { closeTimer(); return; }
  if (byId("searchPanel")?.classList.contains("open")) { closeSearch(); return; }
  if (state.djOpen) { closeDJ(); return; }
  if (state.queueOpen) { closeQueue(); return; }
  if (state.player) { closePlayer(); return; }
  if (state.screen !== "home") { go("home"); return; }
  notify("Press back once more to exit Vic-sound.");
}

function setupBackNavigation() {
  let lastHomeBackAt = 0; const backTrap = { vicSound: true };
  history.replaceState(backTrap, "", location.href); history.pushState(backTrap, "", location.href);
  window.addEventListener("popstate", () => {
    const panelOpen = state.modalOpen || state.lyricsOpen || state.queueOpen || state.djOpen || state.player || byId("timerSheet")?.classList.contains("open") || byId("searchPanel")?.classList.contains("open") || (byId("notificationPopover") && !byId("notificationPopover").classList.contains("hidden")) || byId("vicCollectionView")?.classList.contains("open");
    if (panelOpen || state.screen !== "home") { history.pushState(backTrap, "", location.href); back(); lastHomeBackAt = 0; return; }
    const now = Date.now(); if (now - lastHomeBackAt <= 2200) { lastHomeBackAt = 0; return; }
    lastHomeBackAt = now; history.pushState(backTrap, "", location.href); notify("Press back once more to exit Vic-sound.");
  });
}

/* =========================================================
   21. EVENT LISTENERS
   ========================================================= */
function bindEvents() {
  $$(".nav-item").forEach(button => button.addEventListener("click", () => go(button.dataset.screen)));
  $(".app-icon")?.addEventListener("click",()=>go("home"));
  byId("searchToggle")?.addEventListener("click", openSearch);
  byId("searchClose")?.addEventListener("click", closeSearch);
  byId("searchInput")?.addEventListener("input", event => { state.query = event.target.value; renderHome(); });
  byId("categoryRow")?.addEventListener("click", event => { const button = event.target.closest("[data-category]"); if (!button) return; state.category = button.dataset.category; $$(".category").forEach(item => item.classList.toggle("active", item === button)); renderHome(); });
  byId("homeMusicList")?.addEventListener("click", event => { const favorite = event.target.closest("[data-fav]"); if (favorite) { toggleFavorite(favorite.dataset.fav); return; } const play = event.target.closest("[data-play]"); if (play) playSongById(play.dataset.play); });
  byId("favoriteGrid")?.addEventListener("click", event => { const open = event.target.closest("[data-collection-open]"); if (open) { openCollection(open.dataset.collectionOpen); return; } const menu = event.target.closest("[data-collection-menu]"); if (menu) collectionMenu(menu.dataset.collectionMenu); });
  byId("favoriteDjCover")?.addEventListener("click", openDJ);
  $(".favorite-dj-card")?.addEventListener("click", event => { if (event.target.closest("#favoriteDjPlay")) return; openDJ(); });
  byId("favoriteDjPlay")?.addEventListener("click", event => { event.stopPropagation(); playDJNow(); });
  byId("miniOpen")?.addEventListener("click", openPlayer);
  byId("miniPlay")?.addEventListener("click", toggle);
  byId("miniPrev")?.addEventListener("click", prev);
  byId("miniNext")?.addEventListener("click", next);
  setupPlayerSwipe();
  byId("playerBack")?.addEventListener("click", back);
  byId("playPause")?.addEventListener("click", toggle);
  byId("prev")?.addEventListener("click", prev);
  byId("next")?.addEventListener("click", next);
  byId("openQueueFromPlayer")?.addEventListener("click", openQueue);
  byId("playerFav")?.addEventListener("click", () => { const song = getCurrentSong(); if (song) toggleFavorite(song.id); });
  byId("shuffle")?.addEventListener("click", toggleShuffle);
  byId("repeat")?.addEventListener("click", cycleRepeat);
  byId("playerRepeatTop")?.addEventListener("click", cycleRepeat);
  byId("progress")?.addEventListener("input", event => { if (audio.duration) audio.currentTime = Number(event.target.value) / 100 * audio.duration; });
  byId("queueBack")?.addEventListener("click", back);
  byId("queueClose")?.addEventListener("click", closeQueue);
  byId("queueFav")?.addEventListener("click", () => { const song = getCurrentSong(); if (song) toggleFavorite(song.id); });
  byId("queueTimer")?.addEventListener("click", openTimer);
  byId("queueList")?.addEventListener("click", event => {
    const fav = event.target.closest("[data-fav]"); if (fav) { toggleFavorite(fav.dataset.fav); return; }
    const play = event.target.closest("[data-queue-play]"); if (play) { const index = state.queue.findIndex(item => songKey(item.id) === songKey(play.dataset.queuePlay)); if (index >= 0) { state.queueIndex = index; const entry = currentQueueEntry(); if (entry) entry.repeatsLeft = entry.repeatTotal; loadSong(getSong(play.dataset.queuePlay), true, { keepQueue: true }); } return; }
    const repeat = event.target.closest("[data-queue-repeat]"); if (repeat) { const now = Date.now(); const lastTap = Number(repeat.dataset.lastTap || 0); const index = Number(repeat.dataset.queueRepeat); const entry = state.queue[index]; if (now - lastTap <= 320) { clearTimeout(repeat._singleTapTimer); repeat.dataset.lastTap = "0"; if (entry && entry.repeatTotal < 10) setQueueRepeat(index, entry.repeatTotal + 1); } else { repeat.dataset.lastTap = String(now); repeat._singleTapTimer = setTimeout(() => { const current = state.queue[index]; if (current && current.repeatTotal > 1) setQueueRepeat(index, current.repeatTotal - 1); }, 330); } return; }
    const remove = event.target.closest("[data-queue-remove]"); if (remove) removeQueueSong(Number(remove.dataset.queueRemove));
  });
  const queueShuffleButton = $('[aria-label="Shuffle queue"]'); if (queueShuffleButton) { queueShuffleButton.id = "queueShuffle"; queueShuffleButton.addEventListener("click", toggleShuffle); }
  const queueRepeatButton = $('[aria-label="Repeat queue"]'); if (queueRepeatButton) { queueRepeatButton.id = "queueRepeat"; queueRepeatButton.addEventListener("click", cycleRepeat); }
  $$(".timer-options button").forEach(button => button.addEventListener("click", () => setTimer(Number(button.dataset.min))));
  byId("endTrack")?.addEventListener("click", setEndTrackTimer);
  byId("timerOff")?.addEventListener("click", offTimer);
  byId("lyricsButton")?.addEventListener("click", openLyrics);
  byId("lyricsSheet")?.addEventListener("click", event => { if (event.target === byId("lyricsSheet")) closeLyrics(); });
  byId("djBack")?.addEventListener("click", back);
  byId("djSend")?.addEventListener("click", () => { const input = byId("djInput"); const value = input?.value || ""; if (input) input.value = ""; command(value); });
  byId("djInput")?.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); byId("djSend")?.click(); } });

  byId("latestList")?.addEventListener("click", event => { const button = event.target.closest("[data-release-download]"); if (button) queueReleaseDownload(button.dataset.releaseDownload); });
  byId("latestBell")?.addEventListener("click", () => byId("notificationPopover")?.classList.toggle("hidden"));
  byId("headerBell")?.addEventListener("click", () => byId("notificationPopover")?.classList.toggle("hidden"));
  byId("notificationSwitch")?.addEventListener("change", event => setNotifications(event.target.checked));
  byId("cancelExit")?.addEventListener("click", closeModal);
  byId("confirmExit")?.addEventListener("click", () => { byId("exitModal")?.classList.add("hidden"); notify("You can now leave Vic-sound using your device controls."); });

  byId("lyricsPlayPause")?.addEventListener("click", toggle);
  byId("lyricsProgress")?.addEventListener("input", e => {
    if (audio.duration) {
      audio.currentTime = (e.target.value / 100) * audio.duration;
      syncLyrics();
    }
  });
}

/* =========================================================
   22. INITIALISE
   ========================================================= */
async function init() {
  getAnonymousId(); loadLocalData(); applyTestMusic(); setupVoice(); bindEvents();
  renderHome(); renderFavorites(); renderLatest(); updateDots(); updateModeButtons();
  await getDownloadedSongs(); updateOfflineCount(); applyDJProfile(); await loadDJProfile();
  if (state.songs.length) { makeQueue(state.songs, { type: "catalogue", label: "Your Music" }); setCurrentSong(state.songs[0]); }
  await connectBackend(); await loadSongs(); await loadReleases(); await loadMonetizationSettings();
  if (state.songs.length && !state.currentId) { makeQueue(state.songs, { type: "catalogue", label: "Your Music" }); setCurrentSong(state.songs[0]); }
  if (navigator.onLine) prepareOfflineMusic();
  if ("storage" in navigator && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  window.addEventListener("online", () => { loadSongs(); loadReleases(); loadDJProfile(); loadMonetizationSettings(); prepareOfflineMusic(); });
  window.addEventListener("offline", updateOfflineCount);
  setupBackNavigation();
}

window.VicSoundListener = {
  connectBackend, loadSongs, loadReleases, loadDJProfile, loadMonetizationSettings,
  applyMonetizationSettings, applyDJProfile, playSongById, playDJNow,
  toggleFavorite, openCollection, getState: () => state, testMode: VIC_TEST_MODE,
  clearTestCache: async () => { if ("caches" in window) await caches.delete(VIC_TEST_CONFIG.cacheName); state.downloaded = new Set([...state.downloaded].filter(id => !String(id).startsWith("vic-tst-"))); updateOfflineCount(); }
};


/* =========================================================
   23. VIC-SOUND CREATOR INTEGRATION + VERIFIED LISTENER FIXES
   Contract version: 1
   ========================================================= */
const VIC_CREATOR_CONTRACT = Object.freeze({
  version: 1,
  settingsEndpoint: "/api/dj-config",
  eventsEndpoint: "/api/analytics",
  djVoiceEndpoint: "/api/dj-voice",
  settings: ["ads.navigation.placement", "ads.navigation.width", "ads.navigation.height", "ads.navigation.enabled", "ads.download.enabled", "ads.listening.enabled", "ads.listening.interval", "ads.listening.songCount", "dj.voice.provider", "dj.voice.model", "dj.voice.voiceId", "dj.voice.endpoint", "catalogue", "lyrics", "releases"],
  analytics: { activeUser: "session_start", stream: "listened_60_seconds", download: "download_completed", repeat: "listened_60_seconds with is_repeat_stream=true" }
});

// Durable analytics queue. It records actual playback deltas, never audio.currentTime jumps.
const VIC_ANALYTICS_KEY = "vic-sound-analytics-v1";
const vicListenMeter = { songId: null, lastAudioTime: null, seconds: 0, sessionSent: false, lastFlush: 0 };
function readAnalytics() { return readJSON(VIC_ANALYTICS_KEY, { totals: { streams: 0, downloads: 0 }, pending: [] }); }
function saveAnalytics(data) { writeJSON(VIC_ANALYTICS_KEY, data); }
async function emitVicEvent(type, payload = {}) {
  const data = readAnalytics();
  data.pending.push({ event_id: makeId(), type, at: new Date().toISOString(), anonymous_id: state.anonymousId || getAnonymousId(), session_id: vicSessionId, payload });
  if (data.pending.length > 500) data.pending = data.pending.slice(-500);
  if (type === "listened_60_seconds") { data.totals.streams = (data.totals.streams || 0) + 1; data.totals.streamsBySong = data.totals.streamsBySong || {}; const songId = safe(payload.song_id); const previous = data.totals.streamsBySong[songId] || 0; data.totals.streamsBySong[songId] = previous + 1; payload.stream_number_for_song = previous + 1; payload.is_repeat_stream = previous > 0; }
  if (type === "download_completed") data.totals.downloads = (data.totals.downloads || 0) + 1;
  saveAnalytics(data);
  flushVicAnalytics();
}
const vicSessionId = makeId();
async function flushVicAnalytics() {
  if (!navigator.onLine || !VIC_CONFIG.SERVICES.baseUrl) return;
  const data = readAnalytics(); if (!data.pending.length || Date.now() - vicListenMeter.lastFlush < 4000) return;
  vicListenMeter.lastFlush = Date.now();
  const batch = data.pending.slice(0, 40);
  try {
    await serviceRequest(VIC_CREATOR_CONTRACT.eventsEndpoint, { method: "POST", body: JSON.stringify({ events: batch }) });
    const ids = new Set(batch.map(item => item.event_id));
    data.pending = data.pending.filter(item => !ids.has(item.event_id)); saveAnalytics(data);
  } catch (error) { /* Keep queued events for the next online attempt. */ }
}
function resetListenMeter(songId) { vicListenMeter.songId = songId == null ? null : songKey(songId); vicListenMeter.lastAudioTime = null; vicListenMeter.seconds = 0; }
function measureRealPlayback() {
  const song = getCurrentSong();
  if (!song || audio.paused || !Number.isFinite(audio.currentTime)) { vicListenMeter.lastAudioTime = null; return; }
  if (vicListenMeter.songId !== songKey(song.id)) resetListenMeter(song.id);
  const now = audio.currentTime;
  if (vicListenMeter.lastAudioTime !== null) {
    const delta = now - vicListenMeter.lastAudioTime;
    // Only count ordinary forward playback ticks. Seek jumps, buffering and reverse movement are ignored.
    if (delta > 0 && delta <= 2.25) vicListenMeter.seconds += delta;
    if (delta < 0 || delta > 2.25) { /* A seek is not listening time. */ }
  }
  vicListenMeter.lastAudioTime = now;
  while (vicListenMeter.seconds >= 60) {
    vicListenMeter.seconds -= 60;
    emitVicEvent("listened_60_seconds", { song_id: song.id, title: song.title, artist: song.artist, listening_seconds: 60, source: state.queueSource?.type || "catalogue" });
  }
}
function recordDownloadAnalytics(song) { if (song) emitVicEvent("download_completed", { song_id: song.id, title: song.title }); }

// Creator-controlled configuration is public display configuration only; private keys never enter this client.
function applyMonetizationSettings(settings = {}) {
  const root = settings.monetization || settings.ads || settings;
  const display = root.navigation || root.display || root;
  const placementRaw = String(display.placement || root.navigationPlacement || "bottom").toLowerCase();
  const placement = ["top", "bottom", "off"].includes(placementRaw) ? placementRaw : (placementRaw.endsWith("-top") ? "top" : "bottom");
  const heightNumber = Number.parseInt(display.height ?? display.bannerHeight ?? 54, 10);
  const widthNumber = Number.parseInt(display.width ?? display.maxWidth ?? 520, 10);
  const height = Math.max(40, Math.min(180, Number.isFinite(heightNumber) ? heightNumber : 54));
  const width = Math.max(180, Math.min(520, Number.isFinite(widthNumber) ? widthNumber : 520));
  state.monetization = {
    enabled: root.enabled === true || display.enabled === true,
    provider: safe(root.provider || display.provider || "none").toLowerCase(),
    format: safe(root.format || display.format || "banner").toLowerCase(),
    placement, bannerHeight: `${height}px`, maxWidth: `${width}px`, width, height,
    refreshSeconds: Math.max(0, Math.min(3600, Number(root.refreshSeconds ?? 0))),
    gap: safeCssLength(display.gap ?? root.gap, "0px"), borderRadius: safeCssLength(display.borderRadius ?? root.borderRadius, "12px"),
    download: root.download || settings.download || { enabled: false },
    listening: root.listening || settings.listening || { enabled: false }
  };
  const slot = byId("bottomAdPlacement");
  if (!slot) return state.monetization;
  document.body.classList.remove("has-ad");
  document.documentElement.style.setProperty("--ad-height", "0px");
  slot.hidden = true; slot.classList.remove("ad-inline", "ad-top", "ad-bottom");
  slot.style.cssText = "";
  if (placement === "top") {
    const screen = byId(state.screen === "favorites" ? "favoritesScreen" : state.screen === "latest" ? "latestScreen" : "homeScreen");
    if (screen) { screen.insertBefore(slot, screen.firstElementChild); }
    slot.classList.add("ad-inline", "ad-top");
    slot.style.position = "relative"; slot.style.width = `min(100%, ${width}px)`; slot.style.height = `${height}px`;
  } else {
    document.body.appendChild(slot); slot.classList.add("ad-bottom");
    slot.style.position = "fixed"; slot.style.left = "50%"; slot.style.bottom = "calc(var(--nav) + env(safe-area-inset-bottom))";
    slot.style.transform = "translateX(-50%)"; slot.style.width = `min(100%, ${width}px)`; slot.style.height = `${height}px`;
  }
  slot.style.maxWidth = `${width}px`; slot.style.margin = `${state.monetization.gap} auto`; slot.style.borderRadius = state.monetization.borderRadius;
  slot.dataset.provider = state.monetization.provider; slot.dataset.format = state.monetization.format; slot.dataset.configuredPlacement = placement;
  state.monetizationReady = true;
  if (!state.monetization.enabled || placement === "off" || !navigator.onLine) return state.monetization;
  const adapter = (window.VicSoundAdProviders || {})[state.monetization.provider];
  if (state.monetization.format === "banner" && adapter?.mountBanner) {
    Promise.resolve(adapter.mountBanner({ container: slot, settings: state.monetization })).then(result => {
      const filled = result === true || result?.filled === true;
      slot.hidden = !filled;
      if (filled && placement === "bottom") { document.documentElement.style.setProperty("--ad-height", `${height}px`); document.body.classList.add("has-ad"); }
    }).catch(() => { slot.hidden = true; });
  }
  return state.monetization;
}
async function loadMonetizationSettings() {
  let settings = VIC_CONFIG.MONETIZATION;
  if (VIC_CONFIG.SERVICES.baseUrl) {
    try {
      const config = await serviceRequest(VIC_CREATOR_CONTRACT.settingsEndpoint);
      state.creatorConfiguration = config || null;
      if (config?.dj) applyDJProfile(config.dj.profile || config.dj);
      settings = config?.monetization || config?.ads || config || settings;
    } catch (error) {
      try { settings = await serviceRequest(VIC_CONFIG.SERVICES.monetization); } catch {}
    }
  }
  applyMonetizationSettings(settings || VIC_CONFIG.MONETIZATION);
  return state.monetization;
}

// Collection actions are separate and explicit: add never removes existing songs; remove has its own checklist.
function createCollection() {
  askText("Create a collection", "Collection name", "", name => {
    if (state.collections.some(item => item.name.trim().toLowerCase() === name.toLowerCase())) { notify("A collection with that name already exists."); return; }
    state.collections.push({ id: makeId(), name, songs: [] }); saveCollections(); closeModal(); notify(`"${name}" created.`);
  });
}
function collectionMenu(id) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(id)); if (!collection) return;
  openModal({ title: collection.name, body: `<p class="vic-modal-note">Manage this collection.</p>`, buttons: [
    { label: "Cancel" },
    { label: "Add songs", action: () => openAddSongs(collection.id) },
    { label: "Remove songs", action: () => openRemoveSongs(collection.id) },
    { label: "Rename", action: () => askText("Rename collection", "New collection name", collection.name, name => { collection.name = name; saveCollections(); closeModal(); notify("Collection renamed."); }) },
    { label: "Delete collection", danger: true, action: () => confirmDeleteCollection(collection.id) }
  ] });
}
function confirmDeleteCollection(id) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(id)); if (!collection) return;
  openModal({ title: "Delete collection?", body: `<p>Delete <b>${escapeHTML(collection.name)}</b>? This only removes the collection. Your downloaded music and songs will remain safe.</p>`, buttons: [
    { label: "Keep collection" },
    { label: "Delete", danger: true, action: () => { state.collections = state.collections.filter(item => songKey(item.id) !== songKey(id)); if (songKey(state.currentCollection) === songKey(id)) { byId("vicCollectionView")?.classList.remove("open"); state.currentCollection = null; } saveCollections(); notify("Collection deleted. Your music is safe."); } }
  ] });
}
function renderFavorites() {
  const box = byId("favoriteGrid"); if (!box) return;
  const count = byId("favoriteCount"); if (count) count.textContent = `${state.collections.length} collection${state.collections.length === 1 ? "" : "s"}`;
  const emptyCover = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="18" fill="#04130f"/><circle cx="80" cy="80" r="53" fill="none" stroke="#00f5a0" stroke-width="3"/><text x="80" y="100" text-anchor="middle" font-size="58" fill="#00f5a0">♫</text></svg>');
  if (!state.collections.length) { box.innerHTML = `<div class="empty-state"><b>No collections yet</b><span>Create a collection with the button above, then add songs.</span></div>`; return; }
  box.innerHTML = state.collections.map(collection => {
    const firstSong = collectionSongs(collection.id)[0];
    return `<article class="collection-card"><button class="collection-open" data-collection-open="${escapeHTML(collection.id)}" aria-label="Open ${escapeHTML(collection.name)}"><img src="${escapeHTML(firstSong?.cover || emptyCover)}" alt=""><div class="collection-card-info"><b>${escapeHTML(collection.name)}</b><small>${collection.songs.length} song${collection.songs.length === 1 ? "" : "s"}</small></div></button><button class="collection-card-more" data-collection-menu="${escapeHTML(collection.id)}" aria-label="Collection options">⋮</button></article>`;
  }).join("");
}
function openAddSongs(collectionId) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(collectionId)); if (!collection) return;
  const candidates = state.songs.filter(song => song.audio);
  const body = `<p class="vic-modal-note">Choose songs to add. Existing songs will stay in the collection.</p><div class="vic-collection-track-list">${candidates.map(song => `<label class="vic-track-choice"><input type="checkbox" value="${escapeHTML(song.id)}" ${collectionContains(collection, song.id) ? "disabled checked" : ""}><img src="${escapeHTML(song.cover || "")}" alt=""><span><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}${collectionContains(collection, song.id) ? " · Already added" : ""}</small></span></label>`).join("")}</div>`;
  openModal({ title: `Add songs to ${collection.name}`, body, buttons: [ { label: "Cancel" }, { label: "Add selected", action: () => {
    const selected = $$(".vic-collection-track-list input:checked:not(:disabled)").map(input => songKey(input.value));
    collection.songs = [...new Set([...collection.songs.map(songKey), ...selected])]; saveCollections(); closeModal(); notify(selected.length ? `${selected.length} song${selected.length === 1 ? "" : "s"} added.` : "No new songs selected.");
  } } ] });
}
function openRemoveSongs(collectionId) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(collectionId)); if (!collection) return;
  const songs = collectionSongs(collectionId);
  if (!songs.length) { notify("This collection is already empty."); return; }
  const body = `<p class="vic-modal-note">Select the songs you want to remove. Your original music files will not be deleted.</p><div class="vic-collection-track-list">${songs.map(song => `<label class="vic-track-choice"><input type="checkbox" value="${escapeHTML(song.id)}"><img src="${escapeHTML(song.cover || "")}" alt=""><span><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}</small></span></label>`).join("")}</div>`;
  openModal({ title: `Remove songs from ${collection.name}`, body, buttons: [ { label: "Cancel" }, { label: "Remove selected", danger: true, action: () => {
    const remove = new Set($$(".vic-collection-track-list input:checked").map(input => songKey(input.value)));
    collection.songs = collection.songs.filter(id => !remove.has(songKey(id))); saveCollections(); closeModal();
    if (state.currentCollection && songKey(state.currentCollection) === songKey(collectionId)) openCollection(collectionId);
    notify(remove.size ? `${remove.size} song${remove.size === 1 ? "" : "s"} removed from collection.` : "No songs selected.");
  } } ] });
}
function openCollection(id) {
  const collection = state.collections.find(item => songKey(item.id) === songKey(id)); if (!collection) return;
  state.currentCollection = collection.id;
  let view = byId("vicCollectionView");
  if (!view) {
    view = document.createElement("section"); view.id = "vicCollectionView";
    view.innerHTML = `<div class="vic-col-header"><button class="back-button" id="vicColBack" aria-label="Back">‹</button><h2 id="vicColTitle">Collection</h2><button id="vicColMenu" aria-label="Collection options">⋮</button></div><div class="vic-col-hero"><img id="vicColCover" src="" alt=""></div><div class="vic-col-tracks" id="vicColTracks"></div>`;
    document.body.appendChild(view);
    byId("vicColBack").addEventListener("click", () => { view.classList.remove("open"); state.currentCollection = null; });
    byId("vicColMenu").addEventListener("click", () => { if (state.currentCollection) collectionMenu(state.currentCollection); });
    view.addEventListener("click", event => {
      const fav = event.target.closest("[data-vic-track-fav]");
      if (fav) { event.stopPropagation(); const current = state.collections.find(item => songKey(item.id) === songKey(state.currentCollection)); if (!current) return; current.songs = current.songs.filter(songId => songKey(songId) !== songKey(fav.dataset.vicTrackFav)); saveCollections(); openCollection(current.id); return; }
      const row = event.target.closest(".vic-track-item"); if (!row) return;
      const current = state.collections.find(item => songKey(item.id) === songKey(state.currentCollection)); if (!current) return;
      const list = collectionSongs(current.id); const index = list.findIndex(song => songKey(song.id) === songKey(row.dataset.songId));
      if (index >= 0) playFromList(list, index, { type: "collection", id: current.id, label: current.name });
    });
  }
  const songs = collectionSongs(id); byId("vicColTitle").textContent = collection.name;
  const hero = byId("vicColCover"); hero.src = songs[0]?.cover || VIC_DEFAULT_COVER; hero.classList.toggle("vinyl-fallback", !songs[0]?.cover); hero.classList.toggle("is-playing", Boolean(!songs[0]?.cover && state.playing && songKey(state.currentId) === songKey(songs[0]?.id)));
  byId("vicColTracks").innerHTML = songs.length ? songs.map(song => `<div class="vic-track-item" data-song-id="${escapeHTML(song.id)}"><img class="${!song.cover ? "vinyl-fallback" : ""} ${!song.cover && state.playing && songKey(state.currentId) === songKey(song.id) ? "is-playing" : ""}" src="${escapeHTML(song.cover || VIC_DEFAULT_COVER)}" alt=""><div class="vic-track-info"><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}</small></div><button class="vic-track-fav active" data-vic-track-fav="${escapeHTML(song.id)}" aria-label="Remove from collection">−</button></div>`).join("") : `<p class="empty-state">This collection is empty. Open its menu to add songs.</p>`;
  view.classList.add("open"); view.setAttribute("aria-hidden", "false");
}

// Lyrics sheet: exact empty-state wording, no transport controls for songs without lyrics.
function updateLyrics() {
  const song = getCurrentSong(); if (!song) return;
  byId("lyricsCover").src = song.cover || VIC_DEFAULT_COVER; byId("lyricsCover").classList.toggle("vinyl-fallback",!song.cover); byId("lyricsCover").classList.toggle("is-playing",Boolean(state.playing&&!song.cover)); byId("lyricsTitle").textContent = song.title; byId("lyricsArtist").textContent = song.artist;
  const box = byId("lyricsContent"), controls = byId("lyricsBottomControls"); if (!box) return;
  const hasLyrics = Boolean(song.lyrics && song.lyrics.trim());
  if (controls) controls.hidden = !hasLyrics;
  if (!hasLyrics) { box.textContent = "No lyrics yet for this song"; return; }
  if (Array.isArray(song.lyrics_timed) && song.lyrics_timed.length) box.innerHTML = song.lyrics_timed.map((line, index) => `<p class="lyric-line type-${escapeHTML(line.type || "main")}" data-lyric-time="${Math.max(0, Number(line.time) || 0)}" data-lyric-index="${index}">${escapeHTML(line.text)}</p>`).join("");
  else box.innerHTML = song.lyrics.split(/\n+/).map(line => `<p>${escapeHTML(line)}</p>`).join("");
  syncLyrics();
}
function syncLyrics() {
  if (!state.lyricsOpen) return;
  const progress = byId("lyricsProgress");
  if (audio.duration) {
    if (progress && document.activeElement !== progress) progress.value = String(audio.currentTime / audio.duration * 100);
    if (byId("lyricsCurrentTime")) byId("lyricsCurrentTime").textContent = formatTime(audio.currentTime);
    if (byId("lyricsRemainingTime")) byId("lyricsRemainingTime").textContent = `-${formatTime(audio.duration - audio.currentTime)}`;
  }
  const lines = $$('[data-lyric-time]'); if (!lines.length) return;
  let active = -1; lines.forEach((line, index) => { if (audio.currentTime >= Number(line.dataset.lyricTime)) active = index; });
  lines.forEach((line, index) => { line.classList.toggle("current", index === active); line.classList.toggle("past", index < active); line.classList.toggle("upcoming", index > active); });
  if (active >= 0 && !boxManualScroll) lines[active]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
let boxManualScroll = false;
function openLyrics() { state.lyricsOpen = true; updateLyrics(); byId("lyricsSheet")?.classList.add("open"); byId("lyricsSheet")?.setAttribute("aria-hidden", "false"); }
function closeLyrics() { byId("lyricsSheet")?.classList.remove("open"); byId("lyricsSheet")?.setAttribute("aria-hidden", "true"); state.lyricsOpen = false; }


// UK voice consistency comes from a backend TTS provider configured in Creator Catalog.
// No device-native voice fallback: device voices vary from phone to phone.
let vicDJVoiceAudio = null;
let vicDJResumeState = null;
async function speakDJText(text) {
  const phrase = safe(text).trim(); if (!phrase) return false;
  if (!VIC_CONFIG.SERVICES.baseUrl || !navigator.onLine) { if (byId("djReply")) byId("djReply").textContent = phrase; return false; }
  const wasPlaying = !audio.paused; const position = audio.currentTime; const songId = state.currentId;
  if (wasPlaying) pause();
  vicDJResumeState = { wasPlaying, position, songId };
  try {
    const result = await serviceRequest(VIC_CREATOR_CONTRACT.djVoiceEndpoint, { method: "POST", body: JSON.stringify({ text: phrase, voice_profile: "creator-configured" }) });
    const audioUrl = result?.audio_url || result?.url;
    if (!audioUrl) throw new Error("Voice service did not return audio.");
    if (vicDJVoiceAudio) { vicDJVoiceAudio.pause(); vicDJVoiceAudio.src = ""; }
    vicDJVoiceAudio = new Audio(audioUrl);
    if (byId("djReply")) byId("djReply").textContent = phrase;
    byId("djCoverLarge")?.classList.add("is-active");
    await new Promise((resolve, reject) => {
      vicDJVoiceAudio.onended = resolve;
      vicDJVoiceAudio.onpause = resolve;
      vicDJVoiceAudio.onerror = () => reject(new Error("DJ voice playback failed."));
      vicDJVoiceAudio.play().catch(reject);
    });
    byId("djCoverLarge")?.classList.remove("is-active");
    return true;
  } catch (error) {
    byId("djCoverLarge")?.classList.remove("is-active");
    vicDJResumeState = null;
    if (byId("djReply")) byId("djReply").textContent = phrase;
    if (wasPlaying && songId === state.currentId) { audio.currentTime = position; start(); }
    return false;
  }
}
function resumeAfterDJVoice() {
  byId("djCoverLarge")?.classList.remove("is-active");
  const saved = vicDJResumeState; vicDJResumeState = null;
  if (saved?.wasPlaying && saved.songId === state.currentId) { if (Number.isFinite(saved.position)) audio.currentTime = saved.position; start(); }
}
function speakDJIntro() { playDJNow(); }
function setupVoice() { /* Text-only DJ input by design. */ }
function startVoice() { /* Microphone input is intentionally disabled. */ }
function stopVoice() { if (vicDJVoiceAudio) { vicDJVoiceAudio.pause(); } resumeAfterDJVoice(); }

// Keep playback UI state in sync and accumulate only actual forward-playing time.
audio.addEventListener("play", () => { if (vicListenMeter.songId !== songKey(state.currentId)) resetListenMeter(state.currentId); else vicListenMeter.lastAudioTime = null; });
audio.addEventListener("pause", () => { vicListenMeter.lastAudioTime = null; });
audio.addEventListener("seeking", () => { vicListenMeter.lastAudioTime = null; });
audio.addEventListener("seeked", () => { vicListenMeter.lastAudioTime = audio.paused ? null : audio.currentTime; syncLyrics(); updatePlayer(); });
window.addEventListener("online", flushVicAnalytics);

// Creator-configurable data can be delivered as a single public configuration document.
async function loadCreatorConfiguration() {
  if (!VIC_CONFIG.SERVICES.baseUrl) return null;
  try {
    const config = await serviceRequest(VIC_CREATOR_CONTRACT.settingsEndpoint);
    if (config?.monetization || config?.ads) applyMonetizationSettings(config.monetization || config.ads);
    if (config?.dj) applyDJProfile(config.dj.profile || config.dj);
    state.creatorConfiguration = config; return config;
  } catch (error) { return null; }
}

// DJ response: speak first (when the configured backend voice is available), then start its selected music.
const vicLocalDJCommand = command;
command = async function(text) {
  const value = safe(text).trim(); if (!value || state.djBusy) return;
  state.djBusy = true; if (byId("djSend")) byId("djSend").disabled = true;
  try {
    let result = null;
    if (navigator.onLine && VIC_CONFIG.SERVICES.baseUrl) { try { result = await requestOnlineDJ(value); state.djOnline = true; } catch { /* offline rules below */ } }
    if (!result) { state.djOnline = false; result = localDJReply(value); }
    const message = result.message || "I've found something for you.";
    if (byId("djReply")) byId("djReply").textContent = `You: ${value}\n${message}`;
    if (state.djOnline) await speakDJText(message);
    if (Array.isArray(result.songs) && result.songs.length) {
      const songs = result.songs.map(item => typeof item === "object" ? getSong(item.id) || normaliseSong(item) : getSong(item)).filter(Boolean);
      if (songs.length) { vicDJResumeState = null; playFromList(songs, 0, { type: "dj", label: "Vic-sound DJ" }); state.djLastSuggestedId = songs[0].id; }
      else resumeAfterDJVoice();
    } else resumeAfterDJVoice();
  } finally { state.djBusy = false; if (byId("djSend")) byId("djSend").disabled = false; }
};

// Reposition the single navigation ad slot when the active screen changes.
const vicOriginalGo = go;
go = function(screen) { vicOriginalGo(screen); if (state.monetization?.placement === "top") applyMonetizationSettings(state.monetization); };

// Extend public integration surface for Creator Catalog and backend testing.
window.VicSoundListener = Object.assign(window.VicSoundListener || {}, {
  contract: VIC_CREATOR_CONTRACT,
  loadCreatorConfiguration,
  emitAnalyticsEvent: emitVicEvent,
  getAnalyticsSnapshot: () => readAnalytics(),
  speakDJText,
  createCollection,
  openAddSongs,
  openRemoveSongs,
  confirmDeleteCollection
});

// UI event additions; originals remain intact.
byId("createCollectionButton")?.addEventListener("click", createCollection);
byId("lyricsBack")?.addEventListener("click", closeLyrics);
byId("lyricsContent")?.addEventListener("pointerdown", () => { boxManualScroll = true; }, { passive: true });
byId("lyricsContent")?.addEventListener("pointerup", () => { setTimeout(() => { boxManualScroll = false; syncLyrics(); }, 1800); }, { passive: true });
byId("lyricsPlayPause")?.addEventListener("click", toggle);
byId("lyricsProgress")?.addEventListener("input", event => { if (audio.duration) audio.currentTime = Number(event.target.value) / 100 * audio.duration; });

const vicOriginalInsertDownloadedSong = insertDownloadedSong;
insertDownloadedSong = function(song) { vicOriginalInsertDownloadedSong(song); recordDownloadAnalytics(song); };

if (!vicListenMeter.sessionSent) { vicListenMeter.sessionSent = true; emitVicEvent("session_start", { app_version: "listener-contract-1", screen: state.screen }); }

/* =========================================================
   24. ORDERED, PAUSABLE RELEASE DOWNLOADS
   ========================================================= */
const vicDownloadTasks = new Map();
const vicDownloadControllers = new Map();

function releaseSongsFor(release) {
  const ids = Array.isArray(release.tracks) ? release.tracks : [];

  const linkedSongs = ids
    .map(id => getSong(typeof id === "object" ? id.id : id))
    .filter(Boolean);

  const songs = linkedSongs.length
    ? linkedSongs
    : state.songs.filter(song =>
        songKey(song.release_id) === songKey(release.id)
      );

  return songs.sort((a, b) =>
    (Number(a.disc_number) || 1) - (Number(b.disc_number) || 1) ||
    (Number(a.track_number) || 0) - (Number(b.track_number) || 0)
  );
}

function renderLatest() {
  const box = byId("latestList"); if (!box) return;
  let releases = [...state.releases];
  if (VIC_TEST_MODE) {
    if (!releases.some(item => songKey(item.id) === VIC_TEST_RELEASE_ID)) releases.push(VIC_TEST_RELEASE);
  }
  const completedReleaseIds = new Set(readJSON("vic-sound-downloaded-releases-v1", [] ).map(songKey));
  releases = releases.filter(release => !completedReleaseIds.has(songKey(release.id)));
  releases.sort((a,b) => new Date(b.release_date || b.created_at || 0) - new Date(a.release_date || a.created_at || 0));
  if (!releases.length) { box.innerHTML = `<div class="empty-state"><b>No new releases yet</b><span>New music will appear here.</span></div>`; return; }
  box.innerHTML = releases.map(release => {
    const task = vicDownloadTasks.get(songKey(release.id));
    const tracks = releaseSongsFor(release);
    const trackCount = Number(release.song_count || release.track_count || (Array.isArray(release.tracks) ? release.tracks.length : tracks.length)) || 0;
    const knownSizes = tracks.map(song => Number(song.file_size || song.size_bytes || song.filesize || 0)).filter(value => value > 0);
    const totalSize = knownSizes.length === tracks.length && tracks.length ? knownSizes.reduce((a,b) => a+b,0) : 0;
    let action;
    if (task?.status === "complete") action = `<span class="release-action" aria-label="Download complete">✓ Completed</span>`;
    else if (task?.status === "downloading") action = `<button class="release-action" data-release-download="${escapeHTML(release.id)}">Ⅱ Pause</button><small class="download-progress-label">${task.percent || 0}% · ${escapeHTML(task.currentTitle || "Preparing music")}</small>`;
    else if (task?.status === "queued") action = `<button class="release-action" data-release-download="${escapeHTML(release.id)}">Ⅱ Pause queue</button><small class="download-progress-label">Waiting in download order</small>`;
    else if (task?.status === "paused") action = `<button class="release-action" data-release-download="${escapeHTML(release.id)}">▶ Resume</button><small class="download-progress-label">Paused · ${task.percent || 0}%</small>`;
    else if (task?.status === "failed") action = `<button class="release-action" data-release-download="${escapeHTML(release.id)}">↻ Retry</button><small class="download-progress-label">Download stopped. Try again.</small>`;
    else action = `<button class="release-action" data-release-download="${escapeHTML(release.id)}">⇩ Download</button>`;
    const type = trackCount > 1 ? `EP · ${trackCount} tracks` : "Single";
    return `<article class="release-card"><img class="release-cover" src="${escapeHTML(release.cover_url || release.cover || VIC_DEFAULT_COVER)}" alt=""><div class="release-info"><h3>${escapeHTML(release.title || "Untitled release")}</h3><p>${type}</p><p>▣ ${escapeHTML(release.release_date || "")}</p>${totalSize ? `<p>${formatDataSize(totalSize)}</p>` : ""}${action}</div><span style="color:var(--muted)">›</span></article>`;
  }).join("");
}
async function requestVerifiedReward(release) {
  const downloadSettings = state.monetization.download || {};
  if (downloadSettings.enabled !== true) return true;
  const providerName = safe(downloadSettings.provider || state.monetization.provider || "none").toLowerCase();
  const adapter = (window.VicSoundAdProviders || {})[providerName];
  if (!adapter?.showRewarded) return false;
  try {
    const reward = await adapter.showRewarded({ release, purpose: "download" });
    return Boolean(reward?.verified === true && reward?.eventId);
  } catch { return false; }
}
function queueReleaseDownload(id) {
  const key = songKey(id); const existing = vicDownloadTasks.get(key);
  if (existing?.status === "failed" && existing.authorized) { existing.status = "queued"; renderLatest(); processDownloadQueue(); return; }
  if (existing?.status === "downloading" || existing?.status === "queued") { existing.status = "paused"; vicDownloadControllers.get(key)?.abort(); renderLatest(); return; }
  if (existing?.status === "paused") { existing.status = "queued"; renderLatest(); processDownloadQueue(); return; }
  if (existing?.status === "complete") return;
  const release = key === VIC_TEST_RELEASE_ID ? VIC_TEST_RELEASE : key === VIC_TEST_RELEASE_WILLIAMS_ID ? VIC_TEST_RELEASE_WILLIAMS : state.releases.find(item => songKey(item.id) === key);
  if (!release) return;
  const songs = releaseSongsFor(release);
  if (!songs.length) { notify("This release has no playable audio files yet."); return; }
  const begin = () => {
    vicDownloadTasks.set(key, { release, songs, index: 0, status: "queued", authorized: true, percent: 0, bytes: 0, totalBytes: 0, currentTitle: "" });
    renderLatest(); processDownloadQueue();
  };
  if (state.monetization.download?.enabled === true) {
    openModal({ title: "Unlock this download", body: `<p>Watch a rewarded advertisement to unlock ${escapeHTML(release.title)}.</p>`, buttons: [
      { label: "Not now" },
      { label: "Watch Ad", action: async () => {
        const verified = await requestVerifiedReward(release);
        if (verified) { notify("Successful"); begin(); }
        else notify("Unsuccessful");
      } }
    ] });
  } else begin();
}
async function processDownloadQueue() {
  if (state.isDownloading) return;
  state.isDownloading = true;
  try {
    for (const [releaseKey, task] of vicDownloadTasks) {
      if (task.status !== "queued") continue;
      task.status = "downloading"; renderLatest();
      while (task.index < task.songs.length && task.status === "downloading") {
        const song = task.songs[task.index];
        if (!song?.audio) { task.status = "failed"; break; }
        const controller = new AbortController(); vicDownloadControllers.set(releaseKey, controller); task.currentTitle = song.title;
        try {
          await downloadTrackStream(song, (received, total) => {
            task.bytes = received; task.totalBytes = total || task.totalBytes;
            const completedBefore = task.index / task.songs.length * 100;
            const currentShare = task.totalBytes > 0 ? (received / task.totalBytes) / task.songs.length * 100 : 0;
            task.percent = Math.min(99, Math.round(completedBefore + currentShare)); renderLatest();
          }, controller.signal);
          state.downloaded.add(songKey(song.id)); insertDownloadedSong(song); saveLocalData(); renderHome(); updateOfflineCount();
          task.index += 1; task.percent = Math.round(task.index / task.songs.length * 100); renderLatest();
        } catch (error) {
          if (task.status === "paused" || controller.signal.aborted) break;
          task.status = "failed"; console.warn("Release download failed", song.title, error); break;
        } finally { vicDownloadControllers.delete(releaseKey); }
      }
      if (task.status === "downloading" && task.index >= task.songs.length) {
        task.status = "complete"; task.percent = 100; task.completedAt = Date.now();
        const doneIds = readJSON("vic-sound-downloaded-releases-v1", []); if (!doneIds.map(songKey).includes(songKey(releaseKey))) { doneIds.push(songKey(releaseKey)); writeJSON("vic-sound-downloaded-releases-v1", doneIds); }
      }
      if (task.status === "downloading") task.status = "paused";
      renderLatest();
    }
  } finally { state.isDownloading = false; if ([...vicDownloadTasks.values()].some(task => task.status === "queued")) queueMicrotask(processDownloadQueue); }
}

// One listening interstitial at a time, driven by Creator's time/song-count policy.
let vicListeningAdBusy = false;
let vicListeningAdSeconds = 0;
let vicListeningAdSongs = 0;
let vicLastListeningAdSong = null;
let vicListeningAdRetryAfter = 0;
async function maybeShowListeningAd(delta) {
  const cfg = state.monetization.listening || {};
  if (!cfg.enabled || !navigator.onLine || vicListeningAdBusy || !state.playing || Date.now() < vicListeningAdRetryAfter) return;
  const mode = String(cfg.interval_mode || cfg.mode || "disabled");
  if (mode === "time") vicListeningAdSeconds += Math.max(0, delta);
  if (mode === "songs" && state.currentId !== vicLastListeningAdSong) { vicListeningAdSongs += 1; vicLastListeningAdSong = state.currentId; }
  const due = mode === "time" ? vicListeningAdSeconds >= Math.max(10, Number(cfg.interval_seconds || 0)) : mode === "songs" ? vicListeningAdSongs >= Math.max(1, Number(cfg.song_count || 0)) : false;
  if (!due) return;
  const provider = safe(cfg.provider || state.monetization.provider).toLowerCase(); const adapter = (window.VicSoundAdProviders || {})[provider];
  if (!adapter?.showInterstitial) return;
  vicListeningAdBusy = true; const wasPlaying = !audio.paused; const position = audio.currentTime; const songId = state.currentId; pause();
  try { const result = await adapter.showInterstitial({ reason: "listening_interval" }); if (result?.shown === true || result?.completed === true) { vicListeningAdSeconds = 0; vicListeningAdSongs = 0; vicListeningAdRetryAfter = 0; } else vicListeningAdRetryAfter = Date.now() + 30000; }
  catch { vicListeningAdRetryAfter = Date.now() + 30000; }
  finally { vicListeningAdBusy = false; if (wasPlaying && songId === state.currentId) { audio.currentTime = position; start(); } }
}
const vicBaseMeasurePlayback = measureRealPlayback;
measureRealPlayback = function() {
  const previousAudioTime = vicListenMeter.lastAudioTime;
  const currentAudioTime = audio.currentTime;
  vicBaseMeasurePlayback();
  const delta = previousAudioTime !== null && Number.isFinite(currentAudioTime) ? currentAudioTime - previousAudioTime : 0;
  if (delta > 0 && delta <= 120) maybeShowListeningAd(delta);
};
audio.addEventListener("timeupdate", measureRealPlayback);


// Swipe down from the sheet handle/header to dismiss lyrics; manual scrolling remains available.
let vicLyricsSwipeStart = null;
const lyricsSheetElement = byId("lyricsSheet");
[byId("lyricsHandle"), byId("lyricsHeaderControls")].forEach(element => {
  element?.addEventListener("pointerdown", event => { vicLyricsSwipeStart = { y: event.clientY, id: event.pointerId }; }, { passive: true });
  element?.addEventListener("pointerup", event => { if (!vicLyricsSwipeStart || event.pointerId !== vicLyricsSwipeStart.id) return; const delta = event.clientY - vicLyricsSwipeStart.y; vicLyricsSwipeStart = null; if (delta > 70) closeLyrics(); }, { passive: true });
  element?.addEventListener("pointercancel", () => { vicLyricsSwipeStart = null; }, { passive: true });
});



/* ===== Approved reliability layer ===== */
const VIC_HOME_DONE_KEY = "vic-sound-home-complete-toast-v2";
let vicHomePaused = false;
let vicHomeBusy = false;
let vicHomeError = false;
let vicHomeController = null;
let vicHomeCelebrationShown = "";
let vicHomeProgressTimer = null;
const vicAdRewardEvents = new Set();

function vicExpectedSize(song) {
  const n = Number(song?.file_size || song?.size_bytes || song?.filesize || song?.content_length || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function vicAudioSignature(bytes, type="") {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const ascii = (a,z) => String.fromCharCode(...b.slice(a,z));
  const mime = String(type).toLowerCase();
  if (b.length < 12) return false;
  return ascii(0,3)==="ID3" || (b[0]===0xff && (b[1]&0xe0)===0xe0) || ascii(0,4)==="OggS" || (ascii(0,4)==="RIFF" && ascii(8,12)==="WAVE") || ascii(4,8)==="ftyp" || ascii(0,4)==="fLaC" || (b[0]===0x1a && b[1]===0x45 && b[2]===0xdf && b[3]===0xa3);
}
async function vicVerifyChecksum(blob,song){
  const expected=String(song?.sha256||"").trim().toLowerCase();if(!expected)return true;
  if(!globalThis.crypto?.subtle)throw new Error("This browser cannot verify the catalogue checksum.");
  const digest=await globalThis.crypto.subtle.digest("SHA-256",await blob.arrayBuffer());
  const actual=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,"0")).join("");
  if(actual!==expected)throw new Error("Audio checksum verification failed.");return true;
}
async function vicReadDownloadRecord(db,id) {
  return new Promise(resolve=>{const tx=db.transaction("downloads","readonly");const req=tx.objectStore("downloads").get(id);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>resolve(null);});
}
async function vicReadChunks(db,id) {
  return new Promise(resolve=>{const tx=db.transaction("chunks","readonly");const req=tx.objectStore("chunks").getAll(IDBKeyRange.bound([id,0],[id,Infinity]));req.onsuccess=()=>resolve((req.result||[]).sort((a,b)=>a.index-b.index).map(x=>x.data));req.onerror=()=>resolve([]);});
}
async function vicClearPartial(db,id) {
  await new Promise((resolve,reject)=>{const tx=db.transaction(["downloads","chunks"],"readwrite");tx.objectStore("downloads").delete(id);tx.objectStore("chunks").delete(IDBKeyRange.bound([id,0],[id,Infinity]));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
}
async function downloadTrackStream(song,onProgress,signal) {
  if (!song?.audio) throw new Error("Audio file is missing.");
  const cache=await getMusicCache(song); const url=new URL(song.audio,location.href).href;
  const existing=await cache.match(url);
  if(existing){
    try{const oldBlob=await existing.blob();const expectedOld=vicExpectedSize(song);const sig=new Uint8Array(await oldBlob.slice(0,32).arrayBuffer());
      if((expectedOld?oldBlob.size===expectedOld:existing.headers.get("X-Vic-Verified")==="1")&&vicAudioSignature(sig,oldBlob.type)){await vicVerifyChecksum(oldBlob,song);return true;}
    }catch{}
    await cache.delete(url);
  }
  const db=await dbPromise; let record=await vicReadDownloadRecord(db,song.id);
  let chunks=record ? await vicReadChunks(db,song.id) : [];
  let start=record?.bytes||0; let expected=vicExpectedSize(song)||record?.totalBytes||0;
  if (start && chunks.reduce((sum,c)=>sum+(c?.byteLength||c?.length||0),0)!==start) { await vicClearPartial(db,song.id); chunks=[]; start=0; record=null; }
  let response;
  try {
    response=await fetch(url,{headers:start?{Range:`bytes=${start}-`}:{},signal,cache:"no-store"});
    if (start) {
      const range=response.headers.get("content-range")||"";
      const match=range.match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
      if (response.status!==206 || !match || Number(match[1])!==start) {
        await vicClearPartial(db,song.id); chunks=[]; start=0;
        if (signal?.aborted) throw new DOMException("Download paused","AbortError");
        response=await fetch(url,{signal,cache:"no-store"});
      } else {
        const rangeTotal=Number(match[3]);
        if(vicExpectedSize(song)&&rangeTotal!==vicExpectedSize(song))throw new Error("Server file size does not match Creator catalogue metadata.");
        expected=rangeTotal;
      }
    }
    if (!response.ok) throw new Error(`Server returned ${response.status}.`);
    if (response.status===206 && !start) {
      const range=response.headers.get("content-range")||""; const match=range.match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
      if (!match || Number(match[1])!==0) throw new Error("The server returned an invalid partial file.");
      if(vicExpectedSize(song)&&Number(match[3])!==vicExpectedSize(song))throw new Error("Server file size does not match Creator catalogue metadata.");
      expected=Number(match[3]);
    }
    const contentLength=Number(response.headers.get("content-length")||0);
    if (!expected && contentLength) expected=start+contentLength;
    if (!expected) throw new Error("The server did not provide the exact file size. Ask Creator to add file_size.");
    const reader=response.body?.getReader(); if (!reader) throw new Error("This browser cannot stream the download.");
    let received=start; let index=chunks.length;
    while(true) {
      const {done,value}=await reader.read(); if(done) break;
      if (!value?.byteLength) continue;
      chunks.push(value); received+=value.byteLength;
      await new Promise((resolve,reject)=>{const tx=db.transaction(["downloads","chunks"],"readwrite");tx.objectStore("chunks").put({songId:song.id,index:index++,data:value});tx.objectStore("downloads").put({id:song.id,bytes:received,totalBytes:expected,updatedAt:Date.now()});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
      onProgress?.(received,expected);
    }
    if (received!==expected) throw new Error(`File incomplete: received ${received} of ${expected} bytes.`);
    const blob=new Blob(chunks,{type:response.headers.get("content-type")||song.mime_type||"application/octet-stream"});
    if (blob.size!==expected) throw new Error("Downloaded file size verification failed.");
    const first=new Uint8Array(await blob.slice(0,32).arrayBuffer());
    if (!vicAudioSignature(first,blob.type)) throw new Error("The downloaded file is not a recognised audio file.");
    await vicVerifyChecksum(blob,song);
    await cache.put(url,new Response(blob,{headers:{"Content-Type":blob.type,"Content-Length":String(blob.size),"X-Vic-Verified":"1"}}));
    await vicClearPartial(db,song.id);
    return true;
  } catch(error) {

       // Preserve the partial IndexedDB chunks on network loss or an intentional pause.
    throw error;
  }
}

function vicOfflineCardMarkup() {
  const card=byId("offlineCard"); if(!card) return;
  card.innerHTML=`<div class="offline-progress-ring" id="offlineRing"><div class="offline-ring-inner"><span id="offlinePercent">↓</span></div></div><div class="offline-info"><b id="offlineStatus">Offline</b><strong id="offlineCount">0 songs</strong><small id="offlineMessage">Stay online to prepare your music for offline listening.</small></div>`;
  card.setAttribute("role","button");card.setAttribute("tabindex","0");card.setAttribute("aria-label","Pause or resume Home music downloads");
  const activate=()=>toggleHomeDownloads(); card.addEventListener("click",activate);card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}});
}
function vicShowHomeCelebration() {
  const fingerprint=state.songs.filter(song=>song.audio&&(song.homeTest || (!VIC_TEST_MODE&&!song.isTestTrack))).map(songKey).sort().join("|");
  if (!fingerprint || vicHomeCelebrationShown===fingerprint || sessionStorage.getItem(VIC_HOME_DONE_KEY)===fingerprint) return;
  vicHomeCelebrationShown=fingerprint; sessionStorage.setItem(VIC_HOME_DONE_KEY,fingerprint);
  let modal=byId("vicHomeComplete");
  if(!modal){modal=document.createElement("section");modal.id="vicHomeComplete";modal.className="vic-home-complete";modal.innerHTML=`<div class="vic-home-complete-panel" role="dialog" aria-modal="true" aria-label="Downloads complete"><img class="vic-home-complete-image" src="./gift-download-complete.jpg" alt="Downloads Complete! Your Home music is now ready for offline listening."><button type="button" class="vic-home-complete-x" aria-label="Close completion message"></button><button type="button" class="vic-home-great" aria-label="Great, close completion message"></button><div class="vic-gift-sparkles" aria-hidden="true">✦ ♪ ✧ ♫ ✦</div></div>`;document.body.appendChild(modal);
    const dismiss=()=>{modal.classList.remove("open");modal.setAttribute("aria-hidden","true");};modal.querySelector(".vic-home-complete-x").addEventListener("click",dismiss);modal.querySelector(".vic-home-great").addEventListener("click",dismiss);modal.addEventListener("click",e=>{if(e.target===modal)dismiss();});modal._vicDismiss=dismiss;
  }
  modal.classList.add("open");modal.setAttribute("aria-hidden","false");
}
const vicOriginalGetDownloadedSongs=getDownloadedSongs;
getDownloadedSongs=async function(){
  state.downloaded.clear();
  for(const song of state.songs){if(!song.audio)continue;try{const cache=await getMusicCache(song);const url=new URL(song.audio,location.href).href;const response=await cache.match(url);if(!response)continue;const blob=await response.blob();const expected=vicExpectedSize(song);const signature=new Uint8Array(await blob.slice(0,32).arrayBuffer());if((expected?blob.size===expected:response.headers.get("X-Vic-Verified")==="1")&&vicAudioSignature(signature,blob.type)){await vicVerifyChecksum(blob,song);state.downloaded.add(songKey(song.id));}else await cache.delete(url);}catch{}}
  updateOfflineCount();return state.downloaded;
};

function updateOfflineCount() {
  const homeTracks=state.songs.filter(s=>s.audio&&(s.homeTest || (!VIC_TEST_MODE&&!s.isTestTrack)));
  const total=homeTracks.length;
  const saved=homeTracks.filter(s=>state.downloaded.has(songKey(s.id))).length;
  const pending=homeTracks.filter(s=>!state.downloaded.has(songKey(s.id)));
  const expectedTotal=homeTracks.reduce((n,s)=>n+vicExpectedSize(s),0);
  const savedBytes=homeTracks.filter(s=>state.downloaded.has(songKey(s.id))).reduce((n,s)=>n+vicExpectedSize(s),0);
  let activeBytes=0; let activeExpected=0;
  if(vicHomeCurrentProgress){activeBytes=vicHomeCurrentProgress.bytes;activeExpected=vicHomeCurrentProgress.total;}
  const weighted=expectedTotal>0?Math.min(100,Math.floor((savedBytes+activeBytes)/expectedTotal*100)): (total===0?100:0);
  const percent=total===0?0:(saved===total?100:Math.min(99,weighted));
  const ring=byId("offlineRing"),pct=byId("offlinePercent"),count=byId("offlineCount"),status=byId("offlineStatus"),msg=byId("offlineMessage"),card=byId("offlineCard");
  if(!card)return;
  ring?.style.setProperty("--ring-progress",`${percent*3.6}deg`);
  if(pct)pct.textContent=total>0&&saved===total?"↓":`${percent}%`;
  if(count)count.textContent=`${saved} song${saved===1?"":"s"}`;
  card.classList.toggle("is-complete",total>0&&saved===total);
  if(status)status.textContent="Offline";
  if(msg){msg.classList.toggle("error",vicHomeError);if(vicHomeError)msg.textContent=vicHomeErrorMessage;else if(total>0&&saved===total)msg.textContent="";else if(vicHomePaused)msg.textContent="Downloads paused. Tap to resume.";else msg.textContent="Stay online to prepare your music for offline listening.";}
  card.setAttribute("aria-label",vicHomePaused?"Resume Home music downloads": "Pause Home music downloads");
}
let vicHomeCurrentProgress=null;
let vicHomeErrorMessage="Error. Try reconnecting to the internet or try again later.";
async function runHomeDownloads() {
  if(vicHomeBusy||vicHomePaused||!navigator.onLine)return;
  vicHomeBusy=true;vicHomeError=false;updateOfflineCount();
  try {
    await getDownloadedSongs();
    const pending=state.songs.filter(s=>s.audio&&(s.homeTest || (!VIC_TEST_MODE&&!s.isTestTrack))&&!state.downloaded.has(songKey(s.id)));
    if(pending.some(song=>!vicExpectedSize(song))){vicHomeError=true;vicHomeErrorMessage="Error. Creator catalogue must provide exact file_size in bytes.";return;}
    let downloadedThisRun=false;
    for(const song of pending){
      if(vicHomePaused||!navigator.onLine)break;
      const savedPartial=await vicReadDownloadRecord(await dbPromise,song.id);
      vicHomeController=new AbortController();vicHomeCurrentProgress={bytes:savedPartial?.bytes||0,total:vicExpectedSize(song)||savedPartial?.totalBytes||0};updateOfflineCount();
      try {
        await downloadTrackStream(song,(bytes,total)=>{vicHomeCurrentProgress={bytes,total};updateOfflineCount();},vicHomeController.signal);
        state.downloaded.add(songKey(song.id));downloadedThisRun=true;recordDownloadAnalytics(song);vicHomeCurrentProgress=null;updateOfflineCount();
      } catch(error){
        if(error.name==="AbortError"&&vicHomePaused)break;
        vicHomeError=true;vicHomeErrorMessage=error?.name==="TypeError"||!navigator.onLine?"Error. Try reconnecting to the internet or try again later.":`Error. ${error?.message||"Download failed. Try again later."}`;console.warn("Home download stopped safely:",song.title,error);break;
      } finally {vicHomeController=null;}
    }
    const all=state.songs.filter(s=>s.audio&&(s.homeTest || (!VIC_TEST_MODE&&!s.isTestTrack)));
    if(downloadedThisRun&&all.length&&all.every(s=>state.downloaded.has(songKey(s.id))))vicShowHomeCelebration();
  } finally {vicHomeBusy=false;updateOfflineCount();}
}
function prepareOfflineMusic(){if(!vicHomePaused&&navigator.onLine)runHomeDownloads();}
function toggleHomeDownloads(){
  if(vicHomeBusy&&!vicHomePaused){vicHomePaused=true;vicHomeController?.abort();updateOfflineCount();return;}
  if(vicHomePaused||vicHomeError){vicHomePaused=false;vicHomeError=false;vicHomeErrorMessage="Error. Try reconnecting to the internet or try again later.";updateOfflineCount();prepareOfflineMusic();return;}
  if(!navigator.onLine){vicHomeError=true;updateOfflineCount();return;}
  prepareOfflineMusic();
}

/* Correct the Latest release cards: whole card is the pause/resume surface. */
renderLatest=function(){
  const box=byId("latestList");if(!box)return;
  const releases=VIC_TEST_MODE ? [VIC_TEST_RELEASE] : [...state.releases];
  if(!releases.length){box.innerHTML=`<div class="empty-state"><b>No new releases yet</b><span>New music will appear here.</span></div>`;return;}
  box.innerHTML=releases.map(release=>{
    const key=songKey(release.id),task=vicDownloadTasks.get(key),tracks=releaseSongsFor(release);
    const size=tracks.reduce((n,s)=>n+vicExpectedSize(s),0);
    const sizeReady=tracks.length>0&&tracks.every(s=>vicExpectedSize(s)>0);
    const cachedComplete=tracks.length>0&&tracks.every(song=>state.downloaded.has(songKey(song.id)));
    const isComplete=task?.status==="complete"||cachedComplete;
    const stateLabel=isComplete?"Downloaded":task?.status==="downloading"?"Downloading":task?.status==="paused"?"Paused":task?.status==="failed"?"Error":task?.status==="queued"?"Waiting":"Tap to download";
    const percent=Math.max(0,Math.min(100,Number(task?.percent)||0));
    const cover=release.cover_url||release.cover||VIC_DEFAULT_COVER;
    const detail=isComplete?`<small class="latest-status">✓ Downloaded${size?` · ${formatDataSize(size)} (${size.toLocaleString()} bytes)`:""}</small>`:task?.status==="failed"?`<small class="latest-error">${escapeHTML(task.error||"Error. Please reconnect to the internet to continue.")}</small>`:task?.status==="downloading"||task?.status==="paused"||task?.status==="queued"?`<div class="latest-progress"><span style="width:${percent}%"></span></div><small class="latest-status">${stateLabel} · ${percent}%${size?` · ${formatDataSize(size)}`:""}</small>`:`<small class="latest-status">${stateLabel}${size?` · ${formatDataSize(size)} (${size.toLocaleString()} bytes)`:" · exact size unavailable"}</small>`;
    return `<article class="release-card vic-release-card" data-size-ready="${sizeReady}" data-release-card="${escapeHTML(key)}" role="button" tabindex="0" aria-label="${escapeHTML(stateLabel)} ${escapeHTML(release.title||"release")}" aria-disabled="${!sizeReady&& !task}"><img class="release-cover" src="${escapeHTML(cover)}" alt=""><div class="release-info"><h3>${escapeHTML(release.title||"Untitled release")}</h3><p>${escapeHTML(release.type||"Release")} · ${tracks.length||Number(release.song_count)||0} songs</p>${detail}</div><span class="release-chevron">${isComplete?"✓":task?.status==="downloading"?"Ⅱ":task?.status==="paused"?"▶":"⇩"}</span></article>`;
  }).join("");
};
function toggleReleaseTask(id){
  if(state.modalOpen)return;
  const key=songKey(id),task=vicDownloadTasks.get(key);
  if(!task&&state.modalOpen)return;
  if(task?.status==="downloading"||task?.status==="queued"){task.status="paused";vicDownloadControllers.get(key)?.abort();renderLatest();return;}
  if(task?.status==="paused"){task.status="queued";renderLatest();processDownloadQueue();return;}
  if(task?.status==="complete")return;
  const release=key===VIC_TEST_RELEASE_ID?VIC_TEST_RELEASE:state.releases.find(r=>songKey(r.id)===key);if(!release)return;
  const rawTracks=Array.isArray(release.tracks)?release.tracks.map(item=>typeof item==="object"?getSong(item.id)||normaliseSong(item):getSong(item)):state.songs.filter(song=>songKey(song.release_id)===key);
  const songs=rawTracks.filter(Boolean);if(!songs.length||songs.length!==rawTracks.length||songs.some(s=>!s.audio)){notify("This release is missing one or more audio files. Download is locked.");return;}
  if(songs.some(song=>!vicExpectedSize(song))){notify("Exact file size is missing. Creator must add file_size before this release can download.");return;}
  if(songs.every(song=>state.downloaded.has(songKey(song.id))))return;
  const begin=(rewardEventId="not-required")=>{vicDownloadTasks.set(key,{release,songs,index:0,status:"queued",authorized:true,rewardEventId,percent:0,bytes:0,totalBytes:0,currentTitle:""});renderLatest();processDownloadQueue();};
  if(task?.status==="failed"&&task.rewardEventId){task.status="queued";renderLatest();processDownloadQueue();return;}
  const savedReward=localStorage.getItem(`vic-reward-${key}`);
  if(state.monetization.download?.enabled===true){
    if(task?.rewardEventId||savedReward){begin(task?.rewardEventId||savedReward);return;}
    openModal({title:"Unlock this download",body:`<p>Watch a rewarded advertisement to unlock ${escapeHTML(release.title)}.</p>`,buttons:[{label:"Not now"},{label:"Watch Ad",action:async()=>{
      const result=await requestVerifiedReward(release);
      const eventId=String(result?.eventId||"");
      if(result?.verified===true&&eventId&&!vicAdRewardEvents.has(eventId)){vicAdRewardEvents.add(eventId);localStorage.setItem(`vic-reward-${key}`,eventId);begin(eventId);notify("Successful");}
      else notify("Unsuccessful. Try again.");
    }}]});
  }else begin();
}
byId("latestList")?.addEventListener("click",event=>{const card=event.target.closest("[data-release-card]");if(card)toggleReleaseTask(card.dataset.releaseCard);});
byId("latestList")?.addEventListener("keydown",event=>{if((event.key==="Enter"||event.key===" ")&&event.target.matches("[data-release-card]")&&(event.target.dataset.sizeReady==="true"||vicDownloadTasks.has(songKey(event.target.dataset.releaseCard)))){event.preventDefault();toggleReleaseTask(event.target.dataset.releaseCard);}});

/* Collection view gets a docked mini-player while the full player/DJ suppress it. */
const vicOriginalOpenCollection=openCollection;
openCollection=function(id){vicOriginalOpenCollection(id);const view=byId("vicCollectionView");if(!view)return;
  let dock=byId("vicCollectionMiniPlayer");if(!dock){dock=document.createElement("aside");dock.id="vicCollectionMiniPlayer";dock.className="collection-mini-player";dock.innerHTML=`<button class="collection-mini-open" id="collectionMiniOpen"><img id="collectionMiniCover" alt=""><span><b id="collectionMiniTitle">Select a song</b><small id="collectionMiniArtist">Collection player</small></span></button><button id="collectionMiniPrev" aria-label="Previous">‹</button><button id="collectionMiniPlay" aria-label="Play or pause">▶</button><button id="collectionMiniNext" aria-label="Next">›</button>`;view.appendChild(dock);
    byId("collectionMiniOpen").addEventListener("click",openPlayer);byId("collectionMiniPlay").addEventListener("click",toggle);byId("collectionMiniPrev").addEventListener("click",prev);byId("collectionMiniNext").addEventListener("click",next);
  }
  dock.hidden=false;vicUpdateCollectionMini();
};
function vicUpdateCollectionMini(){const song=getCurrentSong();const visible=Boolean(song&&byId("vicCollectionView")?.classList.contains("open")&&!state.player&&!state.djOpen);const dock=byId("vicCollectionMiniPlayer");if(dock)dock.hidden=!visible;if(!song)return;
  const isDJ=state.queueSource?.type==="dj";const src=isDJ&&state.djProfile.cover?state.djProfile.cover:(song.cover||VIC_DEFAULT_COVER);
  const img=byId("collectionMiniCover");if(img){img.src=src;img.classList.toggle("vinyl-fallback",!song.cover&&!isDJ);img.classList.toggle("is-playing",Boolean(state.playing&&!song.cover&&!isDJ));img.parentElement?.classList.toggle("cover-playing",Boolean(state.playing&&!song.cover&&!isDJ));}
  if(byId("collectionMiniTitle"))byId("collectionMiniTitle").textContent=song.title;
  if(byId("collectionMiniArtist"))byId("collectionMiniArtist").textContent=song.artist;
  if(byId("collectionMiniPlay"))byId("collectionMiniPlay").textContent=state.playing?"Ⅱ":"▶";
}
const vicOldUpdatePlayer=updatePlayer;
updatePlayer=function(){vicOldUpdatePlayer();const mini=byId("miniPlayer");if(mini)mini.classList.toggle("visible",Boolean(state.currentId&&!state.player&&!state.djOpen&&!byId("djOverlay")?.classList.contains("open")));vicUpdateCollectionMini();};

/* Empty collection artwork is generated in markup; caption stays outside the artwork. */
const vicOldOpenCollection= openCollection;
openCollection=function(id){vicOldOpenCollection(id);const tracks=byId("vicColTracks");if(!tracks)return;const empty=tracks.querySelector(".empty-state");if(empty){empty.innerHTML=`<div class="vic-empty-collection-art" aria-hidden="true"><div class="empty-vinyl"><i></i></div><span>VIC-SOUND</span></div><p>This collection is empty. Add music to get started.</p>`;}vicUpdateCollectionMini();};

/* Back stack: one in-app layer per Back press, then explicit exit confirmation. */
const vicBaseBack=back;
back=function(){
  if(!byId("exitModal")?.classList.contains("hidden")){byId("exitModal")?.classList.add("hidden");state.modalOpen=false;return;}
  if(byId("vicMandatoryUpdate")&&!byId("vicMandatoryUpdate").hidden)return;
  if(byId("vicHomeComplete")?.classList.contains("open")){byId("vicHomeComplete")._vicDismiss?.();return;}
  const hasInnerLayer=state.modalOpen||state.lyricsOpen||state.djOpen||state.queueOpen||state.player||byId("timerSheet")?.classList.contains("open")||byId("searchPanel")?.classList.contains("open")||(byId("notificationPopover")&&!byId("notificationPopover").classList.contains("hidden"));
  if(hasInnerLayer){vicBaseBack();return;}
  if(byId("vicCollectionView")?.classList.contains("open")){byId("vicCollectionView").classList.remove("open");state.currentCollection=null;return;}
  const wasHome=state.screen==="home"&&!state.currentCollection;
  vicBaseBack();
  if(wasHome){byId("exitModal")?.classList.remove("hidden");state.modalOpen=true;}
};

/* Fix Home first paint: restore saved data before first render, then render after async catalogue loads. */
const vicOriginalInit=init;
init=async function(){
  vicOfflineCardMarkup();
  await vicOriginalInit();
  renderHome();renderFavorites();renderLatest();updateOfflineCount();
  if(new URLSearchParams(location.search).get("screen")==="latest")go("latest");
  if(navigator.onLine)prepareOfflineMusic();
  if(byId("notificationSwitch"))byId("notificationSwitch").checked=localStorage.getItem(VIC_CONFIG.STORAGE.notifications)==="true";
};

/* Keep the queue's current-song header in sync with selection and playback. */
function vicUpdateQueueHeader(){const song=getCurrentSong();if(!song)return;const cover=byId("queueCover");if(cover){cover.src=song.cover||VIC_DEFAULT_COVER;cover.classList.toggle("vinyl-fallback",!song.cover);cover.classList.toggle("is-playing",Boolean(state.playing&&!song.cover));}if(byId("queueTitle"))byId("queueTitle").textContent=song.title;if(byId("queueArtist"))byId("queueArtist").textContent=song.artist;}
const vicBaseRenderQueue=renderQueue;renderQueue=function(){vicBaseRenderQueue();vicUpdateQueueHeader();};

/* The Creator provider must return a verified event ID; no configured provider means fail closed. */
requestVerifiedReward=async function(release){
  const cfg=state.monetization.download||{};if(cfg.enabled!==true)return {verified:true,eventId:"not-required"};
  const provider=safe(cfg.provider||state.monetization.provider||"none").toLowerCase();const adapter=(window.VicSoundAdProviders||{})[provider];if(!adapter?.showRewarded)return false;
  try{const result=await adapter.showRewarded({release,releaseId:release.id,userId:state.anonymousId||getAnonymousId(),purpose:"download"});return result?.verified===true&&result?.eventId?{verified:true,eventId:String(result.eventId)}:false;}catch{return false;}
};


/* Keep default cover animated only while playback is active. */
function vicRefreshFallbackCovers(){
  document.querySelectorAll("img.vinyl-fallback").forEach(img=>{
    const home=img.closest("[data-play]"),collection=img.closest("[data-song-id]"),queue=img.closest(".queue-row");
    let id=home?.dataset.play||collection?.dataset.songId||null;
    if(queue){const entry=state.queue[Number(queue.dataset.queueIndex)];id=entry?.id||null;}
    if(img.id==="vicColCover"){const first=state.currentCollection?collectionSongs(state.currentCollection)[0]:null;id=first?.id||null;}
    const currentSurface=["playerCover","miniCover","queueCover","lyricsCover","collectionMiniCover"].includes(img.id);
    const active=Boolean(state.playing&&(currentSurface||id&&songKey(id)===songKey(state.currentId)));
    img.classList.toggle("is-playing",active);img.parentElement?.classList.toggle("cover-playing",active);
  });
}
renderHome=function(){
  const box=byId("homeMusicList");if(!box)return;const songs=filteredSongs();
  if(!songs.length){box.innerHTML=`<div class="empty-state"><b>No music found</b><span>Try another search or category.</span></div>`;return;}
  box.innerHTML=songs.map(song=>{const selected=songKey(song.id)===songKey(state.currentId);const fallback=!song.cover;return `<article class="music-row ${selected?"playing":""}"><button class="music-main music-cover-button ${fallback&&selected&&state.playing?"cover-playing":""}" data-play="${escapeHTML(song.id)}" aria-label="Play ${escapeHTML(song.title)}"><img class="cover ${fallback?"vinyl-fallback":""} ${fallback&&selected&&state.playing?"is-playing":""}" src="${escapeHTML(song.cover||VIC_DEFAULT_COVER)}" alt=""></button><button class="music-main music-title-button" data-play="${escapeHTML(song.id)}"><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}</small></button><button class="favorite-toggle ${isSongFavorite(song.id)?"active":""}" data-fav="${escapeHTML(song.id)}" aria-label="${isSongFavorite(song.id)?"Remove from":"Add to"} favorites">${isSongFavorite(song.id)?"♥":"♡"}</button></article>`;}).join("");
};



/* Byte-weighted, resumable Latest release worker. */
processDownloadQueue=async function(){
  if(state.isDownloading)return;state.isDownloading=true;
  try{
    for(const [releaseKey,task] of vicDownloadTasks){
      if(task.status!=="queued")continue;
      if(task.songs.some(song=>!vicExpectedSize(song))){task.status="failed";task.error="Creator catalogue must provide exact file_size in bytes.";renderLatest();continue;}
      task.totalBytes=task.songs.reduce((sum,song)=>sum+vicExpectedSize(song),0);
      task.status="downloading";renderLatest();
      while(task.index<task.songs.length&&task.status==="downloading"){
        const song=task.songs[task.index];if(!song?.audio){task.status="failed";task.error="Audio file missing.";break;}
        const controller=new AbortController();vicDownloadControllers.set(releaseKey,controller);task.currentTitle=song.title;
        const completedBytes=task.songs.slice(0,task.index).reduce((sum,item)=>sum+vicExpectedSize(item),0);
        const partialRecord=await vicReadDownloadRecord(await dbPromise,song.id);
        if(partialRecord?.bytes){task.bytes=completedBytes+partialRecord.bytes;task.percent=Math.min(99,Math.floor(task.bytes/task.totalBytes*100));renderLatest();}
        try{
          await downloadTrackStream(song,(received,total)=>{task.bytes=completedBytes+received;task.totalBytes=task.totalBytes||total;task.percent=Math.min(99,Math.floor(task.bytes/task.totalBytes*100));renderLatest();},controller.signal);
          state.downloaded.add(songKey(song.id));insertDownloadedSong(song);saveLocalData();renderHome();updateOfflineCount();
          task.bytes=completedBytes+vicExpectedSize(song);task.index++;task.percent=Math.min(99,Math.floor(task.bytes/task.totalBytes*100));renderLatest();
        }catch(error){
          if(task.status==="paused"||controller.signal.aborted)break;
          task.status="failed";task.retryable=error?.name==="TypeError"||!navigator.onLine;task.error=task.retryable?"Error. Try reconnecting to the internet or try again later.":(error?.message||"Download failed");console.warn("Latest download failed",song.title,error);break;
        }finally{vicDownloadControllers.delete(releaseKey);}
      }
      if(task.status==="downloading"&&task.index>=task.songs.length){task.status="complete";task.percent=100;task.bytes=task.totalBytes;task.completedAt=Date.now();const ids=readJSON("vic-sound-downloaded-releases-v1",[]);if(!ids.map(songKey).includes(songKey(releaseKey))){ids.push(songKey(releaseKey));writeJSON("vic-sound-downloaded-releases-v1",ids);}}
      if(task.status==="downloading")task.status="paused";renderLatest();
    }
  }finally{state.isDownloading=false;if([...vicDownloadTasks.values()].some(task=>task.status==="queued"))queueMicrotask(processDownloadQueue);}
};
applyMonetizationSettings=function(settings={}){
  const ads=settings.ads||settings;
  const nav=ads.navigation||settings.navigation||settings.display||ads;
  const download=ads.download||settings.download||{enabled:false};
  const listening=ads.listening||settings.listening||{enabled:false};
  const enabled=nav.enabled===true||settings.enabled===true;
  const provider=safe(nav.provider||settings.provider||ads.provider||"none").toLowerCase();
  const placement=["top","bottom","home-top","favorites-top","latest-top"].includes(nav.placement)?nav.placement:"bottom";
  state.monetization={...state.monetization,enabled,provider,placement,format:safe(nav.format||settings.format||"banner"),download,listening};
  const top=byId("topAdPlacement"),bottom=byId("bottomAdPlacement");
  [top,bottom].forEach(slot=>{if(slot){slot.hidden=true;slot.replaceChildren();}});
  document.body.classList.remove("has-ad");document.documentElement.style.setProperty("--ad-height","0px");
  state.monetizationReady=true;
  if(!enabled)return state.monetization;
  const slot=placement==="top"?top:bottom;
  if(!slot)return state.monetization;
  const height=safeCssLength(nav.height||nav.bannerHeight||settings.bannerHeight,"54px");
  const maxWidth=/^(100%|\d+(\.\d+)?(px|rem|vw))$/.test(String(nav.maxWidth||"100%"))?String(nav.maxWidth||"100%"):"100%";
  slot.style.height=height;slot.style.minHeight=height;slot.style.maxWidth=maxWidth;slot.style.borderRadius=safeCssLength(nav.borderRadius,"0px");slot.style.margin=`${safeCssLength(nav.gap,"0px")} auto`;
  slot.dataset.provider=provider;slot.dataset.format=state.monetization.format;slot.dataset.configuredPlacement=placement;
  const adapter=(window.VicSoundAdProviders||{})[provider];
  if(!adapter?.mountBanner)return state.monetization;
  Promise.resolve(adapter.mountBanner({container:slot,settings:{...settings,...nav,provider,placement}})).then(result=>{
    const filled=result===true||result?.filled===true;slot.hidden=!filled;
    if(filled&&placement==="bottom"){document.documentElement.style.setProperty("--ad-height",height);document.body.classList.add("has-ad");}
  }).catch(()=>{slot.hidden=true;});
  return state.monetization;
};

/* Queue order controls: shuffle visibly reorders; drag/drop and swipe remove work on touch and mouse. */
let vicQueueOriginalOrder=null;
const vicBaseShuffle=toggleShuffle;
toggleShuffle=function(){
  if(!state.shuffle){vicQueueOriginalOrder=state.queue.map(entry=>({...entry}));const current=state.queue[state.queueIndex];const rest=state.queue.filter((_,i)=>i!==state.queueIndex);
    for(let i=rest.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]];}
    state.queue=current?[current,...rest]:rest;state.queueIndex=0;state.shuffle=true;
  }else{if(vicQueueOriginalOrder){const currentId=currentQueueEntry()?.id;state.queue=[...vicQueueOriginalOrder];const idx=state.queue.findIndex(entry=>songKey(entry.id)===songKey(currentId));state.queueIndex=Math.max(0,idx);}state.shuffle=false;vicQueueOriginalOrder=null;}
  renderQueue();updateModeButtons();notify(state.shuffle?"Shuffle is on. Queue order changed.":"Shuffle is off. Original order restored.");
};
let vicQueueDragIndex=null;let vicQueuePointer=null;
const queueListElement=byId("queueList");
queueListElement?.addEventListener("dragstart",e=>{const row=e.target.closest(".queue-row");if(!row)return;vicQueueDragIndex=Number(row.dataset.queueIndex);e.dataTransfer.effectAllowed="move";});
queueListElement?.addEventListener("dragover",e=>{if(e.target.closest(".queue-row")){e.preventDefault();e.dataTransfer.dropEffect="move";}});
queueListElement?.addEventListener("drop",e=>{const row=e.target.closest(".queue-row");if(!row||vicQueueDragIndex===null)return;e.preventDefault();const to=Number(row.dataset.queueIndex),from=vicQueueDragIndex;vicQueueDragIndex=null;if(from===to)return;const [item]=state.queue.splice(from,1);state.queue.splice(to,0,item);if(state.queueIndex===from)state.queueIndex=to;else if(from<state.queueIndex&&to>=state.queueIndex)state.queueIndex--;else if(from>state.queueIndex&&to<=state.queueIndex)state.queueIndex++;renderQueue();});
queueListElement?.addEventListener("pointerdown",e=>{const row=e.target.closest(".queue-row");if(!row||e.target.closest(".repeat-badge,.row-more"))return;vicQueuePointer={id:e.pointerId,x:e.clientX,y:e.clientY,index:Number(row.dataset.queueIndex)};},{passive:true});
queueListElement?.addEventListener("pointerup",e=>{if(!vicQueuePointer||vicQueuePointer.id!==e.pointerId)return;const dx=e.clientX-vicQueuePointer.x,dy=e.clientY-vicQueuePointer.y,from=vicQueuePointer.index;vicQueuePointer=null;if(Math.abs(dx)>75&&Math.abs(dx)>Math.abs(dy)*1.3){removeQueueSong(from);return;}if(Math.abs(dy)>35&&Math.abs(dy)>Math.abs(dx)){const target=document.elementFromPoint(e.clientX,e.clientY)?.closest(".queue-row");if(!target)return;const to=Number(target.dataset.queueIndex);if(!Number.isInteger(to)||to===from)return;const [entry]=state.queue.splice(from,1);state.queue.splice(to,0,entry);if(state.queueIndex===from)state.queueIndex=to;else if(from<state.queueIndex&&to>=state.queueIndex)state.queueIndex--;else if(from>state.queueIndex&&to<=state.queueIndex)state.queueIndex++;renderQueue();}},{passive:true});
queueListElement?.addEventListener("pointercancel",()=>{vicQueuePointer=null;},{passive:true});

/* The online/offline transition updates Home status and safely resumes only on reconnection. */
window.addEventListener("offline",()=>{if(vicHomeBusy){vicHomeError=true;vicHomeController?.abort();}updateOfflineCount();});
window.addEventListener("online",()=>{vicHomeError=false;vicHomeErrorMessage="Error. Try reconnecting to the internet or try again later.";if(!vicHomePaused)prepareOfflineMusic();updateOfflineCount();});
window.addEventListener("offline",()=>{for(const [key,task] of vicDownloadTasks){if(task.status==="downloading"){task.status="failed";task.retryable=true;task.error="Error. Try reconnecting to the internet or try again later.";vicDownloadControllers.get(key)?.abort();}}renderLatest();});
window.addEventListener("online",()=>{for(const task of vicDownloadTasks.values()){if(task.status==="failed"&&task.retryable){task.status="queued";task.retryable=false;}}processDownloadQueue();renderLatest();});


/* Final Back behaviour: unwind overlays first, then show the exit confirmation. */
setupBackNavigation=function(){
  const trap={vicSound:true};let allowExit=false;
  history.replaceState(trap,"",location.href);history.pushState(trap,"",location.href);
  window.addEventListener("popstate",()=>{
    if(allowExit)return;
    history.pushState(trap,"",location.href);
    back();
  });
  byId("cancelExit")?.addEventListener("click",()=>{byId("exitModal")?.classList.add("hidden");state.modalOpen=false;});
  byId("confirmExit")?.addEventListener("click",()=>{byId("exitModal")?.classList.add("hidden");state.modalOpen=false;allowExit=true;history.go(-2);});
};


/* Final player visibility and lyrics availability rules. */
const vicOriginalLoadSong=loadSong;
loadSong=async function(song,shouldPlay=true,options={}){
  if(song?.audio){let cache=null,url="";try{cache=await getMusicCache(song);url=new URL(song.audio,location.href).href;const cached=await cache.match(url);if(cached){const blob=await cached.blob();const expected=vicExpectedSize(song);const signature=new Uint8Array(await blob.slice(0,32).arrayBuffer());if((expected?blob.size!==expected:cached.headers.get("X-Vic-Verified")!=="1")||!vicAudioSignature(signature,blob.type)){await cache.delete(url);state.downloaded.delete(songKey(song.id));}else await vicVerifyChecksum(blob,song);}}catch{if(cache&&url)await cache.delete(url).catch(()=>{});state.downloaded.delete(songKey(song.id));}}
  return vicOriginalLoadSong(song,shouldPlay,options);
};
const vicOriginalOpenDJ=openDJ;const vicOriginalCloseDJ=closeDJ;
openDJ=function(){vicOriginalOpenDJ();updatePlayer();};
closeDJ=function(){vicOriginalCloseDJ();updatePlayer();};
const vicUpdatePlayerWithLyrics=updatePlayer;
updatePlayer=function(){
  vicUpdatePlayerWithLyrics();
  const song=getCurrentSong();const hasLyrics=Boolean(song?.lyrics&&song.lyrics.trim());
  if(byId("lyricsButton"))byId("lyricsButton").hidden=!hasLyrics;
  if(byId("lyricsUnavailable"))byId("lyricsUnavailable").hidden=hasLyrics;
  const mini=byId("miniPlayer");if(mini)mini.classList.toggle("visible",Boolean(state.currentId&&!state.player&&!state.djOpen));
  const djCover=byId("djCoverLarge"),djSmall=byId("favoriteDjCover");
  if(djCover&&!state.djProfile.cover){djCover.style.backgroundImage=`url("${VIC_DEFAULT_COVER}")`;djCover.style.backgroundSize="cover";djCover.style.backgroundPosition="center";}
  if(djSmall&&!state.djProfile.cover){djSmall.style.backgroundImage=`url("${VIC_DEFAULT_COVER}")`;djSmall.style.backgroundSize="cover";djSmall.style.backgroundPosition="center";}
  if(state.queueSource?.type==="dj"){const hasCreatorDJCover=Boolean(state.djProfile.cover);const djSrc=state.djProfile.cover||VIC_DEFAULT_COVER;["playerCover","miniCover"].forEach(id=>{if(byId(id)){byId(id).src=djSrc;byId(id).classList.toggle("vinyl-fallback",!hasCreatorDJCover);byId(id).classList.toggle("is-playing",Boolean(state.playing&&!hasCreatorDJCover));}});}
  vicUpdateCollectionMini();
};
/* Browser notification switch + optional Creator-backed Web Push subscription. */
function vicVapidBytes(base64){const padded=base64+"=".repeat((4-base64.length%4)%4);const raw=atob(padded.replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,char=>char.charCodeAt(0));}
setNotifications=async function(enabled){
  const checkbox=byId("notificationSwitch");
  if(!enabled){
    state.notifications=false;localStorage.setItem(VIC_CONFIG.STORAGE.notifications,"false");
    try{const registration=await navigator.serviceWorker?.ready;const subscription=await registration?.pushManager?.getSubscription();if(subscription){if(VIC_CONFIG.SERVICES.baseUrl){try{await serviceRequest(VIC_CONFIG.PUSH.unsubscribeEndpoint,{method:"POST",body:JSON.stringify({endpoint:subscription.endpoint})});}catch{}}await subscription.unsubscribe();}}catch{}
    if(checkbox)checkbox.checked=false;notify("Release notifications turned off.");return;
  }
  if(!("Notification" in window)){if(checkbox)checkbox.checked=false;notify("This browser does not support notifications.");return;}
  const permission=await Notification.requestPermission();state.notifications=permission==="granted";localStorage.setItem(VIC_CONFIG.STORAGE.notifications,String(state.notifications));
  if(!state.notifications){if(checkbox)checkbox.checked=false;notify("Notification permission was not granted.");return;}
  if(checkbox)checkbox.checked=true;
  if(VIC_CONFIG.PUSH.vapidPublicKey&&VIC_CONFIG.SERVICES.baseUrl&&"serviceWorker" in navigator){
    try{const registration=await navigator.serviceWorker.ready;let subscription=await registration.pushManager.getSubscription();if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vicVapidBytes(VIC_CONFIG.PUSH.vapidPublicKey)});await serviceRequest(VIC_CONFIG.PUSH.subscribeEndpoint,{method:"POST",body:JSON.stringify({subscription})});notify("Release notifications enabled.");}
    catch(error){notify("Notifications are allowed, but push setup failed. Check Creator configuration.");}
  }else notify("Notifications enabled on this device. Server push will work after Creator configures VAPID and the push endpoint.");
};
const vicOriginalLoadReleases=loadReleases;
loadReleases=async function(){
  const previous=readJSON("vic-sound-known-release-ids-v1",[]).map(songKey);const hadPrevious=previous.length>0;
  const result=await vicOriginalLoadReleases();const ids=state.releases.map(item=>songKey(item.id));
  const added=ids.filter(id=>!previous.includes(id));writeJSON("vic-sound-known-release-ids-v1",ids);
  if(hadPrevious&&added.length&&state.notifications&&"Notification" in window&&Notification.permission==="granted"&&"serviceWorker" in navigator){
    navigator.serviceWorker.ready.then(registration=>registration.showNotification("Vic-sound",{body:"New music has been added to Latest.",icon:"./icon-192.png",badge:"./icon-192.png",tag:"vic-sound-new-release",data:{url:"./?screen=latest"}})).catch(()=>{});
  }
  return result;
};

if(window.VicSoundListener){Object.assign(window.VicSoundListener,{loadReleases,loadMonetizationSettings,applyMonetizationSettings,openCollection,loadDJProfile,applyDJProfile});}
const vicHeaderLogo=document.querySelector(".app-icon img");
function vicUseHeaderLogoFallback(){const image=document.querySelector(".app-icon img");if(!image)return;const mark=document.createElement("span");mark.className="vic-brand-mark";mark.setAttribute("aria-hidden","true");for(let i=0;i<5;i++)mark.appendChild(document.createElement("i"));image.replaceWith(mark);}
if(vicHeaderLogo){if(vicHeaderLogo.complete&&vicHeaderLogo.naturalWidth===0)vicUseHeaderLogoFallback();else vicHeaderLogo.addEventListener("error",vicUseHeaderLogoFallback,{once:true});}

// Temporary three-track test catalogue: Home receives only its two assigned tracks.
const vicOriginalFilteredSongs = filteredSongs;
filteredSongs = function() {
  const list = vicOriginalFilteredSongs();
  return VIC_TEST_MODE ? list.filter(song => song.homeTest === true) : list;
};

// If remote test artwork is unavailable, use the built-in default cover instead of a broken image.
document.addEventListener("error", event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || image.dataset.vicFallback === "1") return;
  if (!image.matches(".cover,.release-cover,#miniCover,#playerCover,#queueCover,#lyricsCover,.vic-track-item img,.collection-open img")) return;
  image.dataset.vicFallback = "1";
  image.src = VIC_DEFAULT_COVER;
}, true);

// Production integration is appended below; init starts after all overrides.


window.addEventListener("offline", () => {
  const slot = byId("bottomAdPlacement"); if (slot) slot.hidden = true;
  document.body.classList.remove("has-ad"); document.documentElement.style.setProperty("--ad-height", "0px");
});


/* =========================================================
   25. PRODUCTION LISTENER BRIDGE
   Published catalogue, isolated download engine, Supabase-led DJ.
   ========================================================= */
const VIC_PRODUCTION_API = Object.freeze({
  releases: '/api/releases', songs: '/api/songs', media: '/api/public-media',
  djChat: '/api/chat', djVoice: '/api/dj-voice', djConfig: '/api/dj-config'
});
const VIC_HOME_RELEASES = new Set();
const VIC_LATEST_COMPLETE = new Set(readJSON('vic-sound-latest-complete-v1', []).map(songKey));
const VIC_VALID_CATEGORIES = ['Rap','Pop','Hip-Hop','Trap','Afrobeats','Calm','Sad','Moody','Love'];
const VIC_DJ_DEFAULT_COVER = 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#0b3327"/><stop offset="1" stop-color="#020807"/></linearGradient></defs><rect width="512" height="512" rx="64" fill="url(#g)"/><circle cx="256" cy="230" r="126" fill="none" stroke="#00f5a0" stroke-width="7" opacity=".65"/><path d="M145 230h30l20-55 38 112 35-82 25 55h74" fill="none" stroke="#00f5a0" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><text x="256" y="430" text-anchor="middle" fill="#f3fffb" font-family="Arial,sans-serif" font-size="56" font-weight="800" letter-spacing="8">VIC DJ</text></svg>');
let vicDownloadEngine = null;
let vicEngineInitPromise = null;
let vicEngineUnsubscribe = null;
let vicDJMessages = [];
let vicDJRecognition = null;
let vicDJMicStream = null;
let vicDJMicContext = null;
let vicDJVoiceContext = null;
let vicDJVoiceAnalyser = null;
let vicDJVoiceFrame = 0;
let vicDJMicFrame = 0;
let vicDJVoiceUrl = null;
let vicVoiceBusy = false;
let vicSongsFetched = false;
let vicReleasesFetched = false;
let vicCatalogueFetchError = false;

async function vicFetchJSON(url, options = {}) {
  const response = await fetch(url, { cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body;
}
function vicMapSong(row) {
  const genre = Array.isArray(row.genre) ? row.genre : String(row.genre || '').split(/[,;|]/).map(x=>x.trim()).filter(Boolean);
  const mood = Array.isArray(row.mood) ? row.mood : String(row.mood || '').split(/[,;|]/).map(x=>x.trim()).filter(Boolean);
  return { ...row, id: row.id, title: safe(row.title || 'Untitled'), artist: safe(row.artist || 'Unknown artist'), album: safe(row.album || row.release_title || ''), audio: '', cover: resolveMediaURL(row.cover_url || row.cover || ''), duration: Number(row.duration_seconds || row.duration || 0), cat: genre, mood, lyrics: safe(row.lyrics || ''), lyrics_timed: row.synced_lyrics || row.lyrics_timed || null, track_number: Number(row.track_number || 0), disc_number: Number(row.disc_number || 1), file_size: Number(row.audio_file_size_bytes || row.file_size || 0), mime_type: safe(row.audio_mime_type || row.mime_type || 'audio/mpeg'), release_id: row.release_id || null, published: row.status === 'published' || row.published === true, isTestTrack: false };
}
function vicReleaseSongs(release) { return state.songs.filter(s => songKey(s.release_id) === songKey(release.id)).sort((a,b)=>(a.disc_number||1)-(b.disc_number||1)||(a.track_number||0)-(b.track_number||0)); }

async function vicLoadPublicCovers(){
  if(!navigator.onLine)return;
  const jobs=[];
  for(const release of state.releases){
    if(!release.cover_url){jobs.push((async()=>{try{const m=await vicFetchJSON(VIC_PRODUCTION_API.media,{method:'POST',body:JSON.stringify({asset:'release-cover',releaseId:release.id})});release.cover_url=m.url;vicReleaseSongs(release).forEach(song=>{if(!song.cover)song.cover=m.url;});}catch(_){}})());}
  }
  for(const song of state.songs){if(!song.cover&&!song.release_id){jobs.push((async()=>{try{const m=await vicFetchJSON(VIC_PRODUCTION_API.media,{method:'POST',body:JSON.stringify({asset:'song-cover',songId:song.id})});song.cover=m.url;}catch(_){}})());}}
  await Promise.all(jobs);renderHome();renderLatest();renderFavorites();
}
function vicHomeSongIds() {
  const ids = new Set();
  state.releases.filter(r => r.status === 'published' && r.publish_destination === 'home').forEach(r => vicReleaseSongs(r).forEach(s=>ids.add(songKey(s.id))));
  VIC_LATEST_COMPLETE.forEach(id => { const r=state.releases.find(x=>songKey(x.id)===id); if(r)vicReleaseSongs(r).forEach(s=>ids.add(songKey(s.id))); });
  return ids;
}
function vicCategoryTags(song) {
  const tags = [...(song.cat||[]), ...(song.mood||[])].map(v=>String(v).trim().toLowerCase());
  const title = `${song.title||''} ${song.album||''}`.toLowerCase();
  const synonyms = { 'hip hop':'hip-hop', 'hiphop':'hip-hop', 'afro beat':'afrobeats', 'afrobeat':'afrobeats', 'r&b':'love' };
  const normalized = tags.map(v=>synonyms[v]||v);
  // Listener second pass: normalize common Creator labels and title/metadata hints.
  if (/afrobeats?|afro beat/.test(title) && !normalized.includes('afrobeats')) normalized.push('afrobeats');
  if (/trap/.test(title) && !normalized.includes('trap')) normalized.push('trap');
  const known = normalized.filter(v=>VIC_VALID_CATEGORIES.some(c=>c.toLowerCase()===v));
  return [...new Set(known)];
}
function vicIsNew(song) { return vicCategoryTags(song).length === 0; }

// Load the same published records the Creator publishes. No direct anon Supabase access or Creator password.
connectBackend = async function() { state.backendConnected = true; state.backendError = null; return true; };

loadSongs = async function() {
  const releases = state.releases.filter(release =>
    release &&
    release.id &&
    release.status === 'published' &&
    ['home', 'latest'].includes(release.publish_destination)
  );

  const previousSongs = state.songs.slice();
  const receivedSongs = [];
  const failedReleaseIds = [];

  try {
    for (const release of releases) {
      try {
        const result = await vicFetchJSON(
          '/api/songs?release_id=' + encodeURIComponent(release.id)
        );

        if (!Array.isArray(result.songs)) {
          throw new Error('Unexpected songs response for release ' + release.id);
        }

        const tracks = result.songs
          .filter(song =>
            song &&
            song.status === 'published' &&
            String(song.release_id) === String(release.id)
          )
          .sort((a, b) => {
            const discA = Number(a.disc_number) || 1;
            const discB = Number(b.disc_number) || 1;

            if (discA !== discB) return discA - discB;

            return (Number(a.track_number) || 0) -
                   (Number(b.track_number) || 0);
          });

        for (const track of tracks) {
          receivedSongs.push(vicMapSong({
            ...track,
            release_id: track.release_id || release.id,
            release_title: track.release_title || release.title,
            artist: track.artist || release.artist || 'Unknown artist'
          }));
        }
      } catch (error) {
        failedReleaseIds.push(String(release.id));

        // Keep previously saved tracks for this release if its request fails.
        previousSongs
          .filter(song => String(song.release_id) === String(release.id))
          .forEach(song => receivedSongs.push(song));

        console.warn(
          'VIC-SOUND could not refresh release:',
          release.title || release.id,
          error
        );
      }
    }

    // Remove duplicate song IDs while preserving the first occurrence.
    const uniqueSongs = new Map();

    for (const song of receivedSongs) {
      uniqueSongs.set(String(song.id), song);
    }

    state.songs = [...uniqueSongs.values()];

    vicSongsFetched = true;
    vicCatalogueFetchError = failedReleaseIds.length > 0;
    state.backendError = failedReleaseIds.length
      ? 'Some releases could not be refreshed.'
      : null;

    saveLocalData();
    renderHome();
    renderFavorites();
    renderLatest();

    if (navigator.onLine) {
      prepareOfflineMusic();
    }

    return state.songs;

  } catch (error) {
    vicSongsFetched = true;
    vicCatalogueFetchError = true;
    state.backendError = error.message;

    renderHome();
    renderLatest();

    return state.songs;
  }
};

loadReleases = async function() {
  try {
    const result = await vicFetchJSON(VIC_PRODUCTION_API.releases);
    if (!Array.isArray(result.releases)) throw new Error('The public releases endpoint returned an unexpected response.');
    const old = new Set(state.releases.map(r=>songKey(r.id)));
    state.releases = result.releases.filter(r=>r.status==='published' && ['home','latest'].includes(r.publish_destination));
    vicReleasesFetched=true;vicCatalogueFetchError=false;
    state.releases.sort((a,b)=>new Date(b.published_at||b.created_at||b.release_date||0)-new Date(a.published_at||a.created_at||a.release_date||0));
    state.newRelease = state.releases.some(r=>!old.has(songKey(r.id)));
    saveLocalData(); renderHome(); renderLatest(); updateDots();
    if (navigator.onLine) prepareOfflineMusic();
    return state.releases;
  } catch (error) {
    vicReleasesFetched=true;vicCatalogueFetchError=true;
    state.backendError = error.message;
    renderLatest(); renderHome();
    return state.releases;
  }
};

renderHome = function() {
  const box=byId('homeMusicList'); if(!box)return;
  const homeIds=vicHomeSongIds(); const query=state.query.trim().toLowerCase();
  let songs=state.songs.filter(song=>homeIds.has(songKey(song.id)));
  if(state.category==='New') songs=songs.filter(vicIsNew);
  else if(state.category!=='All') songs=songs.filter(song=>vicCategoryTags(song).includes(state.category.toLowerCase()));
  if(query)songs=songs.filter(song=>`${song.title} ${song.artist} ${song.album}`.toLowerCase().includes(query));
  if(!songs.length){const waiting=(!vicSongsFetched||!vicReleasesFetched)&&!state.songs.length&&!state.releases.length;const offlineError=vicCatalogueFetchError&&!state.songs.length&&!state.releases.length;const heading=waiting?'Loading published releases…':offlineError?'Connect to the internet':'No release yet';const detail=waiting?'Checking for published Home music.':offlineError?'Reconnect to load your published music.':state.songs.length?'Try another category or search.':'Published Home releases will appear here.';box.innerHTML=`<div class="empty-state"><b>${heading}</b><span>${detail}</span></div>`;return;}
  box.innerHTML=songs.map(song=>`<article class="music-row ${songKey(song.id)===songKey(state.currentId)&&state.playing?'playing':''}"><button class="music-main" data-play="${escapeHTML(song.id)}"><img class="cover ${!song.cover?'vinyl-fallback':''}" src="${escapeHTML(song.cover||VIC_DEFAULT_COVER)}" alt=""></button><button class="music-main" data-play="${escapeHTML(song.id)}"><b>${escapeHTML(song.title)}</b><small>${escapeHTML(song.artist)}</small></button><span class="playing-bars">▮▮▮</span><button class="favorite-toggle ${isSongFavorite(song.id)?'active':''}" data-fav="${escapeHTML(song.id)}">${isSongFavorite(song.id)?'♥':'♡'}</button></article>`).join('');
};
filteredSongs = function(){ const homeIds=vicHomeSongIds(); let songs=state.songs.filter(s=>homeIds.has(songKey(s.id))); if(state.category==='New')songs=songs.filter(vicIsNew);else if(state.category!=='All')songs=songs.filter(s=>vicCategoryTags(s).includes(state.category.toLowerCase()));const q=state.query.trim().toLowerCase();if(q)songs=songs.filter(s=>`${s.title} ${s.artist} ${s.album}`.toLowerCase().includes(q));return songs; };

async function vicEngineInit() {
  if(vicEngineInitPromise)return vicEngineInitPromise;
  if (!window.VicSoundDownloadEngine) throw new Error('Download engine file is missing.');
  vicDownloadEngine = window.VicSoundDownloadEngine.create({ workers: 2, chunkSize: 512*1024 });
  vicEngineInitPromise=(async()=>{
    await vicDownloadEngine.init();
    vicEngineUnsubscribe = vicDownloadEngine.subscribe(async event => {
      if(event.type==='completed') await vicOnDownloadComplete(event);
      updateOfflineCount(); renderLatest(); renderHome();
    });
    return vicDownloadEngine;
  })();
  try{return await vicEngineInitPromise;}catch(error){vicEngineInitPromise=null;vicDownloadEngine=null;throw error;}
}
async function vicAnalyzeDownloadedAudio(song) {
  if(!song||(!window.AudioContext&&!window.webkitAudioContext)||Number(song.file_size||0)>8*1024*1024||Number(song.duration||0)>300)return;
  if(vicCategoryTags(song).length)return;
  try{
    const rec=await vicDownloadEngine.getOfflineSong(String(song.id))||await vicDownloadEngine.getOfflineSong(song.id);if(!rec?.audioBlob)return;
    const Ctx=window.AudioContext||window.webkitAudioContext;const ctx=new Ctx();
    const buffer=await ctx.decodeAudioData(await rec.audioBlob.arrayBuffer());const channel=buffer.getChannelData(0);
    const stride=Math.max(1,Math.floor(channel.length/120000));let energy=0,crossings=0,previous=0,count=0;
    for(let i=0;i<channel.length;i+=stride){const v=channel[i];energy+=v*v;if((v>=0)!==(previous>=0))crossings++;previous=v;count++;}
    const rms=Math.sqrt(energy/Math.max(1,count)),zcr=crossings/Math.max(1,count);
    if(rms<0.075&&zcr<0.055){song.mood=[...(song.mood||[]),'Calm'];song.audio_analysis_hint='calm_candidate';}else song.audio_analysis_hint='unmatched';
    await ctx.close().catch(()=>{});
    const saved=readJSON('vic-sound-audio-analysis-v1',{});saved[songKey(song.id)]={rms,zcr,hint:song.audio_analysis_hint,analysedAt:new Date().toISOString()};writeJSON('vic-sound-audio-analysis-v1',saved);saveLocalData();renderHome();
  }catch(_){song.audio_analysis_hint='unavailable';}
}
async function vicOnDownloadComplete(event) {
  if(event.songId!=null)state.downloaded.add(songKey(event.songId));
  const completedSong=state.songs.find(s=>songKey(s.id)===songKey(event.songId));if(completedSong)await vicAnalyzeDownloadedAudio(completedSong);
  const release=state.releases.find(r=>songKey(r.id)===songKey(event.releaseId));
  if(!release)return;
  const songs=vicReleaseSongs(release); const statuses=await Promise.all(songs.map(s=>vicDownloadEngine.getStatus(s.id)));
  const complete=songs.length>0&&statuses.every(s=>s.state==='completed');
  if(complete&&release.publish_destination==='latest'){
    VIC_LATEST_COMPLETE.add(songKey(release.id));writeJSON('vic-sound-latest-complete-v1',[...VIC_LATEST_COMPLETE]);
    const ordered=songs.slice().sort((a,b)=>(a.disc_number||1)-(b.disc_number||1)||(a.track_number||0)-(b.track_number||0));
    const rest=state.songs.filter(s=>!ordered.some(x=>songKey(x.id)===songKey(s.id)));
    state.songs=[...ordered,...rest];saveLocalData();renderHome();
  }
  if(complete&&release.publish_destination==='home') VIC_HOME_RELEASES.add(songKey(release.id));
}
async function vicReconcileCompletedReleases(){
  if(!vicDownloadEngine)return;
  let changed=false;
  for(const release of state.releases.filter(r=>r.status==='published'&&r.publish_destination==='latest')){
    const songs=vicReleaseSongs(release);if(!songs.length)continue;
    const statuses=await Promise.all(songs.map(song=>vicDownloadEngine.getStatus(song.id)));
    if(statuses.every(status=>status.state==='completed')&&!VIC_LATEST_COMPLETE.has(songKey(release.id))){VIC_LATEST_COMPLETE.add(songKey(release.id));changed=true;}
  }
  if(changed)writeJSON('vic-sound-latest-complete-v1',[...VIC_LATEST_COMPLETE]);
  renderHome();renderLatest();
}
async function vicGetDownloadState(song) { try { await vicEngineInit(); const s=await vicDownloadEngine.getStatus(song.id);return {...s,bytes:Number(s.bytes??s.receivedBytes??0),total:Number(s.total??s.expectedBytes??0),percent:Number(s.percent??s.progress??0)}; } catch (_) { return {state:'not_downloaded',percent:0,bytes:0,total:0}; } }
async function getDownloadedSongs() {
  state.downloaded.clear();
  try { await vicEngineInit(); for(const song of state.songs){const status=await vicDownloadEngine.getStatus(song.id);if(status.state==='completed')state.downloaded.add(songKey(song.id));} } catch (_) {}
  updateOfflineCount();return state.downloaded;
}
prepareOfflineMusic = async function() {
  if(!navigator.onLine||vicHomePaused)return;
  try {
    await vicEngineInit();
    const homeReleases=state.releases.filter(r=>r.status==='published'&&r.publish_destination==='home');
    for(const release of homeReleases){const songs=vicReleaseSongs(release);if(songs.length)await vicDownloadEngine.enqueueRelease(release,songs,'home');}
  } catch(error) { console.warn('Home offline preparation is unavailable.',error); }
  updateOfflineCount();
};
updateOfflineCount = async function(){
  const card=byId('offlineCard'),status=byId('offlineStatus'),count=byId('offlineCount'),message=byId('offlineMessage'),percentNode=byId('offlinePercent');
  if(!count)return;
  const homeSongs=state.songs.filter(s=>vicHomeSongIds().has(songKey(s.id)));
  let done=0,bytes=0,totalBytes=0,active=0,failed=0,paused=0;
  try{await vicEngineInit();for(const s of homeSongs){const st=await vicDownloadEngine.getStatus(s.id);if(st.state==='completed'){done++;state.downloaded.add(songKey(s.id));}if(st.state==='failed')failed++;if(st.state==='paused')paused++;bytes+=Number(st.bytes??st.receivedBytes??0);totalBytes+=Number(st.total??st.expectedBytes??0);if(['requested','queued','downloading','started','validating'].includes(st.state))active++;}}catch(_){}
  count.textContent=`${done} of ${homeSongs.length} songs`;
  const pct=totalBytes?Math.min(100,Math.floor(bytes/totalBytes*100)):(homeSongs.length?Math.floor(done/homeSongs.length*100):0);
  card?.style.setProperty('--offline-progress',`${pct}%`);byId('offlineRing')?.style.setProperty('--ring-progress',`${pct*3.6}deg`);card?.classList.toggle('is-complete',homeSongs.length>0&&done===homeSongs.length);card?.classList.toggle('is-preparing',active>0||done>0&&done<homeSongs.length);
  if(percentNode)percentNode.textContent=homeSongs.length&&done===homeSongs.length?'↓':`${pct}%`;
  if(!homeSongs.length){if(status)status.textContent='No Home releases yet';if(message)message.textContent='Published Home releases will appear here.';}
  else if(done===homeSongs.length){if(status)status.textContent='Offline';if(message)message.textContent='All Home music is saved for offline listening.';}
  else if(active){if(status)status.textContent='Downloading music';if(message)message.textContent=`${pct}% downloaded · ${active} track${active===1?'':'s'} in progress.`;}
  else if(failed||paused){if(status)status.textContent='Download stopped';if(message)message.textContent='Some Home downloads need a retry. Tap this card to continue.';}
  else {if(status)status.textContent=navigator.onLine?'Ready to prepare offline music':'Offline';if(message)message.textContent=navigator.onLine?'Home releases download automatically in the background.':'Connect to the internet to continue downloading.';}
};

loadSong = async function(song,shouldPlay=true,{keepQueue=false}={}) {
  if(!song)return;
  setCurrentSong(song);
  try {
    await vicEngineInit();
    const cached=await vicDownloadEngine.getOfflineSong(String(song.id))||await vicDownloadEngine.getOfflineSong(song.id);
    if(audio._objectURL){URL.revokeObjectURL(audio._objectURL);audio._objectURL=null;}
    if(cached?.audioBlob){audio._objectURL=URL.createObjectURL(cached.audioBlob);audio.src=audio._objectURL;}
    else {
      if(!navigator.onLine){notify('This song is not downloaded yet. Connect to the internet to play it.');return;}
      const media=await vicFetchJSON(VIC_PRODUCTION_API.media,{method:'POST',body:JSON.stringify({asset:'audio',songId:song.id})});
      audio.src=media.url;
    }
    audio.load();if(shouldPlay)await audio.play();
  } catch(error){state.playing=false;notify(navigator.onLine?'This song could not be played. Please try again.':'No network connection. Turn on your data or connect to Wi-Fi.');}
  updatePlayer();
};

function vicReleaseProgress(release) {
  const songs=vicReleaseSongs(release);return Promise.all(songs.map(s=>vicGetDownloadState(s))).then(rows=>{const done=rows.filter(x=>x.state==='completed').length;const active=rows.some(x=>['requested','queued','downloading','started','validating'].includes(x.state));const bytes=rows.reduce((n,x)=>n+(x.bytes||0),0),total=rows.reduce((n,x)=>n+(x.total||0),0);return {songs,rows,done,totalSongs:songs.length,active,complete:songs.length>0&&done===songs.length,failed:rows.some(x=>x.state==='failed'),paused:rows.some(x=>x.state==='paused'),percent:total?Math.floor(bytes/total*100):(songs.length?Math.floor(done/songs.length*100):0),bytes,total};});}

renderLatest = function() {
  const box = byId('latestList');
  if (!box) return;

  const releases = state.releases.filter(release =>
    release.status === 'published' &&
    release.publish_destination === 'latest' &&
    !VIC_LATEST_COMPLETE.has(songKey(release.id))
  );

  if (!releases.length) {
    const waiting = !vicReleasesFetched && !state.releases.length;
    const offlineError = vicCatalogueFetchError && !state.releases.length;

    box.innerHTML = `
      <div class="empty-state">
        <b>${waiting ? 'Loading published releases…' : offlineError ? 'Connect to the internet' : 'No release yet'}</b>
        <span>${waiting ? 'Checking for new music.' : offlineError ? 'Reconnect to load Latest releases.' : 'New published releases will appear here.'}</span>
      </div>`;
    return;
  }

  // DISPLAY RELEASES IMMEDIATELY.
  box.innerHTML = releases.map(release => {
    const songs = vicReleaseSongs(release);
    const count = songs.length ||
      Number(release.song_count || release.track_count || 0);

    return `
      <article class="release-card"
        data-release-card="${escapeHTML(release.id)}">

        <img class="release-cover"
          src="${escapeHTML(release.cover_url || VIC_DEFAULT_COVER)}"
          alt="">

        <div class="release-info">
          <h3>${escapeHTML(release.title || 'Untitled release')}</h3>
          <p>${escapeHTML(release.release_type || 'Release')}</p>
          <p>♬ ${count} songs</p>
          <p>▣ ${escapeHTML(release.release_date || '')}</p>

          <div data-release-action-container="${escapeHTML(release.id)}">
            <button class="release-action"
              data-release-download="${escapeHTML(release.id)}">
              ⇩ Download
            </button>
          </div>
        </div>

        <span style="color:var(--muted)">›</span>
      </article>`;
  }).join('');

  // CHECK DOWNLOAD STATUS IN THE BACKGROUND.
  // These checks must never delay release-card display.
  releases.forEach(release => {
    vicReleaseProgress(release).then(progress => {
      const target = Array.from(
        box.querySelectorAll('[data-release-action-container]')
      ).find(element =>
        element.dataset.releaseActionContainer === String(release.id)
      );

      if (!target) return;

      let action = '';

      if (progress.complete) {
        action = '<span class="release-action">✓ Completed</span>';
      } else if (progress.active) {
        action = `<button class="release-action"
          data-release-download="${escapeHTML(release.id)}">Ⅱ Pause</button>
          <small class="download-progress-label">${progress.percent}% · ${progress.done}/${progress.totalSongs} tracks</small>`;
      } else if (progress.paused) {
        action = `<button class="release-action"
          data-release-download="${escapeHTML(release.id)}">▶ Resume</button>
          <small class="download-progress-label">Paused · ${progress.percent}%</small>`;
      } else if (progress.failed) {
        action = `<button class="release-action"
          data-release-download="${escapeHTML(release.id)}">↻ Retry</button>
          <small class="download-progress-label">Download stopped. Tap to retry.</small>`;
      } else {
        action = `<button class="release-action"
          data-release-download="${escapeHTML(release.id)}">⇩ Download</button>`;
      }

      target.innerHTML = action;
    }).catch(error => {
      console.warn('Release download status unavailable:', error);
    });
  });
};

  renderLatest();updateOfflineCount();
};

/* DJ requests are sent to /api/chat, whose active dj_configuration row in Supabase
   supplies all instructions and behaviour. The Listener makes no DJ decisions. */
applyDJProfile = function(profile={}){state.djProfile={name:safe(profile.name||'VIC-SOUND DJ'),subtitle:safe(profile.subtitle||'Your personal music companion'),cover:safe(profile.cover_url||profile.cover||VIC_DJ_DEFAULT_COVER)};[byId('favoriteDjCover'),byId('djCoverLarge')].forEach(el=>{if(el){el.style.backgroundImage=`linear-gradient(0deg,rgba(0,0,0,.12),rgba(0,0,0,.12)),url("${state.djProfile.cover.replace(/["\\]/g,'')}")`;el.style.backgroundSize='cover';el.style.backgroundPosition='center';el.classList.add('has-dj-cover');}});const a=$('.favorite-dj-card h2'),b=$('.favorite-dj-card p'),c=$('#djOverlay .overlay-head b'),d=$('#djOverlay .overlay-head small');if(a)a.textContent=state.djProfile.name;if(b)b.textContent=state.djProfile.subtitle;if(c)c.textContent=state.djProfile.name;if(d)d.textContent=state.djProfile.subtitle;};
loadDJProfile = async function(){applyDJProfile({name:'VIC-SOUND DJ',subtitle:'Your personal music companion'});return state.djProfile;};
playDJNow = function(){openDJ();};
autoDJRecommendation = function(){};
ensureDJPlaybackControls = function(){};
updateDJPlaybackControls = function(){};
openDJ = function(){byId('djOverlay')?.classList.add('open');byId('djOverlay')?.setAttribute('aria-hidden','false');state.djOpen=true;};
closeDJ = function(){stopVoice();byId('djOverlay')?.classList.remove('open');byId('djOverlay')?.setAttribute('aria-hidden','true');state.djOpen=false;};
command = async function(text){
  const value=safe(text).trim();if(!value||state.djBusy)return;
  if(!navigator.onLine){if(byId('djReply'))byId('djReply').textContent='No network connection. Turn on your data or connect to Wi-Fi.';return;}
  state.djBusy=true;const send=byId('djSend');if(send)send.disabled=true;if(byId('djReply'))byId('djReply').textContent='';
  vicDJMessages.push({role:'user',content:value});if(vicDJMessages.length>20)vicDJMessages=vicDJMessages.slice(-20);
  try{
    const context={currentSong:getCurrentSong()?{id:getCurrentSong().id,title:getCurrentSong().title,artist:getCurrentSong().artist}:null,screen:state.screen,playing:!audio.paused,queue:state.queue.map(e=>{const s=getSong(e.id);return s?{id:s.id,title:s.title,artist:s.artist}:null;}).filter(Boolean)};
    const result=await vicFetchJSON(VIC_PRODUCTION_API.djChat,{method:'POST',body:JSON.stringify({messages:vicDJMessages,listeningContext:context})});
    if(typeof result.reply!=='string'||!result.reply.trim())throw new Error('');
    vicDJMessages.push({role:'assistant',content:result.reply});if(byId('djReply'))byId('djReply').textContent='';
    await speakDJText(result.reply);
  }catch(error){vicDJMessages.pop();if(byId('djReply'))byId('djReply').textContent=navigator.onLine?'I can’t respond right now. Please try again.':'No network connection. Turn on your data or connect to Wi-Fi.';}
  finally{state.djBusy=false;if(send)send.disabled=false;}
};
function vicVisualBars(){return byId('djVoiceVisualizer')?.querySelectorAll('i')||[];}
function vicAnimateAnalyser(analyser,kind){const bars=vicVisualBars();const data=new Uint8Array(analyser.frequencyBinCount);const loop=()=>{if(!analyser||!bars.length)return;analyser.getByteFrequencyData(data);bars.forEach((bar,i)=>{const v=data[Math.floor(i/Math.max(1,bars.length)*data.length)]||0;bar.style.transform=`scaleY(${Math.max(.08,v/255)})`;});const frame=requestAnimationFrame(loop);if(kind==='voice')vicDJVoiceFrame=frame;else vicDJMicFrame=frame;};loop();}
async function speakDJText(text){
  if(!navigator.onLine){if(byId('djReply'))byId('djReply').textContent='No network connection. Turn on your data or connect to Wi-Fi.';return false;}
  try{
    const response=await fetch(VIC_PRODUCTION_API.djVoice,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});
    if(!response.ok)throw Error('voice');const blob=await response.blob();if(!blob.size)throw Error('voice');
    if(vicDJVoiceUrl)URL.revokeObjectURL(vicDJVoiceUrl);vicDJVoiceUrl=URL.createObjectURL(blob);
    const voice=new Audio(vicDJVoiceUrl);window.vicDJVoiceAudio=voice;
    try{vicDJVoiceContext=new (window.AudioContext||window.webkitAudioContext)();const source=vicDJVoiceContext.createMediaElementSource(voice);vicDJVoiceAnalyser=vicDJVoiceContext.createAnalyser();vicDJVoiceAnalyser.fftSize=128;source.connect(vicDJVoiceAnalyser);vicDJVoiceAnalyser.connect(vicDJVoiceContext.destination);vicAnimateAnalyser(vicDJVoiceAnalyser,'voice');}catch(_){}
    await voice.play();await new Promise(resolve=>{voice.onended=resolve;voice.onerror=resolve;});
    cancelAnimationFrame(vicDJVoiceFrame);vicVisualBars().forEach(b=>b.style.transform='scaleY(.08)');if(vicDJVoiceContext){await vicDJVoiceContext.close().catch(()=>{});vicDJVoiceContext=null;}
    return true;
  }catch(error){cancelAnimationFrame(vicDJVoiceFrame);if(byId('djReply'))byId('djReply').textContent='I can’t speak right now. Please try again.';return false;}
}
function stopVoice(){if(vicDJRecognition){try{vicDJRecognition.stop();}catch(_){}vicDJRecognition=null;}if(vicDJMicStream){vicDJMicStream.getTracks().forEach(t=>t.stop());vicDJMicStream=null;}cancelAnimationFrame(vicDJMicFrame);vicVisualBars().forEach(b=>b.style.transform='scaleY(.08)');}
async function startVoice(){
  if(!navigator.onLine){if(byId('djReply'))byId('djReply').textContent='No network connection. Turn on your data or connect to Wi-Fi.';return;}
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech){if(byId('djReply'))byId('djReply').textContent='Voice input is not available on this browser. You can type your request.';return;}
  if(vicDJRecognition){stopVoice();return;}
  try{
    vicDJMicStream=await navigator.mediaDevices.getUserMedia({audio:true});vicDJMicContext=new (window.AudioContext||window.webkitAudioContext)();const source=vicDJMicContext.createMediaStreamSource(vicDJMicStream);const analyser=vicDJMicContext.createAnalyser();analyser.fftSize=128;source.connect(analyser);vicAnimateAnalyser(analyser,'mic');
    const recognition=new Speech();vicDJRecognition=recognition;recognition.lang='en-NG';recognition.interimResults=true;recognition.continuous=false;let finalText='';const input=byId('djInput');
    recognition.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)finalText+=t+' ';else interim+=t;}if(input)input.value=(finalText+interim).trim();};
    recognition.onerror=()=>{stopVoice();if(byId('djReply'))byId('djReply').textContent='I couldn’t hear that clearly. Please try again.';};
    recognition.onend=async()=>{const text=(finalText||(input?.value||'')).trim();stopVoice();if(vicDJMicContext){await vicDJMicContext.close().catch(()=>{});vicDJMicContext=null;}if(text){if(input)input.value='';await command(text);}};
    recognition.start();if(byId('djReply'))byId('djReply').textContent='Listening…';
  }catch(error){stopVoice();if(byId('djReply'))byId('djReply').textContent='Microphone access is unavailable. You can type your request.';}
}
setupVoice=function(){const mic=byId('djMic');if(mic&&!mic.dataset.bound){mic.dataset.bound='1';mic.addEventListener('click',startVoice);} };

/* Notifications: OneSignal is used only when the Creator-supplied public App ID and
   SDK are present. Browser permission alone is not reported as a push subscription. */
setNotifications=async function(enabled){
  const checkbox=byId('notificationSwitch');
  if(!enabled){try{await window.VIC_ONESIGNAL?.User?.PushSubscription?.optOut?.();}catch(_){}state.notifications=false;if(checkbox)checkbox.checked=false;localStorage.setItem(VIC_CONFIG.STORAGE.notifications,'false');notify('Release notifications turned off.');return;}
  if(!navigator.onLine){if(checkbox)checkbox.checked=false;notify('No network connection. Turn on your data or connect to Wi-Fi.');return;}
  try{
    const OS=window.VIC_ONESIGNAL;if(!OS){if(checkbox)checkbox.checked=false;notify('Notifications are not connected yet.');return;}
    await OS.Notifications.requestPermission();
    const permission=window.Notification?.permission==='granted';if(!permission)throw Error('permission');
    await OS.User.PushSubscription.optIn();const opted=OS.User.PushSubscription.optedIn===true;
    state.notifications=opted;if(checkbox)checkbox.checked=opted;localStorage.setItem(VIC_CONFIG.STORAGE.notifications,String(opted));notify(opted?'Release notifications enabled.':'Notifications could not be enabled.');
  }catch(_){state.notifications=false;if(checkbox)checkbox.checked=false;notify('Notifications could not be enabled. Please try again.');}
};

/* Monetization module is deliberately independent. Creator and provider inventory
   use the same placements. Empty placements remain hidden; downloads are not gated. */
async function loadMonetizationSettings(){
  const engine=window.VicSoundMonetizationEngine;if(!engine)return null;
  const supplied=window.VicSoundMonetizationConfig||{};engine.configure(supplied);
  const slots={'navigation':byId('navigationAdPlacement'),'home-top':byId('homeAdPlacement'),'favorites-top':byId('favoritesAdPlacement'),'latest-top':byId('latestAdPlacement'),'bottom':byId('bottomAdPlacement'),'listening':byId('listeningAdPlacement'),'download':byId('downloadAdPlacement')};
  for(const [name,slot] of Object.entries(slots)){if(slot)await engine.mount(name,slot,{screen:state.screen});}
  return engine.getConfig();
}

/* Existing event handlers remain in place; bind new mic controls after the DOM exists. */

init = async function() {
  // 1. Prepare the existing Listener interface.
  vicOfflineCardMarkup();
  getAnonymousId();
  loadLocalData();
  bindEvents();
  setupVoice();

  renderHome();
  renderFavorites();
  renderLatest();
  updateDots();
  updateModeButtons();

  // 2. Fetch published releases and songs FIRST.
  await loadReleases();
  await loadSongs();

  // 3. Build the queue from the retrieved catalogue.
  if (state.songs.length) {
    makeQueue(filteredSongs(), {
      type: 'catalogue',
      label: 'Your Music'
    });
  }

  // 4. Continue the existing download-engine setup.
  try {
    await vicEngineInit();
  } catch (error) {
    console.warn('Download engine initialization failed.', error);
  }

  await getDownloadedSongs();
  await loadDJProfile();
  await vicReconcileCompletedReleases();

  // 5. Preserve the existing supporting initialization.
  vicLoadPublicCovers();
  await loadMonetizationSettings();
  await vicInitOneSignal();

  if (state.songs.length) {
    makeQueue(filteredSongs(), {
      type: 'catalogue',
      label: 'Your Music'
    });
  }

  if (navigator.onLine) prepareOfflineMusic();

  if ('storage' in navigator && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  // 6. Refresh catalogue when the internet returns.
  window.addEventListener('online', async () => {
    await loadReleases();
    await loadSongs();
    vicLoadPublicCovers();
    await loadMonetizationSettings();
    prepareOfflineMusic();
  });

  window.addEventListener('offline', () => {
    updateOfflineCount();
  });

  setupBackNavigation();
};


// Initialise OneSignal only when the Creator supplies the public application ID.
async function vicInitOneSignal(){
  const appId=window.VIC_ONESIGNAL_APP_ID; if(!appId)return false;
  try{
    window.OneSignalDeferred=window.OneSignalDeferred||[];
    if(!window.OneSignal){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';script.defer=true;script.onload=resolve;script.onerror=reject;document.head.appendChild(script);});}
    await new Promise(resolve=>window.OneSignalDeferred.push(async OneSignal=>{try{await OneSignal.init({appId,serviceWorkerPath:'/push/onesignal/OneSignalSDKWorker.js',serviceWorkerParam:{scope:'/push/onesignal/'}});window.VIC_ONESIGNAL=OneSignal;state.notifications=OneSignal.User.PushSubscription.optedIn===true;if(byId('notificationSwitch'))byId('notificationSwitch').checked=state.notifications;}catch(_){}resolve();}));return Boolean(window.VIC_ONESIGNAL);
  }catch(_){return false;}
}
// Initial page wiring additions.
if(byId('notificationSwitch'))byId('notificationSwitch').checked=false;
window.VicSoundListener=Object.assign(window.VicSoundListener||{},{connectBackend,loadSongs,loadReleases,loadDJProfile,loadMonetizationSettings,playDJNow,playSongById,toggleFavorite,openCollection,setNotifications,command,getState:()=>state,downloadEngine:()=>vicDownloadEngine,monetizationEngine:()=>window.VicSoundMonetizationEngine});
init();
