/* =========================================================
   VIC-SOUND LISTENER — BLOCK 1
   COMPLETE PLAYER + INTERFACE CONTROLLER
   Compatible with Block 2 catalogue data (published songs/releases).
   Cover images resolve from direct URLs or the existing public-media signer.
   Lyrics support plain text, LRC, and timed JSON/word arrays.
   Home categories use available genre/mood metadata; unknown tags go to New.
   Block 1 owns the interface and playback.
   Block 2 owns catalogue retrieval.
   Block 3 owns automatic Home downloads and Offline controls.
   ========================================================= */
(() => {
  "use strict";

  if (window.VicSoundInterface?.version === 1) return;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const byId = id => document.getElementById(id);
  const audio = byId("audio");

  const DEFAULT_COVER = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#063b29"/><stop offset="1" stop-color="#020807"/></linearGradient></defs>
      <rect width="512" height="512" rx="42" fill="url(#g)"/>
      <circle cx="256" cy="256" r="132" fill="#04130f" stroke="#00f5a0" stroke-width="8"/>
      <circle cx="256" cy="256" r="42" fill="#00f5a0"/>
      <path d="M80 256h75l24-45 28 90 30-70 24 25h171" fill="none" stroke="#00f5a0" stroke-width="8" stroke-linecap="round"/>
      <text x="256" y="450" fill="#baffdf" font-family="Arial" font-size="28" font-weight="700" text-anchor="middle">VIC-SOUND</text>
    </svg>`
  );

  const state = {
    screen: "home", songs: [], releases: [], currentId: null, playing: false,
    queue: [], queueIndex: 0, shuffle: false, repeatMode: 1, query: "",
    category: "All", collections: readJSON("vic-sound-interface-collections-v1", []),
    playerOpen: false, queueOpen: false, lyricsOpen: false, modalOpen: false,
    timerId: null, playbackRequestId: 0, playbackObjectUrl: ""
  };

  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
    catch (_) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (_) { return false; }
  }
  const clean = value => String(value ?? "").trim();
  const key = value => String(value ?? "");
  function esc(value) {
    return clean(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }
  const songById = id => state.songs.find(song => key(song.id) === key(id)) || null;
  const currentSong = () => songById(state.currentId);
  const coverCache = new Map();
  const directSongCover = song => clean(song?.cover || song?.cover_url || song?.artwork_url || song?.image_url);
  const directReleaseCover = release => clean(release?.cover_url || release?.cover || release?.artwork_url || release?.image_url);
  const coverOf = song => directSongCover(song) || coverCache.get(`song:${key(song?.id)}`)?.url || DEFAULT_COVER;
  const releaseCoverOf = release => directReleaseCover(release) || coverCache.get(`release:${key(release?.id ?? release?.release_id)}`)?.url || DEFAULT_COVER;

  async function requestCover(asset, idField, id) {
    if (id === null || id === undefined || id === "") return "";
    try {
      const response = await fetch("/api/public-media", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ asset, [idField]: id })
      });
      const data = await response.json().catch(() => ({}));
      return response.ok && data.success === true && data.url ? data.url : "";
    } catch (error) {
      console.warn(`[VIC-SOUND] Cover request failed (${asset}):`, error.message || error);
      return "";
    }
  }

  async function resolveSongCover(song, force = false) {
    if (!song) return DEFAULT_COVER;
    const direct = directSongCover(song);
    if (direct && !force) return direct;
    const cacheKey = `song:${key(song.id)}`;
    const cached = coverCache.get(cacheKey);
    if (!force && cached && cached.expiresAt > Date.now()) return cached.url;
    let url = await requestCover("song-cover", "songId", song.id);
    if (!url && song.release_id) {
      const release = state.releases.find(item => key(item.id ?? item.release_id) === key(song.release_id));
      const releaseDirect = directReleaseCover(release);
      url = releaseDirect || await requestCover("release-cover", "releaseId", song.release_id);
    }
    coverCache.set(cacheKey, { url: url || DEFAULT_COVER, expiresAt: Date.now() + (url ? 240000 : 30000) });
    return url || DEFAULT_COVER;
  }

  async function resolveReleaseCover(release, force = false) {
    if (!release) return DEFAULT_COVER;
    const direct = directReleaseCover(release);
    if (direct && !force) return direct;
    const id = release.id ?? release.release_id;
    const cacheKey = `release:${key(id)}`;
    const cached = coverCache.get(cacheKey);
    if (!force && cached && cached.expiresAt > Date.now()) return cached.url;
    const url = await requestCover("release-cover", "releaseId", id);
    coverCache.set(cacheKey, { url: url || DEFAULT_COVER, expiresAt: Date.now() + (url ? 240000 : 30000) });
    return url || DEFAULT_COVER;
  }

  function hydrateCoverImages(root = document) {
    $$('img[data-song-cover]', root).forEach(img => {
      const id = img.dataset.songCover;
      const song = songById(id);
      if (!song || img.dataset.coverResolving === "1") return;
      const direct = directSongCover(song);
      const cached = coverCache.get(`song:${key(id)}`);
      if (direct) { if (img.src !== direct) img.src = direct; return; }
      if (cached && cached.expiresAt > Date.now()) { if (img.src !== cached.url) img.src = cached.url; return; }
      img.dataset.coverResolving = "1";
      resolveSongCover(song).then(url => {
        if (img.isConnected && img.dataset.songCover === key(id)) img.src = url;
      }).finally(() => { delete img.dataset.coverResolving; });
    });
    $$('img[data-release-cover]', root).forEach(img => {
      const id = img.dataset.releaseCover;
      const release = state.releases.find(item => key(item.id ?? item.release_id) === key(id));
      if (!release || img.dataset.coverResolving === "1") return;
      const direct = directReleaseCover(release);
      const cached = coverCache.get(`release:${key(id)}`);
      if (direct) { if (img.src !== direct) img.src = direct; return; }
      if (cached && cached.expiresAt > Date.now()) { if (img.src !== cached.url) img.src = cached.url; return; }
      img.dataset.coverResolving = "1";
      resolveReleaseCover(release).then(url => {
        if (img.isConnected && img.dataset.releaseCover === key(id)) img.src = url;
      }).finally(() => { delete img.dataset.coverResolving; });
    });
  }

  function setSongCoverImage(img, song) {
    if (!img) return;
    if (!song) { img.src = DEFAULT_COVER; return; }
    img.dataset.songCover = key(song.id);
    const direct = directSongCover(song);
    const cached = coverCache.get(`song:${key(song.id)}`);
    img.src = direct || (cached && cached.expiresAt > Date.now() ? cached.url : DEFAULT_COVER);
    if (!direct && !(cached && cached.expiresAt > Date.now())) {
      resolveSongCover(song).then(url => {
        if (img.isConnected && img.dataset.songCover === key(song.id)) img.src = url;
      });
    }
  }

  function listOf(value) {
    if (Array.isArray(value)) return value.map(clean).filter(Boolean);
    if (typeof value === "string") return value.split(/[;,]/).map(clean).filter(Boolean);
    return [];
  }

  function parseLrc(value) {
    const rows = [];
    for (const line of String(value || "").split(/\r?\n/)) {
      const match = line.match(/^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$/);
      if (!match || !match[4].trim()) continue;
      rows.push({
        time: Number(match[1]) * 60 + Number(match[2]) + (match[3] ? Number(`0.${match[3]}`) : 0),
        text: match[4].trim(), type: "main"
      });
    }
    return rows;
  }

  function parseTimedLyrics(value) {
    if (!value) return [];
    let parsed = value;
    if (typeof parsed === "string") {
      try { parsed = JSON.parse(parsed); }
      catch (_) { return parseLrc(parsed); }
    }
    if (parsed && !Array.isArray(parsed)) {
      parsed = parsed.lines || parsed.lyrics || parsed.words || parsed.tokens || parsed.data || parsed.items || null;
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.map(item => {
      if (typeof item === "string") return { time: 0, text: item, type: "main" };
      if (!item || typeof item !== "object") return null;
      let time = Number(item.time ?? item.start ?? item.startTime ?? item.start_time ?? item.timestamp ?? item.seconds ?? item.offset ?? item.start_ms ?? 0);
      if (item.start_ms !== undefined || item.timestamp_ms !== undefined || time > 1000) time /= 1000;
      return {
        time: Number.isFinite(time) && time >= 0 ? time : 0,
        text: clean(item.text ?? item.lyric ?? item.line ?? item.word ?? item.value),
        type: clean(item.type || "main")
      };
    }).filter(item => item && item.text).sort((a, b) => a.time - b.time);
  }

  function normaliseSong(row = {}) {
    const rawLyrics = row.lyrics ?? row.lyrics_text ?? row.lyrics_json ?? "";
    const timedSource = row.lyrics_timed ?? row.synced_lyrics ?? row.lyrics_json ??
      ((row.lyrics_format === "json" || typeof rawLyrics === "object") ? rawLyrics : null);
    const timed = parseTimedLyrics(timedSource);
    let lyrics = typeof rawLyrics === "string" ? rawLyrics : "";
    if (!lyrics && rawLyrics && typeof rawLyrics === "object" && !timed.length) {
      try { lyrics = JSON.stringify(rawLyrics); } catch (_) { lyrics = ""; }
    }
    return {
      ...row,
      id: row.id ?? row.song_id ?? null,
      title: clean(row.title || row.name || "Untitled"),
      artist: clean(row.artist || row.artist_name || "Unknown artist"),
      album: clean(row.album || row.release_title),
      // Empty audio/audio_url is valid catalogue data. Resolve audio only on play.
      audio: clean(row.audio || row.audio_url || row.music_url || row.file_url || row.public_url),
      cover: clean(row.cover || row.cover_url || row.artwork_url || row.image_url),
      lyrics,
      lyrics_timed: timed.length ? timed : parseTimedLyrics(lyrics),
      lyrics_format: clean(row.lyrics_format || ""),
      cat: listOf(row.cat ?? row.genre ?? row.genres ?? row.category),
      mood: listOf(row.mood ?? row.moods),
      duration: Number(row.duration || row.duration_seconds || 0)
    };
  }

  function notify(message) {
    let toast = byId("vicMessage");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "vicMessage";
      toast.className = "vic-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function setScreen(name) {
    if (!["home", "favorites", "latest"].includes(name)) name = "home";
    state.screen = name;
    byId("homeScreen")?.classList.toggle("active", name === "home");
    byId("favoritesScreen")?.classList.toggle("active", name === "favorites");
    byId("latestScreen")?.classList.toggle("active", name === "latest");
    $$(".nav-item[data-screen]").forEach(button => {
      const active = button.dataset.screen === name;
      button.classList.toggle("active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
    const search = byId("searchToggle");
    if (search) search.style.visibility = name === "home" ? "visible" : "hidden";
    renderAll();
    window.dispatchEvent(new CustomEvent("vic:screen-change", { detail: { screen: name } }));
  }

  const CATEGORY_ALIASES = [
    ["Rap", ["rap", "drill", "grime", "lyrical rap", "gangsta rap", "conscious rap"]],
    ["Pop", ["pop", "dance pop", "synth pop", "synthpop", "indie pop", "electropop"]],
    ["Hip-Hop", ["hip hop", "hip-hop", "hiphop", "boom bap", "old school hip hop"]],
    ["Trap", ["trap", "afro trap", "afro-trap", "trap soul", "trapsoul"]],
    ["Afrobeats", ["afrobeats", "afrobeat", "afro pop", "afropop", "amapiano", "afro-fusion"]],
    ["Calm", ["calm", "chill", "chillout", "ambient", "relaxing", "peaceful", "mellow", "soft", "acoustic"]],
    ["Sad", ["sad", "heartbreak", "heartbroken", "melancholic", "melancholy", "emotional", "sorrow"]],
    ["Moody", ["moody", "dark", "atmospheric", "introspective", "brooding", "alternative"]],
    ["Love", ["love", "romance", "romantic", "affection", "lover", "love song"]]
  ];

  function canonicalCategories(song) {
    const raw = [...listOf(song.cat), ...listOf(song.mood), clean(song.genre), clean(song.mood)].filter(Boolean);
    const normalized = raw.map(value => value.toLowerCase().replace(/[_/]+/g, " ").replace(/\s+/g, " ").trim());
    const found = [];
    for (const [category, aliases] of CATEGORY_ALIASES) {
      if (normalized.some(tag => aliases.includes(tag) || aliases.some(alias => tag === alias || tag.startsWith(alias + " ") || tag.endsWith(" " + alias) || tag.includes(" " + alias + " ")))) found.push(category);
    }
    return found.length ? found : ["New"];
  }

  function filteredSongs() {
    const query = state.query.toLowerCase();
    return state.songs.filter(song => {
      if (song.publish_destination === "latest") return false;
      const categories = canonicalCategories(song);
      const categoryMatch = state.category === "All" ||
        categories.includes(state.category) ||
        (state.category === "New" && song.is_new === true);
      const searchMatch = !query ||
        [song.title, song.artist, song.album].some(value => value.toLowerCase().includes(query));
      return categoryMatch && searchMatch;
    });
  }

  function renderHome() {
    const box = byId("homeMusicList");
    if (!box) return;
    const songs = filteredSongs();
    if (!songs.length) {
      box.innerHTML = `<div class="empty-state"><b>${state.songs.length ? "No music found" : "Your music is getting ready"}</b><span>${state.songs.length ? "Try another search or category." : "New music will appear here when the catalogue connects."}</span></div>`;
      return;
    }
    box.innerHTML = songs.map(song => {
      const active = key(song.id) === key(state.currentId);
      const favourite = isFavourite(song.id);
      return `<article class="music-row ${active && state.playing ? "playing" : ""}">
        <button class="music-main" type="button" data-play="${esc(song.id)}" aria-label="Play ${esc(song.title)}">
          <img class="cover" data-song-cover="${esc(song.id)}" src="${esc(coverOf(song))}" alt="${esc(song.title)} cover" loading="lazy">
        </button>
        <button class="music-main" type="button" data-play="${esc(song.id)}">
          <b>${esc(song.title)}</b><small>${esc(song.artist)}</small>
        </button>
        <span class="playing-bars" aria-hidden="true">▮▮▮</span>
        <button class="favorite-toggle ${favourite ? "active" : ""}" type="button" data-fav="${esc(song.id)}" aria-label="${favourite ? "Remove from" : "Add to"} favorites">${favourite ? "♥" : "♡"}</button>
      </article>`;
    }).join("");
    hydrateCoverImages(box);
  }

  function renderReleases() {
    const box = byId("latestList");
    if (!box) return;
    if (!state.releases.length) {
      box.innerHTML = `<div class="empty-state"><b>No new releases yet</b><span>New music will appear here when releases are connected.</span></div>`;
      return;
    }
    box.innerHTML = state.releases.map(release => {
      const id = release.id ?? release.release_id;
      const title = release.title || release.name || "Untitled release";
      const cover = directReleaseCover(release);
      const count = Number(release.song_count || release.track_count || (Array.isArray(release.tracks) ? release.tracks.length : 0));
      return `<article class="release-card" data-release-id="${esc(id)}">
        <img class="release-cover" data-release-cover="${esc(id)}" src="${esc(cover || DEFAULT_COVER)}" alt="${esc(title)} cover" loading="lazy">
        <div class="release-info"><h3>${esc(title)}</h3><p>${esc(release.type || release.release_type || "Release")}</p>
        <p>♬ ${count || "—"} songs</p><p>▣ ${esc(release.release_date || release.published_at || "")}</p>
        <button class="release-action" type="button" data-release-action="${esc(id)}">View release ›</button></div><span aria-hidden="true">›</span>
      </article>`;
    }).join("");
    hydrateCoverImages(box);
  }

  function isFavourite(id) {
    return state.collections.some(collection => collection.songs.some(item => key(item) === key(id)));
  }
  function renderFavorites() {
    const box = byId("favoriteGrid");
    const count = byId("favoriteCount");
    if (count) count.textContent = `${state.collections.length} collection${state.collections.length === 1 ? "" : "s"}`;
    if (!box) return;
    if (!state.collections.length) {
      box.innerHTML = `<div class="empty-state"><b>No collections yet</b><span>Create a collection to keep your favourite music together.</span></div>`;
      return;
    }
    box.innerHTML = state.collections.map(collection => {
      const first = collection.songs.map(songById).find(Boolean);
      return `<article class="collection-card">
        <button class="collection-open" type="button" data-collection-open="${esc(collection.id)}">
          <img data-song-cover="${esc(first?.id || "")}" src="${esc(coverOf(first))}" alt="" loading="lazy">
          <div class="collection-card-info"><b>${esc(collection.name)}</b><small>${collection.songs.length} sounds</small></div>
        </button>
        <button class="collection-card-more" type="button" data-collection-menu="${esc(collection.id)}" aria-label="Collection options">⋮</button>
      </article>`;
    }).join("");
    hydrateCoverImages(box);
  }
  function renderAll() {
    renderHome(); renderFavorites(); renderReleases(); updatePlayer(); updateQueue();
    hydrateCoverImages();
  }
  function saveCollections() {
    writeJSON("vic-sound-interface-collections-v1", state.collections);
    renderFavorites(); renderHome(); updatePlayer(); hydrateCoverImages();
  }

  function showModal(title, body, actions) {
    let modal = byId("vicNativeModal");
    if (!modal) {
      modal = document.createElement("section");
      modal.id = "vicNativeModal";
      modal.className = "modal hidden";
      modal.setAttribute("aria-hidden", "true");
      modal.innerHTML = `<div class="confirm" role="dialog" aria-modal="true"></div>`;
      $(".app-shell")?.appendChild(modal);
      modal.addEventListener("click", event => { if (event.target === modal) closeModal(); });
    }
    const panel = $(".confirm", modal);
    panel.innerHTML = `<h2>${esc(title)}</h2><div class="vic-modal-body">${body}</div><div class="vic-modal-actions">${actions.map((item, i) => `<button type="button" data-modal-action="${i}" class="${item.danger ? "danger" : ""}">${esc(item.label)}</button>`).join("")}</div>`;
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
    state.modalOpen = true;
    actions.forEach((item, i) => $(`[data-modal-action="${i}"]`, panel)?.addEventListener("click", () => {
      if (item.close !== false) closeModal();
      item.run?.(panel);
    }));
  }
  function closeModal() {
    byId("vicNativeModal")?.classList.add("hidden");
    byId("vicNativeModal")?.setAttribute("aria-hidden", "true");
    state.modalOpen = false;
  }
  function createCollection(initialSongId = null) {
    showModal("New collection", `<label class="vic-field"><span>Collection name</span><input id="vicCollectionName" maxlength="50" placeholder="Enter a name"></label>`, [
      { label: "Cancel" },
      { label: "Create", run: () => {
        const name = clean(byId("vicCollectionName")?.value);
        if (!name) { notify("Enter a collection name."); return; }
        state.collections.push({
          id: `collection-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name, songs: initialSongId == null ? [] : [key(initialSongId)]
        });
        saveCollections(); notify("Collection created.");
      }}
    ]);
  }
  function chooseCollection(songId) {
    if (!state.collections.length) { createCollection(songId); return; }
    const rows = state.collections.map(collection =>
      `<label class="vic-check-row"><input type="checkbox" value="${esc(collection.id)}" ${collection.songs.some(id => key(id) === key(songId)) ? "checked" : ""}><span>${esc(collection.name)}</span><small>${collection.songs.length} sounds</small></label>`
    ).join("");
    showModal("Save to collection", `<div class="vic-check-list">${rows}</div><button type="button" class="vic-secondary-action" id="vicNewCollectionFromPicker">+ New collection</button>`, [
      { label: "Cancel" },
      { label: "Save", run: () => {
        const selected = new Set($$(".vic-check-list input:checked").map(input => input.value));
        state.collections.forEach(collection => {
          collection.songs = collection.songs.filter(id => key(id) !== key(songId));
          if (selected.has(key(collection.id))) collection.songs.push(key(songId));
        });
        saveCollections();
      }}
    ]);
    byId("vicNewCollectionFromPicker")?.addEventListener("click", () => createCollection(songId));
  }
  function openCollection(id) {
    const collection = state.collections.find(item => key(item.id) === key(id));
    if (!collection) return;
    const songs = collection.songs.map(songById).filter(Boolean);
    showModal(collection.name, songs.length
      ? `<div class="vic-collection-track-list">${songs.map(song => `<button class="vic-track-choice" type="button" data-collection-play="${esc(song.id)}"><img data-song-cover="${esc(song.id)}" src="${esc(coverOf(song))}" alt=""><span><b>${esc(song.title)}</b><small>${esc(song.artist)}</small></span></button>`).join("")}</div>`
      : `<p class="vic-modal-note">This collection is empty.</p>`, [
      { label: "Close" },
      { label: "Play collection", run: () => { if (songs.length) playList(songs, 0); }}
    ]);
    hydrateCoverImages(byId("vicNativeModal") || document);
    $$(".vic-track-choice[data-collection-play]").forEach(button => button.addEventListener("click", () => {
      const index = songs.findIndex(song => key(song.id) === key(button.dataset.collectionPlay));
      playList(songs, index); closeModal();
    }));
  }
  function collectionMenu(id) {
    const collection = state.collections.find(item => key(item.id) === key(id));
    if (!collection) return;
    showModal(collection.name, `<p class="vic-modal-note">Manage this collection.</p>`, [
      { label: "Cancel" },
      { label: "Rename", run: () => showModal("Rename collection",
        `<label class="vic-field"><span>New name</span><input id="vicRenameCollection" maxlength="50" value="${esc(collection.name)}"></label>`, [
          { label: "Cancel" },
          { label: "Save", run: () => {
            const value = clean(byId("vicRenameCollection")?.value);
            if (value) { collection.name = value; saveCollections(); }
          }}
        ])},
      { label: "Delete", danger: true, run: () => {
        state.collections = state.collections.filter(item => item !== collection);
        saveCollections(); notify("Collection deleted.");
      }}
    ]);
  }

  // PLAYBACK: a song is queueable even when Block 2 sends no audio URL.
  function setQueue(songs, index = 0) {
    state.queue = songs.filter(song => song && song.id !== null && song.id !== undefined);
    state.queueIndex = state.queue.length ? Math.max(0, Math.min(index, state.queue.length - 1)) : 0;
    updateQueue();
  }
  function revokePlaybackObjectUrl() {
    if (!state.playbackObjectUrl) return;
    try { URL.revokeObjectURL(state.playbackObjectUrl); } catch (_) {}
    state.playbackObjectUrl = "";
  }
  async function getOfflinePlaybackUrl(song) {
    const engine = window.VicSoundDownloadEngine;
    if (!engine || typeof engine.init !== "function") return "";
    try {
      const api = await engine.init();
      if (!api || typeof api.getOfflineSong !== "function") return "";
      const saved = await api.getOfflineSong(song.id);
      const blob = saved?.audioBlob || saved?.blob || saved?.audio;
      if (!(blob instanceof Blob) || !blob.size) return "";
      return URL.createObjectURL(blob);
    } catch (error) {
      console.warn("[VIC-SOUND] Offline playback lookup failed:", error);
      return "";
    }
  }
  async function requestTemporaryPlaybackUrl(song) {
    const response = await fetch("/api/public-media", {
      method: "POST", cache: "no-store", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ asset: "audio", songId: song.id })
    });
    let result = {};
    try { result = await response.json(); } catch (_) {}
    if (!response.ok || result.success !== true || !result.url) {
      throw new Error(result.error || result.message || `Playback URL request failed (HTTP ${response.status})`);
    }
    return result.url;
  }
  async function resolvePlaybackUrl(song) {
    const existing = clean(song.audio || song.audio_url || song.music_url || song.file_url || song.public_url);
    if (existing) return existing;
    const offlineUrl = await getOfflinePlaybackUrl(song);
    if (offlineUrl) return offlineUrl;
    return requestTemporaryPlaybackUrl(song);
  }
  function playList(songs, index = 0) {
    const valid = songs.map(normaliseSong).filter(song => song.id !== null && song.id !== undefined);
    if (!valid.length) { notify("There are no songs to play in this list."); return; }
    setQueue(valid, index);
    loadSong(valid[state.queueIndex], true);
  }
  function playSong(id) {
    const song = songById(id);
    if (!song) return;
    const list = filteredSongs();
    const index = list.findIndex(item => key(item.id) === key(id));
    playList(list.length ? list : [song], index < 0 ? 0 : index);
  }
  async function loadSong(song, shouldPlay = true) {
    if (!song || !audio) { notify("The audio player is not available on this page."); return; }
    const requestId = ++state.playbackRequestId;
    state.currentId = song.id;
    state.playing = false;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    revokePlaybackObjectUrl();
    updatePlayer(); updateLyrics();
    try {
      const url = await resolvePlaybackUrl(song);
      if (requestId !== state.playbackRequestId) {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
        return;
      }
      if (!url) throw new Error("The server did not return a playable audio URL.");
      if (url.startsWith("blob:")) state.playbackObjectUrl = url;
      audio.src = url;
      audio.load();
      if (shouldPlay) await audio.play();
    } catch (error) {
      if (requestId !== state.playbackRequestId) return;
      state.playing = false; updatePlayer();
      console.error("[VIC-SOUND] Playback failed:", error);
      notify(error.message || "Playback could not start. Please try again.");
    }
  }
  function next() {
    if (!state.queue.length) return;
    if (state.shuffle && state.queue.length > 1) {
      let index = state.queueIndex;
      while (index === state.queueIndex) index = Math.floor(Math.random() * state.queue.length);
      state.queueIndex = index;
    } else if (state.queueIndex < state.queue.length - 1) state.queueIndex++;
    else if (state.repeatMode === 1) state.queueIndex = 0;
    else { audio?.pause(); return; }
    loadSong(state.queue[state.queueIndex], true);
  }
  function previous() {
    if (!audio) return;
    if (audio.currentTime > 4) { audio.currentTime = 0; return; }
    if (!state.queue.length) return;
    if (state.queueIndex > 0) state.queueIndex--;
    else if (state.repeatMode === 1) state.queueIndex = state.queue.length - 1;
    loadSong(state.queue[state.queueIndex], true);
  }
  function togglePlayback() {
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    const song = currentSong() || state.queue[state.queueIndex];
    if (!song) { notify("Choose a song first."); return; }
    if (audio.getAttribute("src")) {
      audio.play().catch(error => {
        console.error("[VIC-SOUND] Resume failed:", error);
        notify("Playback could not resume. Tap play to try again.");
      });
    } else loadSong(song, true);
  }

  function formatTime(seconds) {
    const value = Math.max(0, Math.floor(Number(seconds) || 0));
    return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
  }
  function updatePlayer() {
    const song = currentSong();
    const hasSong = Boolean(song);
    const duration = audio?.duration || song?.duration || 0;
    const current = audio?.currentTime || 0;
    const playText = state.playing ? "Ⅱ" : "▶";
    ["playPause", "miniPlay", "lyricsPlayPause"].forEach(id => {
      const button = byId(id);
      if (button) { button.textContent = playText; button.setAttribute("aria-label", state.playing ? "Pause" : "Play"); }
    });
    if (byId("playerTitle")) byId("playerTitle").textContent = song?.title || "VIC-SOUND";
    if (byId("playerArtist")) byId("playerArtist").textContent = song?.artist || "Choose a song";
    setSongCoverImage(byId("playerCover"), song);
    if (byId("miniTitle")) byId("miniTitle").textContent = song?.title || "Choose a song";
    if (byId("miniArtist")) byId("miniArtist").textContent = song?.artist || "";
    setSongCoverImage(byId("miniCover"), song);
    if (byId("currentTime")) byId("currentTime").textContent = formatTime(current);
    if (byId("duration")) byId("duration").textContent = formatTime(duration);
    if (byId("lyricsCurrentTime")) byId("lyricsCurrentTime").textContent = formatTime(current);
    if (byId("lyricsRemainingTime")) byId("lyricsRemainingTime").textContent = `-${formatTime(Math.max(0, duration - current))}`;
    ["progress", "lyricsProgress"].forEach(id => {
      const input = byId(id);
      if (input) input.value = duration ? String(current / duration * 100) : "0";
    });
    byId("miniPlayer")?.classList.toggle("visible", hasSong && !state.playerOpen);
    byId("miniPlayer")?.setAttribute("aria-hidden", String(!hasSong || state.playerOpen));
    byId("playerFav")?.classList.toggle("active", hasSong && isFavourite(song.id));
    if (byId("playerFav")) byId("playerFav").textContent = hasSong && isFavourite(song.id) ? "♥" : "♡";
    updateModes();
  }
  function updateModes() {
    const shuffle = byId("shuffle");
    if (shuffle) {
      shuffle.classList.toggle("active", state.shuffle);
      shuffle.setAttribute("aria-pressed", String(state.shuffle));
    }
    const repeatText = state.repeatMode === 2 ? "↻¹" : "↻";
    ["repeat", "playerRepeatTop"].forEach(id => {
      const button = byId(id);
      if (button) {
        button.textContent = repeatText;
        button.classList.toggle("active", state.repeatMode !== 0);
        button.setAttribute("aria-pressed", String(state.repeatMode !== 0));
      }
    });
  }
   function updateQueue() {
    const box = byId("queueList");
    if (byId("queueCount")) byId("queueCount").textContent = `${state.queue.length} songs`;
    if (!box) return;
    box.innerHTML = state.queue.map((song, index) => `<article class="queue-row ${index === state.queueIndex ? "current" : ""}">
      <span class="queue-num">${index + 1}</span><img data-song-cover="${esc(song.id)}" src="${esc(coverOf(song))}" alt="">
      <button class="queue-song" type="button" data-queue-play="${esc(song.id)}"><b>${esc(song.title)}</b><small>${esc(song.artist)}</small></button>
      <button class="queue-remove" type="button" data-queue-remove="${index}" aria-label="Remove ${esc(song.title)}">×</button>
    </article>`).join("") || `<div class="empty-state"><b>Your queue is empty</b><span>Choose a song to start listening.</span></div>`;
  }
  function openPlayer() {
    state.playerOpen = true;
    byId("playerOverlay")?.classList.add("open");
    byId("playerOverlay")?.setAttribute("aria-hidden", "false");
    updatePlayer();
  }
  function closePlayer() {
    state.playerOpen = false;
    byId("playerOverlay")?.classList.remove("open");
    byId("playerOverlay")?.setAttribute("aria-hidden", "true");
    updatePlayer();
  }
  function openQueue() {
    state.queueOpen = true;
    byId("queueOverlay")?.classList.add("open");
    byId("queueOverlay")?.setAttribute("aria-hidden", "false");
    updateQueue();
  }
  function closeQueue() {
    state.queueOpen = false;
    byId("queueOverlay")?.classList.remove("open");
    byId("queueOverlay")?.setAttribute("aria-hidden", "true");
  }

  function updateLyrics() {
    const song = currentSong();
    const box = byId("lyricsContent");
    if (byId("lyricsTitle")) byId("lyricsTitle").textContent = song?.title || "";
    if (byId("lyricsArtist")) byId("lyricsArtist").textContent = song?.artist || "";
    setSongCoverImage(byId("lyricsCover"), song);
    if (!box) return;
    if (!song) { box.textContent = "Choose a song to view its lyrics."; return; }
    const timed = song.lyrics_timed?.length ? song.lyrics_timed : parseTimedLyrics(song.lyrics);
    if (timed.length) {
      box.innerHTML = timed.map((line, index) =>
        `<p class="lyric-line type-${esc(line.type || "main")}" data-lyric-time="${Number(line.time) || 0}" data-lyric-index="${index}">${esc(line.text)}</p>`
      ).join("");
    } else if (clean(song.lyrics)) {
      let plain = song.lyrics;
      try {
        const parsed = JSON.parse(plain);
        const parsedLines = parseTimedLyrics(parsed);
        if (parsedLines.length) {
          box.innerHTML = parsedLines.map((line, index) => `<p class="lyric-line type-${esc(line.type || "main")}" data-lyric-time="${Number(line.time) || 0}" data-lyric-index="${index}">${esc(line.text)}</p>`).join("");
        } else box.textContent = plain;
      } catch (_) { box.textContent = plain; }
    }
    else box.innerHTML = `<p style="color:var(--muted);text-align:center;margin-top:20px;">Lyrics are not available for this song yet.</p>`;
    syncLyrics();
  }
  function syncLyrics() {
    if (!state.lyricsOpen || !audio) return;
    const lines = $$("[data-lyric-time]", byId("lyricsContent") || document);
    if (!lines.length) return;
    let active = -1;
    lines.forEach((line, index) => { if (audio.currentTime >= Number(line.dataset.lyricTime)) active = index; });
    lines.forEach((line, index) => {
      line.classList.toggle("current", index === active);
      line.classList.toggle("past", index < active);
      line.classList.toggle("upcoming", index > active);
    });
    if (active >= 0 && lines[active].dataset.activeIndex !== String(active)) {
      lines.forEach(line => delete line.dataset.activeIndex);
      lines[active].dataset.activeIndex = String(active);
      lines[active].scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }
  }
  function openLyrics() {
    state.lyricsOpen = true; updateLyrics();
    byId("lyricsSheet")?.classList.add("open");
    byId("lyricsSheet")?.setAttribute("aria-hidden", "false");
  }
  function closeLyrics() {
    state.lyricsOpen = false;
    byId("lyricsSheet")?.classList.remove("open");
    byId("lyricsSheet")?.setAttribute("aria-hidden", "true");
  }

  function openSearch() {
    if (state.screen !== "home") return;
    byId("searchPanel")?.classList.add("open");
    byId("searchPanel")?.setAttribute("aria-hidden", "false");
    setTimeout(() => byId("searchInput")?.focus(), 40);
  }
  function closeSearch() {
    state.query = "";
    if (byId("searchInput")) byId("searchInput").value = "";
    byId("searchPanel")?.classList.remove("open");
    byId("searchPanel")?.setAttribute("aria-hidden", "true");
    renderHome();
  }
  function openTimer() {
    byId("timerSheet")?.classList.add("open");
    byId("timerSheet")?.setAttribute("aria-hidden", "false");
  }
  function closeTimer() {
    byId("timerSheet")?.classList.remove("open");
    byId("timerSheet")?.setAttribute("aria-hidden", "true");
  }
  function setTimer(minutes) {
    clearTimeout(state.timerId);
    state.timerId = setTimeout(() => { audio?.pause(); notify("Sleep timer finished."); }, minutes * 60000);
    $$(".timer-options button").forEach(button => button.classList.toggle("selected", Number(button.dataset.min) === minutes));
    byId("endTrack")?.classList.remove("selected");
    byId("timerOff")?.classList.remove("selected");
    closeTimer(); notify(`Sleep timer set for ${minutes} minutes.`);
  }
  function back() {
    if (state.modalOpen) { closeModal(); return; }
    if (state.lyricsOpen) { closeLyrics(); return; }
    if (byId("timerSheet")?.classList.contains("open")) { closeTimer(); return; }
    if (byId("searchPanel")?.classList.contains("open")) { closeSearch(); return; }
    if (state.queueOpen) { closeQueue(); return; }
    if (state.playerOpen) { closePlayer(); return; }
    if (state.screen !== "home") { setScreen("home"); return; }
    notify("Press back once more to exit VIC-SOUND.");
  }

  function bindEvents() {
    document.addEventListener("error", event => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement)) return;
      if (img.dataset.songCover && img.dataset.coverRetry !== "1") {
        img.dataset.coverRetry = "1";
        const song = songById(img.dataset.songCover);
        if (song) resolveSongCover(song, true).then(url => { if (img.isConnected) img.src = url; });
      } else if (img.dataset.releaseCover && img.dataset.coverRetry !== "1") {
        img.dataset.coverRetry = "1";
        const release = state.releases.find(item => key(item.id ?? item.release_id) === key(img.dataset.releaseCover));
        if (release) resolveReleaseCover(release, true).then(url => { if (img.isConnected) img.src = url; });
      }
    }, true);
    $$(".nav-item[data-screen]").forEach(button => button.addEventListener("click", () => setScreen(button.dataset.screen)));
    $(".app-icon")?.addEventListener("click", () => setScreen("home"));
    byId("searchToggle")?.addEventListener("click", openSearch);
    byId("searchClose")?.addEventListener("click", closeSearch);
    byId("searchInput")?.addEventListener("input", event => { state.query = event.target.value; renderHome(); });
    byId("categoryRow")?.addEventListener("click", event => {
      const button = event.target.closest("[data-category]");
      if (!button) return;
      state.category = button.dataset.category;
      $$(".category").forEach(item => item.classList.toggle("active", item === button));
      renderHome();
    });
    byId("homeMusicList")?.addEventListener("click", event => {
      const fav = event.target.closest("[data-fav]");
      if (fav) { chooseCollection(fav.dataset.fav); return; }
      const play = event.target.closest("[data-play]");
      if (play) playSong(play.dataset.play);
    });
    byId("favoriteGrid")?.addEventListener("click", event => {
      const open = event.target.closest("[data-collection-open]");
      const menu = event.target.closest("[data-collection-menu]");
      if (open) openCollection(open.dataset.collectionOpen);
      if (menu) collectionMenu(menu.dataset.collectionMenu);
    });
    byId("createCollectionButton")?.addEventListener("click", () => createCollection());
    byId("miniOpen")?.addEventListener("click", openPlayer);
    byId("miniPlay")?.addEventListener("click", togglePlayback);
    byId("miniPrev")?.addEventListener("click", previous);
    byId("miniNext")?.addEventListener("click", next);
    byId("playerBack")?.addEventListener("click", closePlayer);
    byId("playPause")?.addEventListener("click", togglePlayback);
    byId("prev")?.addEventListener("click", previous);
    byId("next")?.addEventListener("click", next);
    byId("playerFav")?.addEventListener("click", () => { const song = currentSong(); if (song) chooseCollection(song.id); });
    byId("openQueueFromPlayer")?.addEventListener("click", openQueue);
    byId("queueBack")?.addEventListener("click", closeQueue);
    byId("queueClose")?.addEventListener("click", closeQueue);
    byId("queueList")?.addEventListener("click", event => {
      const play = event.target.closest("[data-queue-play]");
      const remove = event.target.closest("[data-queue-remove]");
      if (play) {
        const index = state.queue.findIndex(song => key(song.id) === key(play.dataset.queuePlay));
        if (index >= 0) { state.queueIndex = index; loadSong(state.queue[index], true); }
      }
      if (remove) {
        const index = Number(remove.dataset.queueRemove);
        state.queue.splice(index, 1);
        if (state.queueIndex >= state.queue.length) state.queueIndex = Math.max(0, state.queue.length - 1);
        updateQueue();
      }
    });
    byId("shuffle")?.addEventListener("click", () => {
      state.shuffle = !state.shuffle; updateModes(); notify(state.shuffle ? "Shuffle is on." : "Shuffle is off.");
    });
    [byId("repeat"), byId("playerRepeatTop")].filter(Boolean).forEach(button => button.addEventListener("click", () => {
      state.repeatMode = (state.repeatMode + 1) % 3;
      updateModes();
      notify(["Repeat is off.", "Repeat all is on.", "Repeat one is on."][state.repeatMode]);
    }));
    ["progress", "lyricsProgress"].forEach(id => byId(id)?.addEventListener("input", event => {
      if (audio?.duration) audio.currentTime = Number(event.target.value) / 100 * audio.duration;
    }));
    byId("lyricsButton")?.addEventListener("click", openLyrics);
    byId("lyricsBack")?.addEventListener("click", closeLyrics);
    byId("lyricsSheet")?.addEventListener("click", event => { if (event.target === byId("lyricsSheet")) closeLyrics(); });
    byId("lyricsPlayPause")?.addEventListener("click", togglePlayback);
    byId("queueTimer")?.addEventListener("click", openTimer);
    $$(".timer-options button").forEach(button => button.addEventListener("click", () => setTimer(Number(button.dataset.min))));
    byId("endTrack")?.addEventListener("click", () => {
      clearTimeout(state.timerId); state.timerId = null;
      $$(".timer-options button").forEach(button => button.classList.remove("selected"));
      byId("endTrack")?.classList.add("selected"); byId("timerOff")?.classList.remove("selected");
      closeTimer(); notify("Playback will stop at the end of this track.");
    });
    byId("timerOff")?.addEventListener("click", () => {
      clearTimeout(state.timerId); state.timerId = null;
      $$(".timer-options button").forEach(button => button.classList.remove("selected"));
      byId("endTrack")?.classList.remove("selected"); byId("timerOff")?.classList.add("selected");
      closeTimer(); notify("Sleep timer is off.");
    });
    byId("latestBell")?.addEventListener("click", () => byId("notificationPopover")?.classList.toggle("hidden"));
    byId("notificationSwitch")?.addEventListener("change", event => {
      window.dispatchEvent(new CustomEvent("vic:notifications-change", { detail: { enabled: event.target.checked } }));
    });
    byId("latestList")?.addEventListener("click", event => {
      const button = event.target.closest("[data-release-action]");
      if (button) window.dispatchEvent(new CustomEvent("vic:release-action", { detail: { releaseId: button.dataset.releaseAction } }));
    });

    audio?.addEventListener("play", () => { state.playing = true; updatePlayer(); renderHome(); });
    audio?.addEventListener("pause", () => { state.playing = false; updatePlayer(); renderHome(); });
    audio?.addEventListener("timeupdate", () => { updatePlayer(); syncLyrics(); });
    audio?.addEventListener("loadedmetadata", updatePlayer);
    audio?.addEventListener("durationchange", updatePlayer);
    audio?.addEventListener("ended", () => {
      if (state.repeatMode === 2) { audio.currentTime = 0; audio.play().catch(() => {}); }
      else next();
    });
    audio?.addEventListener("error", () => { state.playing = false; updatePlayer(); });
    window.addEventListener("popstate", back);

    let touchStart = null;
    [byId("lyricsHandle"), byId("lyricsHeaderControls")].forEach(element => {
      element?.addEventListener("pointerdown", event => { touchStart = { y: event.clientY, id: event.pointerId }; }, { passive: true });
      element?.addEventListener("pointerup", event => {
        if (!touchStart || touchStart.id !== event.pointerId) return;
        const delta = event.clientY - touchStart.y;
        touchStart = null;
        if (delta > 70) closeLyrics();
      }, { passive: true });
      element?.addEventListener("pointercancel", () => { touchStart = null; }, { passive: true });
    });
  }

  function installInterfaceStyles() {
    if (byId("vicInterfaceStyles")) return;
    const style = document.createElement("style");
    style.id = "vicInterfaceStyles";
    style.textContent = `
      .vic-modal-body{margin:12px 0 18px;color:var(--text);font-size:13px;line-height:1.5}
      .vic-modal-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .vic-field{display:grid;gap:7px;color:var(--muted);font-size:12px}
      .vic-field input{width:100%;min-height:44px;padding:10px 12px;border:1px solid var(--line);border-radius:11px;background:#03110d;color:var(--text);outline:none}
      .vic-check-list{display:grid;gap:8px;max-height:42vh;overflow:auto}
      .vic-check-row{display:flex;align-items:center;gap:9px;padding:10px;border:1px solid rgba(0,245,160,.2);border-radius:10px;background:rgba(0,245,160,.04)}
      .vic-check-row span{flex:1}.vic-check-row small{color:var(--muted)}
      .vic-secondary-action{width:100%;margin-top:10px;padding:10px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--green)}
      .vic-modal-note{color:var(--muted);font-size:12px}
      .vic-collection-track-list{display:grid;gap:7px;max-height:48vh;overflow:auto}
      .vic-track-choice{display:flex;align-items:center;gap:10px;width:100%;padding:8px;border:1px solid rgba(0,245,160,.18);border-radius:10px;background:rgba(0,245,160,.04);color:var(--text);text-align:left}
      .vic-track-choice img{width:42px;height:42px;object-fit:cover;border-radius:8px}
      .vic-track-choice span,.vic-track-choice b,.vic-track-choice small{display:block;min-width:0}
      .vic-track-choice small{color:var(--muted);margin-top:3px}
      .queue-remove{width:30px;height:30px;border-radius:50%;background:transparent;color:var(--muted);font-size:20px}
      .lyric-line{padding:7px 0;color:var(--muted);font-size:17px;line-height:1.6;transition:color .2s,transform .2s}
      .lyric-line.current{color:var(--green);font-weight:800;transform:scale(1.02)}
      .lyric-line.past{opacity:.55}.lyric-line.upcoming{opacity:.8}
      .vic-toast{position:fixed;left:50%;bottom:calc(var(--nav) + 88px);z-index:500;max-width:calc(100% - 32px);padding:11px 16px;border:1px solid var(--green);border-radius:12px;background:#061512;color:var(--text);font-size:13px;opacity:0;transform:translate(-50%,12px);pointer-events:none;transition:opacity .2s,transform .2s}
      .vic-toast.show{opacity:1;transform:translate(-50%,0)}
    `;
    document.head.appendChild(style);
  }

  function init() {
    installInterfaceStyles();
    bindEvents();
    setScreen("home");
    updatePlayer(); updateLyrics(); updateQueue();
    window.dispatchEvent(new CustomEvent("vic:interface-ready", { detail: { version: 1 } }));
  }

  const api = {
    version: 1,
    setSongs(rows) {
      state.songs = (Array.isArray(rows) ? rows : []).map(normaliseSong)
        .filter(song => song.id !== null && song.id !== undefined);
      if (state.queue.length) state.queue = state.queue.map(queued => songById(queued.id) || queued);
      if (state.currentId && !songById(state.currentId)) {
        state.currentId = null;
        audio?.pause();
        if (audio) { audio.removeAttribute("src"); audio.load(); }
        revokePlaybackObjectUrl();
      }
      renderHome(); renderFavorites(); updatePlayer(); hydrateCoverImages();
      return state.songs.length;
    },
    setReleases(rows) {
      state.releases = Array.isArray(rows) ? rows : [];
      renderReleases(); hydrateCoverImages();
      return state.releases.length;
    },
    setCatalogue(data = {}) {
      const songCount = this.setSongs(data.songs);
      const releaseCount = this.setReleases(data.releases);
      window.dispatchEvent(new CustomEvent("vic:catalogue-updated", {
        detail: { songCount, releaseCount }
      }));
      return { songCount, releaseCount };
    },
    addSongs(rows) { return this.setSongs([...state.songs, ...(Array.isArray(rows) ? rows : [])]); },
    addReleases(rows) { return this.setReleases([...state.releases, ...(Array.isArray(rows) ? rows : [])]); },
    render() { renderAll(); },
    go: setScreen,
    play: playSong,
    openPlayer, openLyrics,
    getState() {
      return {
        screen: state.screen, songCount: state.songs.length, releaseCount: state.releases.length,
        currentId: state.currentId, playing: state.playing, queueCount: state.queue.length
      };
    }
  };

  window.VicSoundInterface = api;
  window.VicSoundListenerUI = api;

  // Initialize the Home screen immediately when DOM is ready. This event is
  // what Block 2 listens for before it loads and hands over catalogue data.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

/* ======================== BLOCK 1 END ======================== */








     
/* =========================================================
   VIC-SOUND LISTENER — BLOCK 2
   PUBLIC RELEASE + SONG CATALOGUE ENGINE
   ---------------------------------------------------------
   PURPOSE:
   1. Load published releases and published songs.
   2. Send catalogue metadata to Block 1.
   3. Expose a reference to the EXISTING download engine.
   4. Never download audio or store audio in this block.

   IMPORTANT:
   - Keep download-engine/download-engine.js as a separate file.
   - index.html must load that file before app.js.
   - This block does not start or control downloads.
   - It never requests private storage keys or permanent audio URLs.
   - Playback signing is handled separately from downloading.
   ========================================================= */

(() => {
  "use strict";

  if (window.VicSoundCatalogue?.version === 3) return;

  const API = {
    releases: "/api/releases",
    songs: "/api/songs"
  };

  const REFRESH_INTERVAL_MS = 120000;

  const state = {
    started: false,
    loading: false,
    lastLoadedAt: 0,
    lastError: "",
    releases: [],
    songs: [],
    timer: null
  };

  function log(stage, status, message) {
    const line = `[VIC-SOUND Block 2] [${status}] ${stage}: ${message}`;
    if (status === "FAIL") console.error(line);
    else console.log(line);
  }

  async function getJSON(url) {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    });

    let data = {};
    try {
      data = await response.json();
    } catch (_) {}

    if (!response.ok) {
      throw new Error(
        data.error || data.message || `HTTP ${response.status}`
      );
    }

    return data;
  }

  function destinationOf(release) {
    const value = String(release?.publish_destination || "").toLowerCase();
    return value === "home" || value === "latest" ? value : "";
  }

  function mapRelease(release, songs) {
    return {
      id: release.id,
      title: release.title || "Untitled release",
      artist: release.artist || "Unknown artist",
      release_type: release.release_type || "Release",
      type: release.release_type || "Release",
      cover_url: release.cover_url || "",
      release_date: release.release_date || release.published_at || "",
      published_at: release.published_at || "",
      publish_destination: destinationOf(release),
      status: "published",
      song_count: songs.length
    };
  }

  function mapSong(song, release) {
    return {
      id: song.id,
      release_id: song.release_id || release.id,
      title: song.title || "Untitled",
      artist: song.artist || release.artist || "Unknown artist",
      album: release.title || "",
      release_title: release.title || "",
      /*
       * Deliberately no audio URL here.
       * The public songs endpoint hides private storage references.
       * A temporary signed URL must be requested only when playback
       * is actually requested by the player.
       */
      audio: "",
      audio_url: "",
      cover: song.cover_url || release.cover_url || "",
      cover_url: song.cover_url || release.cover_url || "",
      lyrics: song.lyrics || "",
      synced_lyrics: song.synced_lyrics || null,
      lyrics_format: song.lyrics_format || null,
      genre: song.genre || release.genre || "",
      mood: song.mood || release.mood || "",
      duration_seconds: Number(song.duration_seconds || 0),
      track_number: Number(song.track_number || 0),
      disc_number: Number(song.disc_number || 1),
      release_date: song.release_date || release.release_date || "",
      publish_destination: destinationOf(release),
      is_new: destinationOf(release) === "latest",
      status: "published"
    };
  }

  async function loadSongsForRelease(release) {
    const url =
      API.songs + "?release_id=" + encodeURIComponent(release.id);

    const result = await getJSON(url);
    const rows = Array.isArray(result.songs) ? result.songs : [];

    return rows
      .filter(song => song && song.status === "published")
      .map(song => mapSong(song, release))
      .sort((a, b) =>
        (a.disc_number - b.disc_number) ||
        (a.track_number - b.track_number)
      );
  }

  function getDownloadEngineReference() {
    /*
     * Reference only.
     * Do not call init(), enqueueSong(), enqueueRelease(),
     * resume(), or any download method from Block 2.
     */
    return window.VicSoundDownloadEngine || null;
  }

  async function loadCatalogue() {
    if (state.loading) return;
    state.loading = true;

    log("catalogue", "INFO", "Loading published releases");

    try {
      const result = await getJSON(API.releases);
      const rows = Array.isArray(result.releases) ? result.releases : [];

      const published = rows.filter(release =>
        release &&
        release.status === "published" &&
        destinationOf(release)
      );

      log("releases", "PASS", `${published.length} published release(s) found`);

      const loaded = await Promise.all(
        published.map(async release => {
          try {
            const songs = await loadSongsForRelease(release);
            log(
              "songs",
              "PASS",
              `${release.title || release.id}: ${songs.length} published song(s)`
            );
            return { release, songs };
          } catch (error) {
            log(
              "songs",
              "FAIL",
              `${release.title || release.id}: ${error.message}`
            );
            return { release, songs: [], error: error.message };
          }
        })
      );

      const allSongs = [];
      const latestCards = [];

      for (const item of loaded) {
        allSongs.push(...item.songs);

        if (destinationOf(item.release) === "latest") {
          latestCards.push(mapRelease(item.release, item.songs));
        }
      }

      const ui = window.VicSoundInterface;

      if (
        !ui ||
        ui.version !== 1 ||
        typeof ui.setCatalogue !== "function"
      ) {
        throw new Error(
          "Block 1 is not ready. Place Block 1 above Block 2."
        );
      }

      state.releases = published;
      state.songs = allSongs;

      const counts = ui.setCatalogue({
        songs: allSongs,
        releases: latestCards
      });

      state.lastLoadedAt = Date.now();
      state.lastError = "";

      log(
        "handoff",
        "PASS",
        `${counts.songCount} song(s) and ${counts.releaseCount} Latest release(s) sent to Block 1`
      );

      const downloadEngine = getDownloadEngineReference();

      if (downloadEngine) {
        log(
          "download-engine",
          "PASS",
          "Existing separate download engine detected. Block 2 will not start downloads."
        );
      } else {
        log(
          "download-engine",
          "WARN",
          "Download engine not detected. Check that index.html loads download-engine/download-engine.js before app.js."
        );
      }

      window.dispatchEvent(
        new CustomEvent("vic:catalogue-load-complete", {
          detail: {
            releaseCount: published.length,
            songCount: allSongs.length,
            latestReleaseCount: latestCards.length,
            loadedAt: state.lastLoadedAt
          }
        })
      );
    } catch (error) {
      state.lastError = error.message || String(error);
      log("catalogue", "FAIL", state.lastError);

      window.dispatchEvent(
        new CustomEvent("vic:catalogue-load-error", {
          detail: { message: state.lastError }
        })
      );
    } finally {
      state.loading = false;
    }
  }

  function start() {
    if (state.started) return;

    const ui = window.VicSoundInterface;

    if (!ui || ui.version !== 1) {
      log("startup", "WARN", "Waiting for Block 1 coordinator");
      return;
    }

    state.started = true;
    log("startup", "PASS", "Connected to Block 1 coordinator");

    const downloadEngine = getDownloadEngineReference();

    if (downloadEngine) {
      log(
        "download-engine",
        "PASS",
        "Separate download engine is available by reference only"
      );
    } else {
      log(
        "download-engine",
        "WARN",
        "Separate engine is not loaded. Check the script path in index.html."
      );
    }

    loadCatalogue();
    state.timer = window.setInterval(loadCatalogue, REFRESH_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) loadCatalogue();
    });
  }

  window.VicSoundCatalogue = {
    version: 3,
    load: loadCatalogue,

    /*
     * Block 3 or another authorised integration may obtain the
     * existing engine through this getter. Block 2 does not run it.
     */
    getDownloadEngine() {
      return getDownloadEngineReference();
    },

    getState() {
      return {
        started: state.started,
        loading: state.loading,
        releaseCount: state.releases.length,
        songCount: state.songs.length,
        lastLoadedAt: state.lastLoadedAt,
        lastError: state.lastError,
        downloadEngineAvailable: Boolean(getDownloadEngineReference())
      };
    }
  };

  if (window.VicSoundInterface?.version === 1) {
    start();
  } else {
    window.addEventListener("vic:interface-ready", start, { once: true });
  }
})();

/* ======================== BLOCK 2 END ======================== */
/* Paste Block 3 below this marker when it is ready. */
