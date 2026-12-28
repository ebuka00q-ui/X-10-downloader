<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>VIC-SOUND Creator Catalog</title>
<style>
  :root {
    --bg:#0b0d10; --bg2:#0f1419; --card:#161a20; --text:#e8edf2; --muted:#9aa6b2;
    --neon:#39ff14; --ok:#39ff14; --fail:#ff5c5c; --warn:#ffd166; --info:#5dade2;
    --line:#232a33; --line2:#2c3540; --danger:#c0392b;
  }
  * { box-sizing:border-box; }
  html, body { margin:0; padding:0; background:var(--bg); color:var(--text); }
  body { font:16px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding-bottom:60px; }
  h1 { font-size:1.25rem; margin:16px 12px 4px; color:var(--neon); letter-spacing:.02em; }
  h2 { font-size:.95rem; margin:0 0 10px; color:var(--neon); font-weight:800; text-transform:uppercase; letter-spacing:.06em; }
  h3 { font-size:.9rem; margin:12px 0 6px; color:var(--muted); }
  .container { padding:0 12px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:14px; margin:0 0 12px; }
  label { display:block; margin:10px 0 4px; color:var(--muted); font-size:.85rem; font-weight:600; }
  input, select, textarea { width:100%; padding:12px; border-radius:10px; border:1px solid var(--line2);
    background:var(--bg2); color:var(--text); font:inherit; font-size:16px; }
  textarea { min-height:90px; resize:vertical; }
  button { width:100%; min-height:52px; padding:14px; border-radius:12px; border:1px solid var(--neon);
    background:var(--neon); color:#001600; font:inherit; font-weight:800; font-size:1rem;
    cursor:pointer; margin:10px 0 0; letter-spacing:.02em; }
  button.secondary { background:transparent; border-color:var(--line2); color:var(--text); }
  button.danger { background:var(--danger); border-color:var(--danger); color:#fff; }
  button:disabled { opacity:.45; cursor:not-allowed; }
  .hint { color:var(--muted); font-size:.82rem; }
  .row { display:flex; gap:10px; flex-wrap:wrap; }
  .row > * { flex:1 1 160px; }
  .status { margin-top:10px; padding:10px 12px; border-radius:10px; background:var(--bg2);
    border:1px solid var(--line); font-weight:800; font-size:.9rem; }
  .status.PASS { color:var(--ok); border-color:var(--ok); }
  .status.FAIL { color:var(--fail); border-color:var(--fail); }
  .status.WARN, .status.WARNING { color:var(--warn); border-color:var(--warn); }
  .status.INFO, .status.PENDING, .status.SKIPPED, .status.NOT_TESTED { color:var(--muted); }

  /* Login overlay */
  #loginOverlay {
    position:fixed; inset:0; z-index:9999; background:#000e;
    display:flex; align-items:center; justify-content:center; padding:20px;
  }
  #loginBox {
    background:var(--card); border:1px solid var(--neon);
    border-radius:16px; padding:24px 20px; width:100%; max-width:380px;
  }
  #loginBox h2 { color:var(--neon); text-align:center; font-size:1.1rem; margin:0 0 16px; }
  #loginBox input { margin-bottom:12px; }

  /* Tracks list */
  .track-list { display:flex; flex-direction:column; gap:8px; }
  .track-item {
    display:flex; align-items:center; gap:10px; padding:10px;
    background:var(--bg2); border:2px solid var(--line2); border-radius:12px;
    cursor:pointer; transition:none;
  }
  .track-item.selected { border-color:var(--neon); background:#16241a; }
  .track-item .thumb {
    width:48px; height:48px; border-radius:8px; flex-shrink:0;
    background:var(--card) center/cover no-repeat;
    border:1px solid var(--line2); display:flex; align-items:center; justify-content:center;
    font-size:.7rem; color:var(--muted);
  }
  .track-item .thumb img { width:100%; height:100%; object-fit:cover; border-radius:8px; }
  .track-item .meta { flex:1; min-width:0; }
  .track-item .meta .title { font-weight:700; font-size:.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .track-item .meta .sub { font-size:.78rem; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .track-item .remove {
    background:transparent; border:1px solid var(--danger); color:var(--fail);
    padding:8px 12px; min-height:0; font-size:.8rem; margin:0; border-radius:8px;
  }

  /* Edit panel */
  #editPanel { display:none; }
  #editPanel.active { display:block; }
  .cover-preview {
    width:100%; max-width:200px; aspect-ratio:1/1; margin:10px auto;
    border-radius:12px; background:var(--bg2) center/cover no-repeat;
    border:1px solid var(--line2); display:flex; align-items:center;
    justify-content:center; color:var(--muted); font-size:.8rem;
  }
  .cover-preview img { width:100%; height:100%; object-fit:cover; border-radius:12px; }
  .lyrics-panel { margin-top:10px; }
  .lyrics-panel .hint { margin-top:4px; }

  /* Publish modals */
  .modal-backdrop {
    position:fixed; inset:0; z-index:9000; background:#000c;
    display:none; align-items:center; justify-content:center; padding:20px;
  }
  .modal-backdrop.open { display:flex; }
  .modal {
    background:var(--card); border:1px solid var(--neon);
    border-radius:16px; padding:20px; width:100%; max-width:420px;
  }
  .modal h3 { color:var(--neon); margin:0 0 12px; font-size:1rem; text-align:center; }
  .dest-option {
    background:var(--bg2); border:2px solid var(--line2); border-radius:12px;
    padding:16px; margin:8px 0; text-align:center; cursor:pointer; font-weight:800;
    font-size:1rem;
  }
  .dest-option:hover, .dest-option:focus { border-color:var(--neon); background:#16241a; }

  /* Toast notifications (two separate messages) */
  #toast {
    position:fixed; left:12px; right:12px; bottom:16px; z-index:9500;
    background:#0c2a0c; border:2px solid var(--neon); border-radius:14px;
    padding:16px; color:var(--ok); font-weight:800; font-size:.95rem;
    text-align:center; box-shadow:0 4px 20px #0008;
    display:none;
  }
  #toast.show { display:block; }
  #toast.error { background:#2a0c0c; border-color:var(--fail); color:var(--fail); }

  /* Storage overview */
  .storage-card { margin-bottom:10px; }
  .bucket-line { display:flex; justify-content:space-between; gap:8px;
    padding:6px 0; border-bottom:1px solid var(--line); font-size:.88rem; }
  .bucket-line:last-child { border-bottom:0; }
  .bucket-line .k { color:var(--muted); }
  .bucket-line .v { text-align:right; word-break:break-word; }
  .history-source { font-size:.75rem; color:var(--muted); margin:6px 0 2px; font-weight:800; text-transform:uppercase; letter-spacing:.05em; }
  .history-entry { border:1px solid var(--line); border-radius:10px; padding:10px; margin:6px 0;
    background:var(--bg2); font-size:.85rem; }
  .history-entry .htitle { font-weight:800; color:var(--neon); }
  .history-entry .hmeta { color:var(--muted); font-size:.78rem; margin-top:2px; }

  /* Log */
  #log { max-height:340px; overflow:auto; background:var(--bg2); border:1px solid var(--line);
    border-radius:10px; padding:10px; font:12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space:pre-wrap; word-break:break-word; }
  .log-line { padding:1px 0; }
  .log-line.PASS { color:#7be0a4; }
  .log-line.FAIL { color:#ff8a7a; }
  .log-line.WARN { color:#ffd166; }
  .log-line.INFO { color:#9aa6b2; }
  .log-line.PENDING { color:#5dade2; }

  @media (min-width:900px) {
    .two-col { display:grid; grid-template-columns:1fr 1fr; gap:12px; align-items:start; }
  }
</style>
</head>
<body>

<!-- ============ LOGIN OVERLAY ============ -->
<div id="loginOverlay">
  <div id="loginBox">
    <h2>VIC-SOUND Creator Catalog</h2>
    <label for="pw">Creator password</label>
    <input id="pw" type="password" autocomplete="off" placeholder="CREATOR_ACCESS_PASSWORD">
    <button id="btnLogin">Verify</button>
    <div id="loginStatus" class="status NOT_TESTED">Enter the Creator password.</div>
  </div>
</div>

<!-- ============ MAIN APP (hidden until login) ============ -->
<div id="app" style="display:none">

  <h1>VIC-SOUND Creator</h1>
  <div class="container">

    <!-- Upload -->
    <div class="card">
      <h2>Upload Music</h2>
      <button id="btnUpload">Upload Music</button>
      <input id="fileInput" type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.webm" multiple hidden>
      <p class="hint">Select one or more audio files. Files are added to the list below and are not uploaded until you press Publish.</p>
      <p class="hint" id="uploadSummary">No tracks selected.</p>
    </div>

    <!-- Track list + shared edit panel -->
    <div class="card">
      <h2>Tracks</h2>
      <p class="hint">Tap a track to edit it. Only one editor is shown at a time.</p>
      <div id="trackList" class="track-list"></div>
      <p class="hint" id="trackHint" style="margin-top:10px">No tracks yet.</p>
    </div>

    <div id="editPanel" class="card">
      <h2>Edit Track</h2>
      <p class="hint" id="editWhich">Editing: —</p>
      <label>Title</label>
      <input id="eTitle">
      <label>Artist</label>
      <input id="eArtist">
      <label>Cover image (JPEG, PNG or WebP)</label>
      <input id="eCover" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp">
      <div class="cover-preview" id="eCoverPreview">No cover</div>

      <div class="lyrics-panel">
        <label>Lyrics (plain text or display of imported JSON)</label>
        <textarea id="eLyricsText" placeholder="Type or paste lyrics. If you import JSON, the words are displayed here."></textarea>
        <label>Import timestamped lyrics JSON</label>
        <input id="eLyricsJson" type="file" accept=".json,application/json">
        <p class="hint" id="eLyricsHint">No JSON imported.</p>
        <p class="hint" id="eLyricsWarn"></p>
      </div>
    </div>

    <!-- Release settings -->
    <div class="card">
      <h2>Release Settings</h2>
      <label>Release title</label>
      <input id="rTitle" placeholder="Defaults to first track title">
      <div class="row">
        <div><label>Artist</label><input id="rArtist" placeholder="Defaults to first track artist"></div>
        <div><label>Release date</label><input id="rDate" type="date"></div>
      </div>
      <div class="row">
        <div><label>Genre</label><input id="rGenre" placeholder="e.g. Afrobeats"></div>
        <div><label>Mood</label><input id="rMood" placeholder="e.g. Energetic"></div>
      </div>
      <div class="row">
        <div>
          <label>Release type</label>
          <select id="rType" disabled><option value="">—</option></select>
        </div>
        <div>
          <label>Release cover (optional)</label>
          <input id="rCover" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp">
        </div>
      </div>
      <label>Description</label>
      <textarea id="rDesc" placeholder="Optional"></textarea>
    </div>

    <!-- Publish -->
    <div class="card">
      <h2>Publish</h2>
      <button id="btnPublish" disabled>Publish</button>
      <div id="publishStatus" class="status NOT_TESTED">Not tested.</div>
    </div>

    <!-- Storage overview -->
    <div class="card storage-card">
      <h2>Storage — Music</h2>
      <div id="musicStorageBody" class="hint">Not checked.</div>
    </div>
    <div class="card storage-card">
      <h2>Storage — Cover</h2>
      <div id="coverStorageBody" class="hint">Not checked.</div>
    </div>
    <div class="card storage-card">
      <h2>Publishing History</h2>
      <div id="historyBody" class="hint">No history yet.</div>
    </div>

    <!-- Log -->
    <div class="card">
      <h2>Diagnostic Log</h2>
      <div id="log"></div>
      <div class="row" style="margin-top:8px">
        <button class="secondary" id="btnCopyLogs">Copy Logs</button>
        <button class="secondary" id="btnDownloadLogs">Download Logs</button>
        <button class="secondary" id="btnClearLogs">Clear Logs</button>
      </div>
    </div>

  </div>
</div>

<!-- ============ DESTINATION MODAL ============ -->
<div id="destModal" class="modal-backdrop">
  <div class="modal">
    <h3>Choose Publishing Destination</h3>
    <div class="dest-option" data-dest="home" tabindex="0">Home</div>
    <div class="dest-option" data-dest="latest" tabindex="0">Latest</div>
    <button class="secondary" id="btnDestCancel">Cancel</button>
  </div>
</div>

<!-- ============ PASSWORD MODAL ============ -->
<div id="pwModal" class="modal-backdrop">
  <div class="modal">
    <h3>Confirm Creator Password</h3>
    <label>Creator password</label>
    <input id="pwModalInput" type="password" autocomplete="off">
    <div class="row">
      <button id="btnPwVerify">Verify</button>
      <button class="secondary" id="btnPwCancel">Cancel</button>
    </div>
    <div id="pwModalStatus" class="status NOT_TESTED">Not verified.</div>
  </div>
</div>

<!-- ============ TOAST ============ -->
<div id="toast"></div>

<script>
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var state = {
    authed: false,
    pw: null,                 // kept in memory during the session only
    tracks: [],               // [{ id, title, artist, file, coverFile, coverPreviewUrl, lyricsText, lyricsJson, lyricsFormat }]
    selectedTrackId: null,
    publishHistory: [],       // [{ releaseId, title, type, date, destination, trackCount, songIds, when }]
    logEntries: [],
    bucketInfo: { musicBucketName: null, coversBucketName: null }
  };
  var trackSeq = 0;

  /* ---------- LOG ---------- */
  function now() { return new Date().toISOString(); }
  function log(stage, who, status, message) {
    state.logEntries.push({ time: now(), stage: stage, who: who || "-", status: status, message: message });
    renderLog();
  }
  function renderLog() {
    var el = $("log");
    el.innerHTML = "";
    for (var i = 0; i < state.logEntries.length; i++) {
      var e = state.logEntries[i];
      var div = document.createElement("div");
      div.className = "log-line " + e.status;
      div.textContent = "[" + e.time + "] [" + e.stage + "] [" + e.who + "] " + e.status + ": " + e.message;
      el.appendChild(div);
    }
    el.scrollTop = el.scrollHeight;
  }

  function toast(message, isError) {
    var t = $("toast");
    t.textContent = message;
    t.className = isError ? "show error" : "show";
    clearTimeout(toast._h);
    toast._h = setTimeout(function () { t.className = ""; }, 4500);
  }

  function setStatus(id, text, status) {
    var el = $(id);
    el.textContent = text;
    el.className = "status " + status;
  }

  /* ---------- API HELPERS ---------- */
  function apiCall(action, payload) {
    return fetch("/api/idrive-lab-storage", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-creator-password": state.pw || "" },
      body: JSON.stringify(Object.assign({ action: action }, payload || {}))
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { ok: res.ok, status: res.status, data: body };
      });
    }).catch(function (err) {
      return { ok: false, status: 0, error: err.name + ": " + err.message };
    });
  }

  function creatorCall(path, method, body, pwOverride) {
    var pw = pwOverride || state.pw || "";
    var headers = { "x-creator-password": pw };
    var opts = { method: method, headers: headers };
    if (body !== undefined) { headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function (err) {
      return { ok: false, status: 0, error: err.name + ": " + err.message };
    });
  }

  /* ---------- LOGIN ---------- */
  $("btnLogin").addEventListener("click", function () {
    var pw = $("pw").value;
    if (!pw) { setStatus("loginStatus", "Enter the Creator password.", "FAIL"); return; }
    setStatus("loginStatus", "Verifying…", "PENDING");
    fetch("/api/idrive-lab-storage", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-creator-password": pw },
      body: JSON.stringify({ action: "config-status" })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) {
          var err = body.error || ("HTTP " + res.status);
          setStatus("loginStatus", "FAIL — " + err, "FAIL");
          log("login", "-", "FAIL", err);
          return;
        }
        state.authed = true;
        state.pw = pw;
        state.bucketInfo.musicBucketName = body.musicBucketName || null;
        state.bucketInfo.coversBucketName = body.coversBucketName || null;
        $("loginOverlay").style.display = "none";
        $("app").style.display = "block";
        log("login", "-", "PASS", "creator password accepted; config-status 200");
        log("config", "-", "INFO", "musicBucket=" + (state.bucketInfo.musicBucketName || "missing") +
          "; coversBucket=" + (state.bucketInfo.coversBucketName || "missing"));
        refreshStorageOverview();
        refreshHistory();
        updateReleaseTypeOptions();
      });
    }).catch(function (err) {
      setStatus("loginStatus", "FAIL — " + err.name + ": " + err.message, "FAIL");
      log("login", "-", "FAIL", err.name + ": " + err.message);
    });
  });

  
  /* ---------- TRACK MANAGEMENT ---------- */
  $("btnUpload").addEventListener("click", function () { $("fileInput").click(); });

  $("fileInput").addEventListener("change", function () {
    var files = $("fileInput").files;
    if (!files || !files.length) return;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var title = f.name.replace(/\.[^.]+$/, "");
      var t = {
        id: "t" + (++trackSeq),
        title: title,
        artist: "",
        file: f,
        coverFile: null,
        coverPreviewUrl: null,
        lyricsText: "",
        lyricsJson: null,
        lyricsFormat: null
      };
      state.tracks.push(t);
      log("upload", title, "INFO", "added " + f.name + " (" + fmtBytes(f.size) + ")");
    }
    $("fileInput").value = "";
    renderTrackList();
    updateReleaseTypeOptions();
    if (!state.selectedTrackId && state.tracks.length) {
      selectTrack(state.tracks[0].id);
    }
  });

  function fmtBytes(b) {
    if (b >= 1048576) return (b/1048576).toFixed(2) + " MB";
    if (b >= 1024) return (b/1024).toFixed(1) + " KB";
    return b + " B";
  }

  function findTrack(id) {
    for (var i = 0; i < state.tracks.length; i++) if (state.tracks[i].id === id) return state.tracks[i];
    return null;
  }

  function renderTrackList() {
    var el = $("trackList");
    el.innerHTML = "";
    if (!state.tracks.length) {
      $("trackHint").textContent = "No tracks yet.";
      $("uploadSummary").textContent = "No tracks selected.";
      return;
    }
    $("trackHint").textContent = state.tracks.length + " track(s). Tap a track to edit it.";
    $("uploadSummary").textContent = state.tracks.length + " track(s) in pre-upload list. Not uploaded yet.";
    state.tracks.forEach(function (t, i) {
      var row = document.createElement("div");
      row.className = "track-item" + (t.id === state.selectedTrackId ? " selected" : "");
      row.setAttribute("data-track-id", t.id);
      var thumb = document.createElement("div");
      thumb.className = "thumb";
      if (t.coverPreviewUrl) {
        var img = document.createElement("img");
        img.src = t.coverPreviewUrl;
        thumb.appendChild(img);
      } else {
        thumb.textContent = "no img";
      }
      var meta = document.createElement("div");
      meta.className = "meta";
      meta.innerHTML = '<div class="title">' + escapeHtml((i+1) + ". " + (t.title || "(untitled)")) + '</div>' +
                       '<div class="sub">' + escapeHtml((t.artist || "—") + " · " + fmtBytes(t.file.size) + " · " + (t.file.name || "")) + '</div>';
      var rm = document.createElement("button");
      rm.className = "remove";
      rm.textContent = "Remove";
      rm.addEventListener("click", function (ev) {
        ev.stopPropagation();
        removeTrack(t.id);
      });
      row.appendChild(thumb);
      row.appendChild(meta);
      row.appendChild(rm);
      row.addEventListener("click", function () { selectTrack(t.id); });
      el.appendChild(row);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c];
    });
  }

  function removeTrack(id) {
    var idx = state.tracks.findIndex(function (t) { return t.id === id; });
    if (idx === -1) return;
    var removed = state.tracks[idx];
    state.tracks.splice(idx, 1);
    if (state.selectedTrackId === id) {
      state.selectedTrackId = state.tracks.length ? state.tracks[0].id : null;
      if (state.selectedTrackId) selectTrack(state.selectedTrackId);
      else closeEditPanel();
    }
    renderTrackList();
    updateReleaseTypeOptions();
    log("upload", removed.title, "INFO", "removed from pre-upload list");
  }

  /* ---------- SHARED EDIT PANEL ---------- */
  function selectTrack(id) {
    var t = findTrack(id);
    if (!t) return;
    state.selectedTrackId = id;
    $("editPanel").classList.add("active");
    $("editWhich").textContent = "Editing: " + (t.title || "(untitled)");
    $("eTitle").value = t.title;
    $("eArtist").value = t.artist;
    $("eLyricsText").value = t.lyricsText;
    if (t.coverPreviewUrl) {
      $("eCoverPreview").innerHTML = '<img src="' + t.coverPreviewUrl + '">';
    } else {
      $("eCoverPreview").textContent = "No cover";
    }
    $("eLyricsHint").textContent = t.lyricsFormat === "json"
      ? "Timestamped JSON imported (" + (t.lyricsJson && t.lyricsJson.words ? t.lyricsJson.words.length : "?") + " words). Kept for saving."
      : "No JSON imported.";
    $("eLyricsWarn").textContent = "";
    renderTrackList();  // re-render to update highlight
  }
  function closeEditPanel() {
    $("editPanel").classList.remove("active");
    state.selectedTrackId = null;
    renderTrackList();
  }

  function bindEditField(inputId, setter) {
    $(inputId).addEventListener("input", function () {
      var t = state.selectedTrackId ? findTrack(state.selectedTrackId) : null;
      if (!t) return;
      setter(t, $(inputId).value);
      // Update title label in list without re-rendering the whole thing to keep focus.
      if (inputId === "eTitle") {
        $("editWhich").textContent = "Editing: " + (t.title || "(untitled)");
        renderTrackList();
      }
    });
  }
  bindEditField("eTitle", function (t, v) { t.title = v; });
  bindEditField("eArtist", function (t, v) { t.artist = v; });
  bindEditField("eLyricsText", function (t, v) { t.lyricsText = v; });

  $("eCover").addEventListener("change", function () {
    var t = state.selectedTrackId ? findTrack(state.selectedTrackId) : null;
    if (!t) return;
    var f = $("eCover").files && $("eCover").files[0];
    if (!f) return;
    var ext = (f.name.split(".").pop() || "").toLowerCase();
    if (["jpg","jpeg","png","webp"].indexOf(ext) === -1) {
      log("cover", t.title, "FAIL", "unsupported cover extension: " + ext);
      toast("Unsupported cover file type: " + ext, true);
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      log("cover", t.title, "FAIL", "cover too large: " + fmtBytes(f.size));
      toast("Cover exceeds 10 MB.", true);
      return;
    }
    t.coverFile = f;
    if (t.coverPreviewUrl) URL.revokeObjectURL(t.coverPreviewUrl);
    t.coverPreviewUrl = URL.createObjectURL(f);
    $("eCoverPreview").innerHTML = '<img src="' + t.coverPreviewUrl + '">';
    renderTrackList();
    log("cover", t.title, "PASS", "cover selected for track");
    $("eCover").value = "";
  });

  $("eLyricsJson").addEventListener("change", function () {
    var t = state.selectedTrackId ? findTrack(state.selectedTrackId) : null;
    if (!t) return;
    var f = $("eLyricsJson").files && $("eLyricsJson").files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || "");
      var v = validateLyricsJson(text);
      if (!v.ok) {
        $("eLyricsHint").textContent = "";
        $("eLyricsWarn").textContent = "Import failed: " + v.message;
        log("lyrics", t.title, "FAIL", "JSON import failed: " + v.message);
        $("eLyricsJson").value = "";
        return;
      }
      t.lyricsJson = v.parsed;
      t.lyricsFormat = "json";
      // Display readable words without timestamps in the text area.
      t.lyricsText = v.words.map(function (w) { return w.text; }).join(" ");
      $("eLyricsText").value = t.lyricsText;
      $("eLyricsHint").textContent = "Timestamped JSON imported (" + v.words.length + " words). Original JSON preserved for saving.";
      $("eLyricsWarn").textContent = "";
      log("lyrics", t.title, "PASS", "JSON imported: " + v.words.length + " words");
      $("eLyricsJson").value = "";
    };
    reader.onerror = function () {
      $("eLyricsWarn").textContent = "File read error.";
      log("lyrics", t.title, "FAIL", "file read error");
      $("eLyricsJson").value = "";
    };
    reader.readAsText(f);
  });

  
  /* ---------- LYRIC JSON VALIDATION ---------- */
  // Compatible with the Listener's parseLyrics(song):
  //   root array OR object with "words" array.
  //   Each word: start/end seconds + text (or alternates).
  function validateLyricsJson(text) {
    if (!text || !text.trim()) return { ok: false, message: "Empty file." };
    var parsed;
    try { parsed = JSON.parse(text); }
    catch (e) { return { ok: false, message: "Invalid JSON: " + e.message }; }
    var rawWords;
    if (Array.isArray(parsed)) rawWords = parsed;
    else if (parsed && typeof parsed === "object" && Array.isArray(parsed.words)) rawWords = parsed.words;
    else return { ok: false, message: 'JSON must be an array of words, or an object with a "words" array.' };
    if (rawWords.length === 0) return { ok: false, message: "No words in JSON." };
    var words = [];
    var errors = [];
    for (var i = 0; i < rawWords.length; i++) {
      var w = rawWords[i];
      if (!w || typeof w !== "object") { errors.push("word " + i + " is not an object"); continue; }
      var s = pick(w, ["start", "startTime", "start_time"]);
      var e = pick(w, ["end", "endTime", "end_time"]);
      var t = pick(w, ["text", "word"]);
      if (typeof s !== "number" || typeof e !== "number") errors.push("word " + i + ": start/end must be numbers (seconds)");
      else if (e < s) errors.push("word " + i + ": end < start");
      if (typeof t !== "string" || !t.length) errors.push("word " + i + ": text/word must be a non-empty string");
      words.push({ start: s, end: e, text: t });
      if (errors.length > 5) { errors.push("(more errors…)"); break; }
    }
    if (errors.length) return { ok: false, message: errors.join("; ") };
    var sizeBytes = new Blob([text]).size;
    if (sizeBytes > 100000) return { ok: false, message: "JSON is " + sizeBytes + " bytes; api/songs.js limit is 100 KB." };
    return { ok: true, words: words, parsed: parsed, message: "Valid — " + words.length + " words, " + sizeBytes + " bytes." };
  }
  function pick(obj, keys) {
    for (var i = 0; i < keys.length; i++) if (Object.prototype.hasOwnProperty.call(obj, keys[i])) return obj[keys[i]];
    return undefined;
  }

  /* ---------- RELEASE TYPE OPTIONS ---------- */
  function updateReleaseTypeOptions() {
    var sel = $("rType");
    sel.innerHTML = "";
    if (state.tracks.length === 1) {
      var opt = document.createElement("option");
      opt.value = "single"; opt.textContent = "Single";
      sel.appendChild(opt);
      sel.disabled = false;
      log("release", "-", "INFO", "release type locked to single (1 track)");
    } else if (state.tracks.length > 1) {
      ["ep", "album"].forEach(function (v) {
        var opt = document.createElement("option");
        opt.value = v; opt.textContent = v === "ep" ? "EP" : "Album";
        sel.appendChild(opt);
      });
      sel.disabled = false;
    } else {
      sel.disabled = true;
    }
    $("btnPublish").disabled = state.tracks.length === 0;
  }

  /* ---------- STORAGE OVERVIEW ---------- */
  function refreshStorageOverview() {
    $("musicStorageBody").textContent = "Checking…";
    $("coverStorageBody").textContent = "Checking…";

    // Music
    renderStorageCard("musicStorageBody", "music", state.bucketInfo.musicBucketName);
    renderStorageCard("coverStorageBody", "covers", state.bucketInfo.coversBucketName);
  }

  function renderStorageCard(targetId, asset, bucketName) {
    var el = $(targetId);
    el.innerHTML = "";
    if (!bucketName) {
      el.innerHTML = '<div class="bucket-line"><span class="k">Bucket</span><span class="v">unavailable</span></div>' +
        '<div class="hint">Env var not set on server. Storage is not configured for ' + asset + '.</div>';
      return;
    }
    var card = document.createElement("div");
    card.innerHTML =
      '<div class="bucket-line"><span class="k">Bucket</span><span class="v">' + escapeHtml(bucketName) + '</span></div>' +
      '<div class="bucket-line"><span class="k">Status</span><span class="v" id="' + targetId + '_status">checking…</span></div>' +
      '<div class="bucket-line"><span class="k">Objects (source: IDrive)</span><span class="v" id="' + targetId + '_count">checking…</span></div>' +
      '<div class="bucket-line"><span class="k">Total size (source: IDrive)</span><span class="v" id="' + targetId + '_size">checking…</span></div>';
    el.appendChild(card);

    // Server-test to confirm access
    apiCall("server-test", { asset: asset === "music" ? "music" : "cover" }).then(function (r) {
      var statusEl = document.getElementById(targetId + "_status");
      if (!r.ok) {
        statusEl.textContent = "access: FAIL (" + (r.error || "unknown") + ")";
        statusEl.style.color = "var(--fail)";
        log("storage", asset, "FAIL", "server-test: " + (r.error || "unknown"));
        return;
      }
      var stages = r.data.results || [];
      var failed = stages.filter(function (s) { return s.status === "FAIL"; });
      if (failed.length) {
        statusEl.textContent = "access: FAIL (see log)";
        statusEl.style.color = "var(--fail)";
        failed.forEach(function (s) {
          log("storage", asset, "FAIL", s.stage + " — " + (s.error ? (s.error.message || "") : ""));
        });
      } else {
        statusEl.textContent = "access: PASS";
        statusEl.style.color = "var(--ok)";
        log("storage", asset, "PASS", "server-test all stages passed");
      }
    });

    // Bucket stats — count and size, honest source label
    apiCall("bucket-stats", {}).then(function (r) {
      var countEl = document.getElementById(targetId + "_count");
      var sizeEl = document.getElementById(targetId + "_size");
      if (!r.ok) {
        countEl.textContent = "unavailable (" + (r.error || "unknown") + ")";
        sizeEl.textContent = "unavailable";
        log("storage", asset, "WARN", "bucket-stats: " + (r.error || "unknown"));
        return;
      }
      var entry = (r.data.buckets || []).filter(function (b) { return b.asset === (asset === "music" ? "music" : "cover"); })[0];
      if (!entry) {
        countEl.textContent = "unavailable";
        sizeEl.textContent = "unavailable";
        return;
      }
      if (entry.error) {
        countEl.textContent = "unavailable (" + (entry.error.message || "error") + ")";
        sizeEl.textContent = "unavailable";
        log("storage", asset, "WARN", "bucket-stats entry error: " + (entry.error.message || ""));
        return;
      }
      countEl.textContent = (entry.truncated ? "≥ " : "") + entry.count + " object(s)";
      sizeEl.textContent = (entry.truncated ? "≥ " : "") + fmtBytes(entry.totalBytes) +
        (entry.truncated ? " (listing capped)" : "");
      log("storage", asset, "PASS", "bucket-stats: " + entry.count + " object(s), " + fmtBytes(entry.totalBytes) +
        (entry.truncated ? " (truncated)" : ""));
    });
  }

    // Two sources, both labeled:
  //  - "Supabase": from GET /api/releases with password (real server data)
  //  - "Browser session": what this page has published since load
  function refreshHistory() {
    var el = $("historyBody");
    el.innerHTML = "";
    var wrapper = document.createElement("div");

    var sbSection = document.createElement("div");
    sbSection.innerHTML = '<div class="history-source">Supabase (source: GET /api/releases)</div>';
    var sbList = document.createElement("div");
    sbSection.appendChild(sbList);
    wrapper.appendChild(sbSection);

    var jsSection = document.createElement("div");
    jsSection.style.marginTop = "14px";
    jsSection.innerHTML = '<div class="history-source">JavaScript (source: this browser session)</div>';
    var jsList = document.createElement("div");
    if (state.publishHistory.length === 0) {
      jsList.innerHTML = '<div class="hint">No releases published from this page yet.</div>';
    } else {
      state.publishHistory.forEach(function (h) {
        var d = document.createElement("div");
        d.className = "history-entry";
        d.innerHTML =
          '<div class="htitle">' + escapeHtml(h.title) + '</div>' +
          '<div class="hmeta">type=' + escapeHtml(h.type) +
          ' · date=' + escapeHtml(h.date || "—") +
          ' · destination=' + escapeHtml(h.destination) +
          ' · tracks=' + h.trackCount +
          ' · releaseId=' + escapeHtml(String(h.releaseId)) + '</div>';
        jsList.appendChild(d);
      });
    }
    jsSection.appendChild(jsList);
    wrapper.appendChild(jsSection);

    el.appendChild(wrapper);

    // Call Supabase
    creatorCall("/api/releases", "GET").then(function (r) {
      if (!r.ok) {
        sbList.innerHTML = '<div class="hint">unavailable: ' + escapeHtml(r.data && r.data.error ? r.data.error : ("HTTP " + r.status)) + '</div>';
        log("history", "-", "WARN", "GET /api/releases failed: " + (r.data && r.data.error ? r.data.error : ("HTTP " + r.status)));
        return;
      }
      var releases = r.data.releases || r.data.release || [];
      if (!Array.isArray(releases)) releases = [];
      if (releases.length === 0) {
        sbList.innerHTML = '<div class="hint">No releases returned by API.</div>';
        return;
      }
      // Show most recent first
      releases.slice().reverse().forEach(function (rel) {
        var d = document.createElement("div");
        d.className = "history-entry";
        var trackCount = null;
        if (typeof rel.track_count === "number") trackCount = rel.track_count;
        else if (Array.isArray(rel.songs)) trackCount = rel.songs.length;
        d.innerHTML =
          '<div class="htitle">' + escapeHtml(rel.title || "(untitled)") + '</div>' +
          '<div class="hmeta">type=' + escapeHtml(rel.release_type || "—") +
          ' · date=' + escapeHtml(rel.release_date || "—") +
          ' · destination=' + escapeHtml(rel.publish_destination || "—") +
          ' · status=' + escapeHtml(rel.status || "—") +
          ' · tracks=' + (trackCount === null ? "?" : trackCount) +
          ' · id=' + escapeHtml(String(rel.id)) + '</div>';
        sbList.appendChild(d);
      });
    });
  }

  /* ---------- PUBLISH FLOW ---------- */
  var pendingDestination = null;

  $("btnPublish").addEventListener("click", function () {
    if (!state.authed) { toast("Authenticate first.", true); return; }
    if (state.tracks.length === 0) { toast("Add at least one track.", true); return; }
    var releaseTitle = $("rTitle").value.trim() || state.tracks[0].title;
    var releaseArtist = $("rArtist").value.trim() || state.tracks[0].artist;
    if (!releaseTitle) { toast("Release title is required.", true); return; }
    if (!releaseArtist) { toast("Release artist is required.", true); return; }
    $("destModal").classList.add("open");
  });

  Array.prototype.forEach.call(document.querySelectorAll(".dest-option"), function (opt) {
    opt.addEventListener("click", function () {
      pendingDestination = opt.getAttribute("data-dest");
      $("destModal").classList.remove("open");
      $("pwModalInput").value = "";
      $("pwModalStatus").textContent = "Not verified.";
      $("pwModalStatus").className = "status NOT_TESTED";
      $("pwModal").classList.add("open");
    });
  });
  $("btnDestCancel").addEventListener("click", function () {
    $("destModal").classList.remove("open");
    pendingDestination = null;
  });

  $("btnPwCancel").addEventListener("click", function () {
    $("pwModal").classList.remove("open");
    // Return to destination selection, not to publishing.
    pendingDestination = null;
    $("destModal").classList.add("open");
  });

  $("btnPwVerify").addEventListener("click", function () {
    var pw2 = $("pwModalInput").value;
    if (!pw2) { $("pwModalStatus").textContent = "Enter the Creator password."; $("pwModalStatus").className = "status FAIL"; return; }
    $("pwModalStatus").textContent = "Verifying…"; $("pwModalStatus").className = "status PENDING";
    fetch("/api/idrive-lab-storage", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-creator-password": pw2 },
      body: JSON.stringify({ action: "config-status" })
    }).then(function (res) {
      if (res.status === 401) {
        $("pwModalStatus").textContent = "Rejected. Wrong password."; $("pwModalStatus").className = "status FAIL";
        log("publish", "-", "FAIL", "password verification rejected");
        return;
      }
      if (!res.ok) {
        $("pwModalStatus").textContent = "Server error. Try again."; $("pwModalStatus").className = "status FAIL";
        log("publish", "-", "FAIL", "password verify endpoint error: HTTP " + res.status);
        return;
      }
      $("pwModal").classList.remove("open");
      // First notification: password verified, publishing access confirmed.
      toast("Password verified successfully. Publishing access confirmed.");
      log("publish", "-", "PASS", "password verified — publishing access confirmed");
      // Update session password in case it differed; use the verified one.
      state.pw = pw2;
      // Now perform the actual publish.
      performPublish(pendingDestination);
    }).catch(function (err) {
      $("pwModalStatus").textContent = "Network error: " + err.message;
      $("pwModalStatus").className = "status FAIL";
      log("publish", "-", "FAIL", "password verify network: " + err.message);
    });
  });

  async function performPublish(destination) {
    $("btnPublish").disabled = true;
    setStatus("publishStatus", "Publishing…", "PENDING");
    log("publish", "-", "INFO", "start publish; destination=" + destination + "; tracks=" + state.tracks.length);

    try {
      // Validate release fields
      var releaseTitle = $("rTitle").value.trim() || state.tracks[0].title;
      var releaseArtist = $("rArtist").value.trim() || state.tracks[0].artist;
      var releaseType = $("rType").value;
      var releaseDate = $("rDate").value || null;
      var releaseGenre = $("rGenre").value || null;
      var releaseMood = $("rMood").value || null;
      var releaseDesc = $("rDesc").value || null;
      var releaseCoverFile = $("rCover").files && $("rCover").files[0] || null;

      if (!releaseTitle) throw new Error("Release title is required.");
      if (!releaseArtist) throw new Error("Release artist is required.");
      if (!releaseType) throw new Error("Release type is required.");

      // Upload release cover (if provided). Else use first track cover if present.
      var releaseCoverKey = null;
      if (releaseCoverFile) {
        releaseCoverKey = await uploadCoverFile(releaseCoverFile, "release");
      } else {
        // Use first track's cover if any track has one
        for (var ci = 0; ci < state.tracks.length; ci++) {
          if (state.tracks[ci].coverFile) {
            releaseCoverKey = await uploadCoverFile(state.tracks[ci].coverFile, "release (from track " + (ci+1) + ")");
            break;
          }
        }
      }

      // Create release first (draft) so we have releaseId for songs.
      var releasePayload = {
        title: releaseTitle,
        artist: releaseArtist,
        release_type: releaseType,
        release_date: releaseDate,
        genre: releaseGenre,
        mood: releaseMood,
        description: releaseDesc,
        publish_destination: destination,
        cover_storage_key: releaseCoverKey,
        status: "draft",
        fingerprint_status: "not_required"
      };
      log("publish", "-", "INFO", "POST /api/releases; status=draft; destination=" + destination);
      var relRes = await creatorCall("/api/releases", "POST", { release: releasePayload });
      if (!relRes.ok || !relRes.data.release || !relRes.data.release.id) {
        throw new Error("release POST failed: " + (relRes.data.error || relRes.error || ("HTTP " + relRes.status)));
      }
      var releaseId = relRes.data.release.id;
      log("publish", releaseTitle, "PASS", "release created id=" + releaseId);

      // Upload each track's audio and create song record.
      var createdSongIds = [];
      for (var i = 0; i < state.tracks.length; i++) {
        var t = state.tracks[i];
        var trackLabel = "track " + (i+1) + " — " + (t.title || "(untitled)");

        var audioExt = (t.file.name.split(".").pop() || "").toLowerCase();
        if (["mp3","wav","m4a","aac","ogg","flac","webm"].indexOf(audioExt) === -1) {
          throw new Error("Track " + (i+1) + " unsupported extension: " + audioExt);
        }
        if (t.file.size > 100 * 1024 * 1024) {
          throw new Error("Track " + (i+1) + " exceeds 100 MB.");
        }
        var mime = t.file.type || defaultAudioMime(audioExt);
        log("publish", trackLabel, "INFO", "preparing audio; ext=" + audioExt + "; size=" + fmtBytes(t.file.size));
        var prep = await apiCall("publish-prepare", { asset: "music", ext: audioExt, contentType: mime, sizeBytes: t.file.size });
        if (!prep.ok || !prep.data.putUrl) throw new Error("Track " + (i+1) + " publish-prepare failed: " + (prep.error || "no putUrl"));
        log("publish", trackLabel, "INFO", "uploading audio; key=" + prep.data.key);

        var put = await browserPut(prep.data.putUrl, mime, t.file);
        log("publish", trackLabel, put.ok ? "PASS" : "FAIL", "browser PUT: " + put.detail);
        if (!put.ok) throw new Error("Track " + (i+1) + " browser PUT failed: " + put.detail);

        var verify = await apiCall("publish-verify", { asset: "music", key: prep.data.key, expectedSizeBytes: t.file.size, expectedContentType: mime });
        if (!verify.ok || !verify.data.exists) throw new Error("Track " + (i+1) + " publish-verify failed: " + (verify.error || "object not found"));
        if (verify.data.sizeMatch === false) throw new Error("Track " + (i+1) + " size mismatch");
        log("publish", trackLabel, "PASS", "audio verified; size=" + verify.data.contentLength + "; type=" + verify.data.contentType);

        // Per-track cover
        var trackCoverKey = releaseCoverKey;
        if (t.coverFile && releaseCoverFile && t.coverFile !== releaseCoverFile) {
          trackCoverKey = await uploadCoverFile(t.coverFile, trackLabel + " cover");
        }

        // Song record
        var songPayload = {
          title: t.title,
          artist: t.artist || releaseArtist,
          release_id: releaseId,
          track_number: i + 1,
          disc_number: 1,
          audio_storage_key: prep.data.key,
          cover_storage_key: trackCoverKey,
          audio_mime_type: mime,
          audio_file_size_bytes: t.file.size,
          genre: releaseGenre,
          mood: releaseMood,
          release_date: releaseDate,
          status: "draft"
        };
        if (t.lyricsFormat === "json" && t.lyricsJson) {
          songPayload.synced_lyrics = t.lyricsJson;
          songPayload.lyrics_format = "json";
          if (t.lyricsText && t.lyricsText.trim()) songPayload.lyrics = t.lyricsText.trim();
        } else if (t.lyricsText && t.lyricsText.trim()) {
          songPayload.lyrics = t.lyricsText.trim();
          songPayload.lyrics_format = "plain_text";
        }
        log("publish", trackLabel, "INFO", "POST /api/songs");
        var songRes = await creatorCall("/api/songs", "POST", { song: songPayload });
        if (!songRes.ok || !songRes.data.song || !songRes.data.song.id) {
          throw new Error("Track " + (i+1) + " song POST failed: " + (songRes.data.error || songRes.error || ("HTTP " + songRes.status)));
        }
        createdSongIds.push(songRes.data.song.id);
        log("publish", trackLabel, "PASS", "song created id=" + songRes.data.song.id);
      }

      // Record in JS history
      state.publishHistory.push({
        releaseId: releaseId,
        title: releaseTitle,
        type: releaseType,
        date: releaseDate,
        destination: destination,
        trackCount: state.tracks.length,
        songIds: createdSongIds,
        when: now()
      });

      setStatus("publishStatus", "PASS — release " + releaseId + " and " + createdSongIds.length + " song(s) saved.", "PASS");
      // Second notification: only after the backend actually completed publishing.
      toast("Published successfully! Your release has been saved.");
      log("publish", "-", "PASS", "publish complete; releaseId=" + releaseId + "; songIds=" + createdSongIds.join(","));

      // Clear tracks after successful publish so a subsequent publish creates a separate bundle
      state.tracks = [];
      state.selectedTrackId = null;
      closeEditPanel();
      renderTrackList();
      updateReleaseTypeOptions();

      refreshStorageOverview();
      refreshHistory();
    } catch (err) {
      log("publish", "-", "FAIL", err.message || String(err));
      setStatus("publishStatus", "FAIL — " + (err.message || "unknown"), "FAIL");
    } finally {
      $("btnPublish").disabled = false;
    }
  }

  async function uploadCoverFile(file, label) {
    var ext = (file.name.split(".").pop() || "").toLowerCase();
    if (["jpg","jpeg","png","webp"].indexOf(ext) === -1) throw new Error("Cover extension unsupported: " + ext);
    if (file.size > 10 * 1024 * 1024) throw new Error("Cover exceeds 10 MB.");
    var mime = file.type || (ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg");
    var prep = await apiCall("publish-prepare", { asset: "cover", ext: ext, contentType: mime, sizeBytes: file.size });
    if (!prep.ok || !prep.data.putUrl) throw new Error("publish-prepare cover failed: " + (prep.error || "no putUrl"));
    log("publish", label, "INFO", "uploading cover; key=" + prep.data.key);
    var put = await browserPut(prep.data.putUrl, mime, file);
    log("publish", label, put.ok ? "PASS" : "FAIL", "browser PUT: " + put.detail);
    if (!put.ok) throw new Error("Cover browser PUT failed: " + put.detail);
    var verify = await apiCall("publish-verify", { asset: "cover", key: prep.data.key, expectedSizeBytes: file.size, expectedContentType: mime });
    if (!verify.ok || !verify.data.exists) throw new Error("Cover publish-verify failed: " + (verify.error || "object not found"));
    if (verify.data.sizeMatch === false) throw new Error("Cover size mismatch");
    log("publish", label, "PASS", "cover verified; size=" + verify.data.contentLength + "; type=" + verify.data.contentType);
    return prep.data.key;
  }

  function defaultAudioMime(ext) {
    return { mp3:"audio/mpeg", wav:"audio/wav", m4a:"audio/mp4", aac:"audio/aac", ogg:"audio/ogg", flac:"audio/flac", webm:"audio/webm" }[ext] || "application/octet-stream";
  }

  function browserPut(putUrl, contentType, blob) {
    return fetch(putUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: blob,
      cache: "no-store"
    }).then(function (res) {
      if (res.ok) return { ok: true, status: res.status, detail: "HTTP " + res.status };
      return res.text().then(function (t) {
        return { ok: false, status: res.status, detail: "HTTP " + res.status + "; " + t.slice(0,200).replace(/https?:\/\/\S+/g,"[url]") };
      });
    }).catch(function (err) {
      return { ok: false, status: 0, detail: "fetch rejected: " + err.name + ": " + err.message };
    });
  }

  /* ---------- LOG CONTROLS ---------- */
  $("btnCopyLogs").addEventListener("click", function () {
    var lines = ["VIC-SOUND Creator Catalog log", "Generated: " + now(), "Origin: " + location.origin, ""];
    state.logEntries.forEach(function (e) {
      lines.push("[" + e.time + "] [" + e.stage + "] [" + e.who + "] " + e.status + ": " + e.message);
    });
    var text = lines.join("\n");
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast("Logs copied."); }, function () { fallbackCopy(text); });
    } else { fallbackCopy(text); }
  });
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly","");
    ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.focus(); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (_) {}
    document.body.removeChild(ta);
    toast(ok ? "Logs copied." : "Copy failed.", !ok);
  }
  $("btnDownloadLogs").addEventListener("click", function () {
    var lines = ["VIC-SOUND Creator Catalog log", "Generated: " + now(), "Origin: " + location.origin, ""];
    state.logEntries.forEach(function (e) {
      lines.push("[" + e.time + "] [" + e.stage + "] [" + e.who + "] " + e.status + ": " + e.message);
    });
    var blob = new Blob([lines.join("\n")], { type: "text/plain" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "vic-sound-creator-log-" + Date.now() + ".txt";
    a.click();
  });
  $("btnClearLogs").addEventListener("click", function () {
    if (!confirm("Clear the diagnostic log? This does not delete any records or files.")) return;
    state.logEntries = [];
    renderLog();
  });

})();
</script>
</body>
</html>
