/* =========================================================
   VIC-SOUND LISTENER — BLOCK 1
   DESIGN / INTERFACE CONTROLLER
   Built against the existing index.html IDs and style.css classes.
   This file does NOT fetch releases, call APIs, run the DJ, or
   control the download engine. Block 2 supplies catalogue data.
   ========================================================= */
(() => {
  "use strict";

  if (window.VicSoundInterface?.version === 1) return;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const byId = id => document.getElementById(id);
  const audio = byId("audio");

  const DEFAULT_COVER =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#063b29"/><stop offset="1" stop-color="#020807"/></linearGradient></defs>
      <rect width="512" height="512" rx="42" fill="url(#g)"/>
      <circle cx="256" cy="256" r="132" fill="#04130f" stroke="#00f5a0" stroke-width="8"/>
      <circle cx="256" cy="256" r="42" fill="#00f5a0"/>
      <path d="M80 256h75l24-45 28 90 30-70 24 25h171" fill="none" stroke="#00f5a0" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="256" y="450" fill="#baffdf" font-family="Arial,sans-serif" font-size="28" font-weight="700" text-anchor="middle">VIC-SOUND</text>
    </svg>`);

  const state = {
    screen: "home",
    songs: [],
    releases: [],
    currentId: null,
    playing: false,
    queue: [],
    queueIndex: 0,
    shuffle: false,
    repeatMode: 1,
    query: "",
    category: "All",
    collections: readJSON("vic-sound-interface-collections-v1", []),
    playerOpen: false,
    queueOpen: false,
    lyricsOpen: false,
    modalOpen: false,
    timerId: null,
    timerMode: "end",
    lastBackAt: 0
  };

  function readJSON(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (_) { return fallback; }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (_) { return false; }
  }

  function clean(value) { return String(value ?? "").trim(); }
  function key(value) { return String(value ?? ""); }
  function esc(value) {
    return clean(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }
  function songById(id) { return state.songs.find(song => key(song.id) === key(id)) || null; }
  function currentSong() { return songById(state.currentId); }
  function coverOf(song) { return clean(song?.cover || song?.cover_url) || DEFAULT_COVER; }

  function normaliseSong(row = {}) {
    const timed = row.lyrics_timed ?? row.synced_lyrics ?? row.lyrics_json ?? null;
    let lyrics = row.lyrics ?? row.lyrics_text ?? "";
    if (typeof lyrics !== "string") {
      try { lyrics = JSON.stringify(lyrics); } catch (_) { lyrics = ""; }
    }
    return {
      ...row,
      id: row.id ?? row.song_id ?? `local-${Math.random().toString(36).slice(2)}`,
      title: clean(row.title || row.name || "Untitled"),
      artist: clean(row.artist || row.artist_name || "Unknown artist"),
      album: clean(row.album || row.release_title),
      audio: clean(row.audio || row.audio_url || row.music_url || row.file_url || row.public_url),
      cover: clean(row.cover || row.cover_url || row.artwork_url || row.image_url),
      lyrics,
      lyrics_timed: parseTimedLyrics(timed),
      cat: listOf(row.cat ?? row.genre ?? row.genres ?? row.category),
      mood: listOf(row.mood ?? row.moods),
      duration: Number(row.duration || row.duration_seconds || 0)
    };
  }

  function listOf(value) {
    if (Array.isArray(value)) return value.map(clean).filter(Boolean);
    if (typeof value === "string") return value.split(/[;,]/).map(clean).filter(Boolean);
    return [];
  }

  function parseTimedLyrics(value) {
    if (!value) return [];
    let parsed = value;
    if (typeof parsed === "string") {
      try { parsed = JSON.parse(parsed); }
      catch (_) { return parseLrc(parsed); }
    }
    if (Array.isArray(parsed)) {
      return parsed.map(item => {
        if (typeof item === "string") return { time: 0, text: item, type: "main" };
        return {
          time: Number(item.time ?? item.start ?? item.timestamp ?? item.seconds ?? 0),
          text: clean(item.text ?? item.lyric ?? item.line),
          type: clean(item.type || "main")
        };
      }).filter(item => item.text).sort((a, b) => a.time - b.time);
    }
    if (parsed && Array.isArray(parsed.lines)) return parseTimedLyrics(parsed.lines);
    return [];
  }

  function parseLrc(value) {
    const output = [];
    for (const line of String(value).split(/\r?\n/)) {
      const match = line.match(/^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$/);
      if (!match || !match[4].trim()) continue;
      const fraction = match[3] ? Number(`0.${match[3]}`) : 0;
      output.push({ time: Number(match[1]) * 60 + Number(match[2]) + fraction, text: match[4].trim(), type: "main" });
    }
    return output;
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
    toast._hideTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function setScreen(name) {
    const valid = ["home", "favorites", "latest"];
    if (!valid.includes(name)) name = "home";
    state.screen = name;
    byId("homeScreen")?.classList.toggle("active", name === "home");
    byId("favoritesScreen")?.classList.toggle("active", name === "favorites");
    byId("latestScreen")?.classList.toggle("active", name === "latest");
    $$(".nav-item[data-screen]").forEach(button => {
      const active = button.dataset.screen === name;
      button.classList.toggle("active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
    const searchButton = byId("searchToggle");
    if (searchButton) searchButton.style.visibility = name === "home" ? "visible" : "hidden";
    renderAll();
    window.dispatchEvent(new CustomEvent("vic:screen-change", { detail: { screen: name } }));
  }

  function filteredSongs() {
    const query = state.query.toLowerCase();
    return state.songs.filter(song => {
      const tags = [...song.cat, ...song.mood].map(value => value.toLowerCase());
      const categoryMatch = state.category === "All" ||
        tags.includes(state.category.toLowerCase()) ||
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
          <img class="cover" src="${esc(coverOf(song))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${DEFAULT_COVER}'">
        </button>
        <button class="music-main" type="button" data-play="${esc(song.id)}">
          <b>${esc(song.title)}</b><small>${esc(song.artist)}</small>
        </button>
        <span class="playing-bars" aria-hidden="true">▮▮▮</span>
        <button class="favorite-toggle ${favourite ? "active" : ""}" type="button" data-fav="${esc(song.id)}" aria-label="${favourite ? "Remove from" : "Add to"} favorites">${favourite ? "♥" : "♡"}</button>
      </article>`;
    }).join("");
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
      const cover = release.cover_url || release.cover || release.artwork_url || "";
      const count = Number(release.song_count || release.track_count || (Array.isArray(release.tracks) ? release.tracks.length : 0));
      return `<article class="release-card" data-release-id="${esc(id)}">
        <img class="release-cover" src="${esc(cover || DEFAULT_COVER)}" alt="${esc(title)} cover" loading="lazy" onerror="this.onerror=null;this.src='${DEFAULT_COVER}'">
        <div class="release-info">
          <h3>${esc(title)}</h3>
          <p>${esc(release.type || release.release_type || "Release")}</p>
          <p>♬ ${count || "—"} songs</p>
          <p>▣ ${esc(release.release_date || release.published_at || "")}</p>
          <button class="release-action" type="button" data-release-action="${esc(id)}">View release ›</button>
        </div>
        <span aria-hidden="true">›</span>
      </article>`;
    }).join("");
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
          <img src="${esc(coverOf(first))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${DEFAULT_COVER}'">
          <div class="collection-card-info"><b>${esc(collection.name)}</b><small>${collection.songs.length} sounds</small></div>
        </button>
        <button class="collection-card-more" type="button" data-collection-menu="${esc(collection.id)}" aria-label="Collection options">⋮</button>
      </article>`;
    }).join("");
  }

  function renderAll() {
    renderHome();
    renderFavorites();
    renderReleases();
    updatePlayer();
    updateQueue();
  }

  function isFavourite(id) {
    return state.collections.some(collection => collection.songs.some(item => key(item) === key(id)));
  }

  function saveCollections() {
    writeJSON("vic-sound-interface-collections-v1", state.collections);
    renderFavorites();
    renderHome();
    updatePlayer();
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
    const modal = byId("vicNativeModal");
    modal?.classList.add("hidden");
    modal?.setAttribute("aria-hidden", "true");
    state.modalOpen = false;
  }

  function createCollection(initialSongId = null) {
    showModal("New collection", `<label class="vic-field"><span>Collection name</span><input id="vicCollectionName" maxlength="50" placeholder="Enter a name"></label>`, [
      { label: "Cancel" },
      { label: "Create", run: () => {
        const name = clean(byId("vicCollectionName")?.value);
        if (!name) { notify("Enter a collection name."); return; }
        state.collections.push({ id: `collection-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name, songs: initialSongId == null ? [] : [key(initialSongId)] });
        saveCollections();
        notify("Collection created.");
      }}
    ]);
  }

  function chooseCollection(songId) {
    if (!state.collections.length) { createCollection(songId); return; }
    const rows = state.collections.map(collection => `<label class="vic-check-row"><input type="checkbox" value="${esc(collection.id)}" ${collection.songs.some(id => key(id) === key(songId)) ? "checked" : ""}><span>${esc(collection.name)}</span><small>${collection.songs.length} sounds</small></label>`).join("");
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
    showModal(collection.name, songs.length ? `<div class="vic-collection-track-list">${songs.map(song => `<button class="vic-track-choice" type="button" data-collection-play="${esc(song.id)}"><img src="${esc(coverOf(song))}" alt=""><span><b>${esc(song.title)}</b><small>${esc(song.artist)}</small></span></button>`).join("")}</div>` : `<p class="vic-modal-note">This collection is empty.</p>`, [
      { label: "Close" },
      { label: "Play collection", run: () => { if (songs.length) playList(songs, 0); } }
    ]);
    $$(".vic-track-choice[data-collection-play]").forEach(button => button.addEventListener("click", () => {
      const index = songs.findIndex(song => key(song.id) === key(button.dataset.collectionPlay));
      playList(songs, index);
      closeModal();
    }));
  }

  function collectionMenu(id) {
    const collection = state.collections.find(item => key(item.id) === key(id));
    if (!collection) return;
    showModal(collection.name, `<p class="vic-modal-note">Manage this collection.</p>`, [
      { label: "Cancel" },
      { label: "Rename", run: () => {
        showModal("Rename collection", `<label class="vic-field"><span>New name</span><input id="vicRenameCollection" maxlength="50" value="${esc(collection.name)}"></label>`, [
          { label: "Cancel" },
          { label: "Save", run: () => { const value = clean(byId("vicRenameCollection")?.value); if (value) { collection.name = value; saveCollections(); } } }
        ]);
      }},
      { label: "Delete", danger: true, run: () => {
        state.collections = state.collections.filter(item => item !== collection);
        saveCollections();
        notify("Collection deleted.");
      }}
    ]);
  }

  function setQueue(songs, index = 0) {
    state.queue = songs.filter(song => song?.audio);
    state.queueIndex = Math.max(0, Math.min(index, state.queue.length - 1));
    updateQueue();
  }

  function playList(songs, index = 0) {
    const playable = songs.map(normaliseSong).filter(song => song.audio);
    if (!playable.length) { notify("This song does not have an audio URL yet."); return; }
    setQueue(playable, index);
    loadSong(playable[state.queueIndex], true);
  }

  function playSong(id) {
    const song = songById(id);
    if (!song) return;
    const list = filteredSongs().filter(item => item.audio);
    const index = list.findIndex(item => key(item.id) === key(id));
    playList(list.length ? list : [song], index < 0 ? 0 : index);
  }

  function loadSong(song, shouldPlay = true) {
    if (!song || !audio) return;
    state.currentId = song.id;
    audio.pause();
    audio.src = song.audio;
    audio.load();
    updatePlayer();
    updateLyrics();
    if (shouldPlay) audio.play().catch(() => notify("Playback could not start. Tap play to try again."));
  }

  function next() {
    if (!state.queue.length) return;
    if (state.shuffle && state.queue.length > 1) {
      let index = state.queueIndex;
      while (index === state.queueIndex) index = Math.floor(Math.random() * state.queue.length);
      state.queueIndex = index;
    } else if (state.queueIndex < state.queue.length - 1) state.queueIndex += 1;
    else if (state.repeatMode === 1) state.queueIndex = 0;
    else { audio?.pause(); return; }
    loadSong(state.queue[state.queueIndex], true);
  }

  function previous() {
    if (!audio) return;
    if (audio.currentTime > 4) { audio.currentTime = 0; return; }
    if (!state.queue.length) return;
    if (state.queueIndex > 0) state.queueIndex -= 1;
    else if (state.repeatMode === 1) state.queueIndex = state.queue.length - 1;
    loadSong(state.queue[state.queueIndex], true);
  }

  function togglePlayback() {
    if (!audio) return;
    if (audio.paused) {
      if (!audio.src && state.queue.length) loadSong(state.queue[state.queueIndex], true);
      else audio.play().catch(() => notify("Playback could not start."));
    } else audio.pause();
  }

  function formatTime(value) {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function updatePlayer() {
    const song = currentSong();
    const hasSong = Boolean(song);
    const cover = hasSong ? coverOf(song) : DEFAULT_COVER;
    ["playerTitle", "miniTitle", "queueTitle"].forEach(id => {
      if (byId(id)) byId(id).textContent = song?.title || (id === "miniTitle" ? "No music playing" : "");
    });
    ["playerArtist", "miniArtist", "queueArtist"].forEach(id => {
      if (byId(id)) byId(id).textContent = song?.artist || (id === "miniArtist" ? "Select a song" : "");
    });
    ["playerCover", "miniCover", "queueCover", "lyricsCover"].forEach(id => {
      const img = byId(id);
      if (img) { img.src = cover; img.onerror = () => { img.onerror = null; img.src = DEFAULT_COVER; }; }
    });
    ["playPause", "miniPlay", "lyricsPlayPause"].forEach(id => {
      if (byId(id)) byId(id).textContent = state.playing ? "Ⅱ" : "▶";
    });
 
