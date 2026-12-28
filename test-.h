<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>VIC-SOUND Listener</title>
<style>
  :root { --bg:#0b0d10; --bg2:#0f1419; --card:#161a20; --text:#e8edf2; --muted:#9aa6b2;
          --neon:#39ff14; --ok:#39ff14; --fail:#ff5c5c; --warn:#ffd166; --info:#5dade2;
          --line:#232a33; --line2:#2c3540; }
  * { box-sizing:border-box; }
  html, body { margin:0; padding:0; background:var(--bg); color:var(--text); }
  body { font:16px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding-bottom:130px; }
  h1 { font-size:1.15rem; margin:14px 12px 6px; color:var(--neon); letter-spacing:.02em; }
  h2 { font-size:.9rem; margin:0 0 8px; color:var(--neon); font-weight:800;
       text-transform:uppercase; letter-spacing:.06em; }
  .container { padding:0 12px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px;
          padding:12px; margin:0 0 12px; }
  label { display:block; margin:8px 0 4px; color:var(--muted); font-size:.85rem; font-weight:600; }
  button { width:100%; min-height:48px; padding:12px; border-radius:10px; border:1px solid var(--neon);
    background:var(--neon); color:#001600; font:inherit; font-weight:800; font-size:.95rem;
    cursor:pointer; margin:8px 0 0; letter-spacing:.02em; }
  button.secondary { background:transparent; border-color:var(--line2); color:var(--text); }
  button:disabled { opacity:.45; cursor:not-allowed; }
  .hint { color:var(--muted); font-size:.78rem; }
  .row { display:flex; gap:8px; flex-wrap:wrap; }
  .row > * { flex:1 1 140px; }
  .badge { display:inline-block; padding:2px 7px; border-radius:5px; font-size:.7rem;
           font-weight:800; letter-spacing:.03em; background:#232a33; color:var(--muted); }
  .badge.PASS { color:var(--ok); }
  .badge.FAIL { color:var(--fail); }
  .badge.WARN { color:var(--warn); }
  .badge.INFO, .badge.PENDING, .badge.SKIPPED, .badge.BLOCKED { color:var(--muted); }

  #tabs { display:flex; position:sticky; top:0; z-index:30; background:#000;
          border-bottom:1px solid var(--line); }
  #tabs button { flex:1; margin:0; border-radius:0; border:0; border-bottom:3px solid transparent;
                 background:transparent; color:var(--muted); padding:14px 8px; min-height:52px;
                 font-weight:800; letter-spacing:.05em; font-size:.88rem; }
  #tabs button.active { color:var(--neon); border-bottom-color:var(--neon); }

  .tabpage { display:none; }
  .tabpage.active { display:block; }

  .release-card { border:1px solid var(--line); border-radius:12px; padding:12px;
                  margin:0 0 12px; background:var(--card); }
  .release-head { display:flex; gap:10px; align-items:flex-start; }
  .release-cover { width:72px; height:72px; border-radius:9px; flex:0 0 auto;
                   background:#0a0d11 center/cover no-repeat; border:1px solid var(--line2);
                   display:flex; align-items:center; justify-content:center;
                   color:var(--muted); font-size:.7rem; overflow:hidden; }
  .release-cover img { width:100%; height:100%; object-fit:cover; }
  .release-meta { flex:1; min-width:0; }
  .release-meta .rtitle { font-weight:800; font-size:1rem; color:var(--text); }
  .release-meta .rsub { color:var(--muted); font-size:.8rem; margin-top:2px; }

  .track-row { display:flex; gap:10px; align-items:center; padding:10px 6px;
               border-top:1px solid var(--line); cursor:pointer; }
  .track-row:first-child { border-top:0; }
  .track-row .tnum { width:22px; text-align:right; color:var(--muted); font-weight:800; font-size:.85rem; }
  .track-row .tinfo { flex:1; min-width:0; }
  .track-row .ttitle { font-weight:700; font-size:.92rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .track-row .tsub { color:var(--muted); font-size:.75rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .track-row .tstatus { font-size:.7rem; font-weight:800; padding:2px 6px; border-radius:5px; background:#232a33; color:var(--muted); white-space:nowrap; }
  .track-row .tstatus.cached { color:var(--ok); }
  .track-row .tstatus.downloading { color:var(--info); }
  .track-row .tstatus.failed { color:var(--fail); }

  .download-progress { height:5px; background:var(--bg2); border-radius:3px; overflow:hidden; margin-top:6px; }
  .download-progress > div { height:100%; background:var(--neon); width:0%; transition:none; }

  #mini {
    position:fixed; left:0; right:0; bottom:0; z-index:80;
    background:#0a0d11; border-top:2px solid var(--neon);
    padding:8px 10px; display:none;
  }
  #mini.show { display:block; }
  #mini .m-row { display:flex; gap:10px; align-items:center; }
  #mini .m-cover { width:44px; height:44px; border-radius:7px; background:#161a20 center/cover no-repeat;
                   border:1px solid var(--line2); flex:0 0 auto; overflow:hidden; }
  #mini .m-cover img { width:100%; height:100%; object-fit:cover; }
  #mini .m-text { flex:1; min-width:0; }
  #mini .m-title { font-weight:800; font-size:.9rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  #mini .m-artist { font-size:.75rem; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  #mini .m-btn { width:46px; height:46px; border-radius:50%; border:1px solid var(--neon);
                 background:var(--neon); color:#001600; font-size:1.1rem; font-weight:800;
                 cursor:pointer; display:flex; align-items:center; justify-content:center; margin:0; }
  #mini .m-progress { height:4px; background:var(--bg2); margin-top:6px; border-radius:2px; overflow:hidden; }
  #mini .m-progress > div { height:100%; background:var(--neon); width:0%; }

  #fullPlayer {
    position:fixed; inset:0; z-index:200; background:#000;
    display:none; flex-direction:column; padding:16px;
  }
  #fullPlayer.open { display:flex; }
  #fpTop { display:flex; align-items:center; justify-content:space-between; }
  #fpClose { width:44px; height:44px; border-radius:50%; background:var(--card);
             border:1px solid var(--line2); color:var(--text); font-size:1.2rem; margin:0; }
  #fpLyricsBtn { width:auto; min-height:44px; padding:8px 14px; margin:0; font-size:.85rem; }
  #fpCover { width:100%; max-width:340px; aspect-ratio:1/1; margin:14px auto 8px;
             background:#161a20 center/cover no-repeat; border-radius:14px;
             border:1px solid var(--line2); overflow:hidden; }
  #fpCover img { width:100%; height:100%; object-fit:cover; }
  #fpTitle { font-weight:800; font-size:1.15rem; margin:8px 0 2px; text-align:center;
             white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  #fpArtist { color:var(--muted); text-align:center; font-size:.9rem; }
  #fpTimeline { width:100%; margin:16px 0 0; accent-color:var(--neon); }
  #fpTimes { display:flex; justify-content:space-between; color:var(--muted); font-size:.8rem; margin-top:-4px; }
  #fpControls { display:flex; gap:14px; justify-content:center; margin-top:14px; }
  #fpControls button { width:66px; height:66px; border-radius:50%; margin:0; font-size:1.3rem;
                       background:var(--card); border:1px solid var(--line2); color:var(--text); }
  #fpControls button.main { background:var(--neon); color:#001600; border-color:var(--neon); width:78px; height:78px; font-size:1.6rem; }

  #lyricsPanel {
    position:fixed; inset:0; z-index:220; background:#0b0d10;
    display:none; flex-direction:column; padding:14px;
  }
  #lyricsPanel.open { display:flex; }
  #lpTop { display:flex; justify-content:space-between; align-items:center; }
  #lpClose { width:44px; height:44px; border-radius:50%; background:var(--card);
             border:1px solid var(--line2); color:var(--text); font-size:1.2rem; margin:0; }
  #lpTitle { font-weight:800; margin:6px 0; text-align:center; }
  #lpBody { flex:1; overflow:auto; padding:12px 6px; }
  #lpBody .line { padding:6px 4px; cursor:pointer; color:var(--muted); font-size:1rem; }
  #lpBody .line.current { color:var(--neon); font-weight:800; }
  #lpBody .word { display:inline-block; padding:3px 6px; margin:2px 3px; border-radius:6px;
                  cursor:pointer; color:var(--muted); }
  #lpBody .word.current { color:#001600; background:var(--neon); font-weight:800; }
  #lpBody .plain { white-space:pre-wrap; color:var(--text); }
  #lpTimeline { width:100%; accent-color:var(--neon); margin-top:8px; }
  #lpTimes { display:flex; justify-content:space-between; color:var(--muted); font-size:.8rem; }
  #lpControls { display:flex; gap:12px; justify-content:center; margin-top:10px; }
  #lpControls button { width:60px; height:60px; border-radius:50%; margin:0; font-size:1.2rem;
                       background:var(--card); border:1px solid var(--line2); color:var(--text); }
  #lpControls button.main { background:var(--neon); color:#001600; border-color:var(--neon); width:72px; height:72px; font-size:1.4rem; }

  #logBody { max-height:70vh; overflow:auto; background:#0a0d11; border:1px solid var(--line);
             border-radius:10px; padding:9px; font:12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
             white-space:pre-wrap; word-break:break-word; }
  .log-line { padding:1px 0; }
  .log-line.PASS { color:#7be0a4; }
  .log-line.FAIL { color:#ff8a7a; }
  .log-line.WARN { color:#ffd166; }
  .log-line.INFO { color:#9aa6b2; }
  .log-line.PENDING { color:#5dade2; }
  .log-line.SKIPPED { color:#7a8390; }
  .log-line.BLOCKED { color:#c98adf; }

  #toast {
    position:fixed; left:12px; right:12px; bottom:140px; z-index:400;
    background:#0c2a0c; border:2px solid var(--neon); border-radius:12px;
    padding:12px; color:var(--ok); font-weight:800; font-size:.9rem;
    text-align:center; box-shadow:0 4px 20px #0008; display:none;
  }
  #toast.show { display:block; }
  #toast.error { background:#2a0c0c; border-color:var(--fail); color:var(--fail); }

  @media (min-width:900px) { .container { max-width:820px; margin:0 auto; } }
</style>
</head>
<body>

<div id="tabs">
  <button data-tab="home" class="active">Home</button>
  <button data-tab="latest">Latest</button>
  <button data-tab="log">Log</button>
</div>

<div class="tabpage active" id="tab-home">
  <div class="container">
    <h1>Home</h1>
    <p class="hint" id="homeHint">Loading published Home releases…</p>
    <div id="homeList"></div>
  </div>
</div>

<div class="tabpage" id="tab-latest">
  <div class="container">
    <h1>Latest</h1>
    <p class="hint" id="latestHint">Loading published Latest releases…</p>
    <div id="latestList"></div>
  </div>
</div>

<div class="tabpage" id="tab-log">
  <div class="container">
    <h1>Log</h1>
    <div class="card">
      <div id="logBody"></div>
      <div class="row" style="margin-top:8px">
        <button class="secondary" id="btnCopyLogs">Copy Logs</button>
        <button class="secondary" id="btnDownloadLogs">Download Logs</button>
        <button class="secondary" id="btnClearLogs">Clear Logs</button>
      </div>
    </div>
  </div>
</div>

<div id="mini">
  <div class="m-row">
    <div class="m-cover" id="mCover"></div>
    <div class="m-text">
      <div class="m-title" id="mTitle">—</div>
      <div class="m-artist" id="mArtist">—</div>
    </div>
    <button class="m-btn" id="mPlay">▶</button>
  </div>
  <div class="m-progress"><div id="mProgress"></div></div>
</div>

<div id="fullPlayer">
  <div id="fpTop">
    <button id="fpClose">✕</button>
    <button id="fpLyricsBtn" class="secondary">Show Lyrics</button>
  </div>
  <div id="fpCover"></div>
  <div id="fpTitle">—</div>
  <div id="fpArtist">—</div>
  <input id="fpTimeline" type="range" min="0" max="0" step="0.01" value="0">
  <div id="fpTimes"><span id="fpCur">0:00</span><span id="fpTot">0:00</span></div>
  <div id="fpControls">
    <button id="fpPrev">⏮</button>
    <button id="fpPlay" class="main">▶</button>
    <button id="fpNext">⏭</button>
  </div>
</div>

<div id="lyricsPanel">
  <div id="lpTop">
    <button id="lpClose">✕</button>
    <div class="hint">Lyrics</div>
    <div style="width:44px"></div>
  </div>
  <div id="lpTitle">—</div>
  <div id="lpBody"></div>
  <input id="lpTimeline" type="range" min="0" max="0" step="0.01" value="0">
  <div id="lpTimes"><span id="lpCur">0:00</span><span id="lpTot">0:00</span></div>
  <div id="lpControls">
    <button id="lpPlay" class="main">▶</button>
  </div>
</div>

<div id="toast"></div>

<audio id="audio" preload="auto"></audio>

<script>
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var state = {
    releases: [],
    homeIds: [],
    latestIds: [],
    songsByRelease: {},
    coversByRelease: {},
    queue: [],
    activeJob: null,
    paused: false,
    rangeSupported: null,
    current: { song: null, release: null, audioUrl: null, isLocalBlob: false, queue: [], queueIndex: -1 },
    log: [],
    db: null
  };

  var audio = $("audio");
  var audioObjectUrl = null;
  var currentAbort = null;

  /* ============== LOG ============== */
  function now() { return new Date().toISOString(); }
  function log(stage, who, status, message) {
    state.log.push({ time: now(), stage: stage, who: who || "-", status: status, message: message });
    renderLog();
  }
  function renderLog() {
    var el = $("logBody");
    if (!el) return;
    el.innerHTML = "";
    for (var i = 0; i < state.log.length; i++) {
      var e = state.log[i];
      var d = document.createElement("div");
      d.className = "log-line " + e.status;
      d.textContent = "[" + e.time + "] [" + e.stage + "] [" + e.who + "] " + e.status + ": " + e.message;
      el.appendChild(d);
    }
    el.scrollTop = el.scrollHeight;
  }
  function toast(msg, isErr) {
    var t = $("toast");
    t.textContent = msg;
    t.className = isErr ? "show error" : "show";
    clearTimeout(toast._h);
    toast._h = setTimeout(function () { t.className = ""; }, 3500);
  }

  /* ============== INDEXEDDB ============== */
  var DB_NAME = "vic-sound-listener";
  var DB_VERSION = 1;
  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!("indexedDB" in window)) return reject(new Error("indexedDB unavailable"));
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("releases")) db.createObjectStore("releases", { keyPath: "id" });
        if (!db.objectStoreNames.contains("songs")) db.createObjectStore("songs", { keyPath: "id" });
        if (!db.objectStoreNames.contains("markers")) db.createObjectStore("markers", { keyPath: "k" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("idb open failed")); };
    });
  }
  function tx(store, mode) { return state.db.transaction(store, mode).objectStore(store); }
  function dbGet(store, key) {
    return new Promise(function (resolve, reject) {
      var req = tx(store, "readonly").get(key);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function dbPut(store, value) {
    return new Promise(function (resolve, reject) {
      var req = tx(store, "readwrite").put(value);
      req.onsuccess = function () { resolve(true); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function dbAllKeys(store) {
    return new Promise(function (resolve, reject) {
      var out = [];
      var req = tx(store, "readonly").openCursor();
      req.onsuccess = function () {
        var c = req.result;
        if (c) { out.push(c.key); c.continue(); }
        else resolve(out);
      };
      req.onerror = function () { reject(req.error); };
    });
  }

  /* ============== API ============== */
  function apiGet(path) {
    return fetch(path, { cache: "no-store" }).then(function (res) {
      return res.text().then(function (txt) {
        var body = {};
        try { body = txt ? JSON.parse(txt) : {}; } catch (_) {}
        return { ok: res.ok, status: res.status, body: body };
      });
    });
  }
  function apiPost(path, payload) {
    return fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (txt) {
        var body = {};
        try { body = txt ? JSON.parse(txt) : {}; } catch (_) {}
        return { ok: res.ok, status: res.status, body: body };
      });
    });
  }

  /* ============== STARTUP ============== */
  async function startup() {
    log("startup", "-", "INFO", "Listener starting");
    log("startup", "-", "WARN", "Browser storage is not permanent — the OS or user can clear IndexedDB.");
    try {
      state.db = await openDB();
      log("startup", "-", "PASS", "IndexedDB opened");
    } catch (e) {
      log("startup", "-", "FAIL", "IndexedDB unavailable: " + (e && e.message ? e.message : e));
      $("homeHint").textContent = "Storage unavailable — music cannot be cached offline.";
      return;
    }

    try {
      var relRes = await apiGet("/api/releases");
      if (!relRes.ok) {
        log("fetch-releases", "-", "FAIL", "GET /api/releases HTTP " + relRes.status);
        await offlineView();
        return;
      }
      var releases = Array.isArray(relRes.body.releases) ? relRes.body.releases : [];
      log("fetch-releases", "-", "PASS", "GET /api/releases returned " + releases.length + " release(s)");
      if (releases.length === 0) {
        log("fetch-releases", "-", "WARN",
          "0 releases returned — the API only returns published releases. Drafts do not appear here.");
        $("homeHint").textContent = "No published Home releases yet.";
        $("latestHint").textContent = "No published Latest releases yet.";
        return;
      }
      state.releases = releases;

      for (var i = 0; i < releases.length; i++) {
        var rel = releases[i];
        if (!rel.id) { log("fetch-releases", "-", "WARN", "release without id skipped"); continue; }
        if (rel.status !== "published") {
          log("fetch-releases", rel.title || rel.id, "WARN", "status=" + rel.status + " — hidden"); continue;
        }
        if (rel.publish_destination !== "home" && rel.publish_destination !== "latest") {
          log("fetch-releases", rel.title || rel.id, "WARN",
            "unexpected publish_destination=" + rel.publish_destination + " — hidden"); continue;
        }
        var songRes = await apiGet("/api/songs?release_id=" + encodeURIComponent(rel.id));
        if (!songRes.ok) {
          log("fetch-songs", rel.title || rel.id, "FAIL", "HTTP " + songRes.status);
          state.songsByRelease[rel.id] = []; continue;
        }
        var songs = Array.isArray(songRes.body.songs) ? songRes.body.songs : [];
        songs.sort(function (a, b) {
          var da = Number(a.disc_number) || 1;
          var dbn = Number(b.disc_number) || 1;
          if (da !== dbn) return da - dbn;
          return (Number(a.track_number) || 0) - (Number(b.track_number) || 0);
        });
        state.songsByRelease[rel.id] = songs.map(function (s) {
          return Object.assign({}, s, { cached: false, cacheFailed: false, downloading: false });
        });
        log("fetch-songs", rel.title || rel.id,
          songs.length ? "PASS" : "WARN",
          songs.length + " song(s)");
      }

      // Load already-cached songs from IndexedDB
      var cachedIds = await dbAllKeys("songs");
      for (var rid in state.songsByRelease) {
        var list = state.songsByRelease[rid];
        for (var j = 0; j < list.length; j++) {
          if (cachedIds.indexOf(list[j].id) !== -1) {
            var rec = await dbGet("songs", list[j].id);
            if (rec && rec.audioBlob && rec.audioByteLength > 0) {
              list[j].cached = true;
              log("indexeddb", list[j].title || ("song " + list[j].id), "I
