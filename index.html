
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#050805">
<title>VIC SOUND — Listener Mini Test</title>

<style>
:root {
  --bg:#050805;
  --panel:#101510;
  --panel2:#171e17;
  --green:#39ff75;
  --muted:#899489;
  --border:#263126;
  --white:#f3fff4;
}
* { box-sizing:border-box; }
body {
  margin:0;
  background:var(--bg);
  color:var(--white);
  font-family:Arial,sans-serif;
  padding-bottom:105px;
}
button,input { font:inherit; }
button { cursor:pointer; }
header {
  padding:20px 17px 13px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  border-bottom:1px solid var(--border);
}
.logo {
  font-size:19px;
  font-weight:900;
  letter-spacing:1px;
}
.logo span { color:var(--green); }
.small-label {
  font-size:10px;
  color:var(--muted);
  letter-spacing:1.5px;
}
main {
  padding:18px 15px;
  max-width:700px;
  margin:auto;
}
h1 { font-size:25px; margin:5px 0 7px; }
.subtitle {
  color:var(--muted);
  font-size:13px;
  line-height:1.5;
}
.section-head {
  display:flex;
  justify-content:space-between;
  align-items:center;
  margin:24px 0 12px;
}
.section-head h2 { font-size:17px; margin:0; }
.muted { color:var(--muted); font-size:12px; }
.status {
  margin-top:12px;
  padding:10px 12px;
  border-radius:9px;
  background:var(--panel);
  color:var(--muted);
  font-size:12px;
  line-height:1.5;
}
.status.error { color:#ff8888; }
.status.good { color:var(--green); }

.song-list { display:grid; gap:10px; }
.song {
  display:flex;
  gap:12px;
  align-items:center;
  background:var(--panel);
  border:1px solid var(--border);
  border-radius:12px;
  padding:11px;
}
.cover {
  width:58px;
  height:58px;
  flex-shrink:0;
  border-radius:8px;
  background:var(--panel2);
  object-fit:cover;
  display:grid;
  place-items:center;
  color:var(--green);
  font-weight:bold;
}
.song-info { min-width:0; flex:1; }
.song-info strong {
  display:block;
  font-size:14px;
  overflow:hidden;
  white-space:nowrap;
  text-overflow:ellipsis;
}
.song-info small {
  display:block;
  color:var(--muted);
  margin-top:5px;
  font-size:12px;
}
.actions { display:flex; gap:6px; }
.btn {
  border:1px solid var(--border);
  color:var(--white);
  background:var(--panel2);
  border-radius:8px;
  padding:9px 11px;
  font-size:12px;
}
.btn.primary {
  background:var(--green);
  color:#061008;
  border-color:var(--green);
  font-weight:bold;
}
.btn:disabled { opacity:.5; cursor:wait; }
.empty {
  border:1px dashed var(--border);
  border-radius:12px;
  padding:28px 16px;
  text-align:center;
  color:var(--muted);
  font-size:13px;
  line-height:1.6;
}
.release {
  background:var(--panel);
  border:1px solid var(--border);
  border-radius:12px;
  padding:13px;
  margin-bottom:12px;
}
.release h3 { margin:0 0 5px; font-size:16px; }
.release-tracks {
  display:grid;
  gap:9px;
  margin-top:12px;
}

.tabs {
  display:flex;
  gap:8px;
  padding:12px 15px;
  border-bottom:1px solid var(--border);
  overflow-x:auto;
}
.tab {
  flex:1;
  min-width:75px;
  border:1px solid var(--border);
  background:var(--panel);
  color:var(--muted);
  padding:10px;
  border-radius:9px;
  font-size:12px;
}
.tab.active {
  color:var(--green);
  border-color:var(--green);
}
.page { display:none; }
.page.active { display:block; }

/* PLAYER */
#player {
  position:fixed;
  z-index:10;
  bottom:0;
  left:0;
  right:0;
  background:#101710;
  border-top:1px solid var(--border);
  padding:10px 13px calc(10px + env(safe-area-inset-bottom));
}
.player-top {
  display:flex;
  align-items:center;
  gap:10px;
}
.player-cover {
  width:42px;
  height:42px;
  border-radius:7px;
  background:var(--panel2);
  object-fit:cover;
}
.player-info { flex:1; min-width:0; }
.player-info strong {
  display:block;
  font-size:12px;
  overflow:hidden;
  white-space:nowrap;
  text-overflow:ellipsis;
}
.player-info small { color:var(--muted); font-size:11px; }
.player-controls { display:flex; gap:7px; }
.player-controls button {
  border:0;
  border-radius:50%;
  width:36px;
  height:36px;
  background:var(--panel2);
  color:var(--white);
}
.player-controls .play {
  background:var(--green);
  color:#061008;
}
.progress-row {
  display:flex;
  gap:8px;
  align-items:center;
  margin-top:8px;
  color:var(--muted);
  font-size:10px;
}
input[type="range"] {
  flex:1;
  accent-color:var(--green);
}

/* LYRICS */
.overlay {
  display:none;
  position:fixed;
  z-index:30;
  inset:0;
  background:#050805;
  padding:18px 16px;
  overflow-y:auto;
}
.overlay.open { display:block; }
.overlay-head {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:12px;
  position:sticky;
  top:-18px;
  background:#050805;
  padding:12px 0;
}
.overlay-head h2 { font-size:17px; margin:0; }
#lyricsContent {
  max-width:600px;
  margin:35px auto;
  padding-bottom:60px;
}
.lyric-line {
  color:#667166;
  font-size:19px;
  line-height:1.8;
  margin:17px 0;
  transition:color .2s;
}
.lyric-line.active { color:white; }
.lyric-word.active {
  color:var(--green);
  font-weight:bold;
}

/* VOICE-FIRST DJ */
.dj-box {
  background:var(--panel);
  border:1px solid var(--border);
  border-radius:14px;
  padding:22px 16px;
  text-align:center;
}
.dj-orb {
  width:112px;
  height:112px;
  border-radius:50%;
  margin:24px auto;
  background:#102d18;
  border:2px solid var(--green);
  display:grid;
  place-items:center;
  color:var(--green);
  font-size:40px;
  box-shadow:0 0 25px #39ff7522;
  transition:.2s;
}
.dj-orb.listening {
  animation:djPulse 1.2s infinite;
}
.dj-orb.thinking {
  animation:djPulse 1.8s infinite;
  opacity:.7;
}
.dj-orb.speaking {
  animation:djPulse .5s infinite;
  background:#174323;
}
@keyframes djPulse {
  50% {
    transform:scale(1.08);
    box-shadow:0 0 35px #39ff7566;
  }
}
.dj-mic {
  width:76px;
  height:76px;
  border-radius:50%;
  border:0;
  background:var(--green);
  color:#061008;
  font-size:29px;
  font-weight:bold;
}
.dj-mic.active {
  background:#ff5555;
  color:white;
}
.dj-mic:disabled {
  opacity:.45;
  cursor:not-allowed;
}
.dj-status {
  color:#a2b2a2;
  font-size:13px;
  margin:17px 0;
  min-height:20px;
}
.dj-typing {
  display:flex;
  gap:7px;
  margin-top:22px;
}
.dj-typing input {
  flex:1;
  min-width:0;
  padding:12px;
  border-radius:8px;
  border:1px solid var(--border);
  background:#080d08;
  color:white;
  outline:none;
}
.dj-typing input:focus { border-color:var(--green); }
.dj-typing button {
  border:0;
  border-radius:8px;
  background:var(--green);
  color:#061008;
  padding:0 14px;
  font-weight:bold;
}
.dj-note {
  color:#667166;
  font-size:11px;
  line-height:1.5;
  margin-top:15px;
}
footer {
  text-align:center;
  color:#566056;
  font-size:10px;
  padding:22px 0;
}
</style>
</head>

<body>

<header>
  <div>
    <div class="logo">VIC<span>SOUND</span></div>
    <div class="small-label">LISTENER MINI TEST</div>
  </div>
  <button class="btn" id="refreshButton">↻ Refresh</button>
</header>

<nav class="tabs">
  <button class="tab active" data-page="home">Home</button>
  <button class="tab" data-page="latest">Latest</button>
  <button class="tab" data-page="dj">DJ</button>
</nav>

<main>

  <!-- HOME -->
  <section class="page active" id="home">
    <h1>Your music.</h1>
    <div class="subtitle">
      Listen to music published through VIC SOUND Creator.
    </div>

    <div id="homeStatus" class="status">
      Connecting to VIC SOUND...
    </div>

    <div class="section-head">
      <h2>All music</h2>
      <span class="muted" id="songCount">0 songs</span>
    </div>

    <div class="song-list" id="homeSongs"></div>
  </section>

  <!-- LATEST -->
  <section class="page" id="latest">
    <h1>Latest releases</h1>
    <div class="subtitle">
      Music releases published by VIC SOUND Creator.
    </div>

    <div id="latestStatus" class="status">
      Loading releases...
    </div>

    <div id="releaseList"></div>
  </section>

  <!-- DJ -->
  <section class="page" id="dj">
    <h1>Speak to DJ</h1>
    <div class="subtitle">
      Talk naturally with your VIC SOUND DJ.
    </div>

    <div class="dj-box" style="margin-top:18px">

      <div class="dj-orb" id="djOrb">♫</div>

      <button class="dj-mic" id="djMic" type="button"
        aria-label="Tap to speak">
        🎙
      </button>

      <div class="dj-status" id="djStatus">
        Tap the microphone to speak.
      </div>

      <div class="dj-typing">
        <input id="djTextInput"
          placeholder="Or type to your DJ..."
          autocomplete="off">
        <button id="djTypeSend" type="button">Send</button>
      </div>

      <div class="dj-note">
        Your messages and the DJ's written replies are not displayed.
        The DJ responds using voice.
      </div>

    </div>
  </section>

  <footer>VIC SOUND · TEMPORARY LISTENER TEST</footer>

</main>

<!-- MINI PLAYER -->
<div id="player">
  <div class="player-top">
    <img id="playerCover" class="player-cover" alt="" src="">

    <div class="player-info">
      <strong id="playerTitle">Nothing playing</strong>
      <small id="playerArtist">Choose a song to begin</small>
    </div>

    <div class="player-controls">
      <button id="lyricsButton" title="Lyrics">♫</button>
      <button class="play" id="playButton">▶</button>
    </div>
  </div>

  <div class="progress-row">
    <span id="currentTime">0:00</span>
    <input type="range" id="progress" min="0" max="100" value="0">
    <span id="duration">0:00</span>
  </div>
</div>

<!-- FULL SCREEN LYRICS -->
<div class="overlay" id="lyricsOverlay">
  <div class="overlay-head">
    <div>
      <h2>Lyrics</h2>
      <div class="muted" id="lyricsSongName"></div>
    </div>
    <button class="btn" id="closeLyrics">Close ✕</button>
  </div>

  <div id="lyricsContent"></div>
</div>

<audio id="audio" preload="none"></audio>

<script>
/* =====================================
   VIC SOUND LISTENER MINI TEST
   Existing backend APIs only.
   No credentials stored in this file.
===================================== */

const audio = document.getElementById("audio");

let songs = [];
let releases = [];
let currentSong = null;

let lyricLines = [];
let activeLyricLine = -1;

const $ = id => document.getElementById(id);

/* GENERAL HELPERS */

function setStatus(id, message, type = "") {
  const element = $(id);
  element.textContent = message;
  element.className = "status " + type;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";

  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);

  return mins + ":" + String(secs).padStart(2, "0");
}

async function apiRequest(path, options = {}) {
  const response = await fetch(path, options);
  const type = response.headers.get("content-type") || "";

  let data;

  if (type.includes("application/json")) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    throw new Error(
      data && data.error
        ? data.error
        : "Request failed (" + response.status + ")"
    );
  }

  return data;
}

function getSongTitle(song) {
  return song.title || song.name || "Untitled song";
}

function getArtist(song) {
  return song.artist || song.artist_name || "Unknown artist";
}

function getSongId(song) {
  return song.id ?? song.song_id;
}

function getReleaseId(song) {
  return song.release_id ?? song.releaseId;
}

function getReleaseTitle(release) {
  return release.title || release.name || "Untitled release";
}

/* STORAGE SIGNED URL */

async function getSignedUrl(asset, songId, releaseId) {
  const body = {
    action:"get-download-url",
    asset:asset
  };

  if (songId !== undefined && songId !== null) {
    body.songId = songId;
  }

  if (releaseId !== undefined && releaseId !== null) {
    body.releaseId = releaseId;
  }

  const result = await apiRequest("/api/storage", {
    method:"POST",
    headers:{
      "Content-Type":"application/json"
    },
    body:JSON.stringify(body)
  });

  if (!result.success || !(result.downloadUrl || result.url)) {
    throw new Error(
      result.error || "Storage did not return a download URL."
    );
  }

  return result.downloadUrl || result.url;
}

async function getCover(song) {
  try {
    const id = getSongId(song);

    if (id === undefined || id === null) return "";

    return await getSignedUrl("song-cover", id);
  } catch (error) {
    return "";
  }
}

/* SONG CARDS */

function makeSongCard(song) {
  const card = document.createElement("div");
  card.className = "song";

  const cover = document.createElement("div");
  cover.className = "cover";
  cover.textContent = "VS";

  const info = document.createElement("div");
  info.className = "song-info";

  const title = document.createElement("strong");
  title.textContent = getSongTitle(song);

  const artist = document.createElement("small");
  artist.textContent = getArtist(song);

  info.append(title, artist);

  const actions = document.createElement("div");
  actions.className = "actions";

  const play = document.createElement("button");
  play.className = "btn primary";
  play.textContent = "Play";
  play.onclick = () => playSong(song);

  const download = document.createElement("button");
  download.className = "btn";
  download.textContent = "↓";
  download.title = "Download";
  download.onclick = () => downloadSong(song, download);

  actions.append(play, download);
  card.append(cover, info, actions);

  getCover(song).then(url => {
    if (!url) return;

    const image = document.createElement("img");
    image.className = "cover";
    image.alt = "";
    image.src = url;

    cover.replaceWith(image);
  });

  return card;
}


/* LOAD SONGS AND RELEASES */

async function loadAll() {
  setStatus("homeStatus", "Loading published music...");
  setStatus("latestStatus", "Loading releases...");

  try {
    const [songData, releaseData] = await Promise.all([
      apiRequest("/api/songs"),
      apiRequest("/api/releases")
    ]);

    songs = Array.isArray(songData.songs)
      ? songData.songs
      : [];

    releases = Array.isArray(releaseData.releases)
      ? releaseData.releases
      : [];

    renderSongs();
    renderReleases();

    setStatus(
      "homeStatus",
      songs.length
        ? "Music loaded successfully."
        : "No published songs yet. Publish a song through Creator to see it here.",
      songs.length ? "good" : ""
    );

    setStatus(
      "latestStatus",
      releases.length
        ? "Releases loaded successfully."
        : "No published releases yet.",
      releases.length ? "good" : ""
    );

  } catch (error) {
    setStatus(
      "homeStatus",
      "Could not load music: " + error.message,
      "error"
    );

    setStatus(
      "latestStatus",
      "Could not load releases: " + error.message,
      "error"
    );
  }
}

function renderSongs() {
  const container = $("homeSongs");
  container.replaceChildren();

  $("songCount").textContent =
    songs.length + (songs.length === 1 ? " song" : " songs");

  if (!songs.length) {
    container.innerHTML =
      '<div class="empty">Your music collection is empty right now.<br>Published Creator songs will appear here.</div>';
    return;
  }

  songs.forEach(song => {
    container.appendChild(makeSongCard(song));
  });
}

function renderReleases() {
  const container = $("releaseList");
  container.replaceChildren();

  if (!releases.length) {
    container.innerHTML =
      '<div class="empty">No releases have been published yet.</div>';
    return;
  }

  releases.forEach(release => {
    const card = document.createElement("div");
    card.className = "release";

    const title = document.createElement("h3");
    title.textContent = getReleaseTitle(release);

    const description = document.createElement("div");
    description.className = "muted";
    description.textContent =
      release.artist ||
      release.description ||
      "VIC SOUND release";

    const trackBox = document.createElement("div");
    trackBox.className = "release-tracks";

    const linkedSongs = songs.filter(song =>
      String(getReleaseId(song)) === String(release.id)
    );

    if (!linkedSongs.length) {
      const empty = document.createElement("div");
      empty.className = "muted";
      empty.textContent =
        "No published tracks found in this release.";

      trackBox.appendChild(empty);

    } else {
      linkedSongs.forEach(song => {
        trackBox.appendChild(makeSongCard(song));
      });
    }

    card.append(title, description, trackBox);
    container.appendChild(card);
  });
}

/* MUSIC PLAYBACK */

async function playSong(song) {
  const id = getSongId(song);

  if (id === undefined || id === null) {
    alert("This song has no valid ID.");
    return;
  }

  try {
    $("playerTitle").textContent = "Loading song...";
    $("playerArtist").textContent = getArtist(song);

    const url = await getSignedUrl("audio", id);

    currentSong = song;
    audio.src = url;
    audio.load();

    $("playerTitle").textContent = getSongTitle(song);
    $("playerArtist").textContent = getArtist(song);

    const cover = await getCover(song);
    $("playerCover").src = cover;

    prepareLyrics(song);

    await audio.play();

  } catch (error) {
    $("playerTitle").textContent = "Playback failed";
    $("playerArtist").textContent = error.message;

    alert("Could not play this song: " + error.message);
  }
}

async function downloadSong(song, button) {
  const id = getSongId(song);

  if (id === undefined || id === null) {
    alert("This song has no valid ID.");
    return;
  }

  const oldText = button.textContent;

  button.disabled = true;
  button.textContent = "...";

  try {
    const url = await getSignedUrl("audio", id);

    const link = document.createElement("a");
    link.href = url;
    link.download = getSongTitle(song) + ".mp3";
    link.rel = "noopener";

    document.body.appendChild(link);
    link.click();
    link.remove();

  } catch (error) {
    alert("Download failed: " + error.message);

  } finally {
    button.disabled = false;
    button.textContent = oldText;
  }
}

function togglePlay() {
  if (!audio.src) return;

  if (audio.paused) {
    audio.play().catch(() => {});
  } else {
    audio.pause();
  }
}

$("playButton").addEventListener("click", togglePlay);

audio.addEventListener("play", () => {
  $("playButton").textContent = "Ⅱ";
});

audio.addEventListener("pause", () => {
  $("playButton").textContent = "▶";
});

audio.addEventListener("timeupdate", () => {
  const duration = audio.duration || 0;
  const current = audio.currentTime || 0;

  $("currentTime").textContent = formatTime(current);
  $("duration").textContent = formatTime(duration);

  $("progress").value = duration
    ? (current / duration) * 100
    : 0;

  updateLyricHighlight(current);
});

audio.addEventListener("ended", () => {
  $("playButton").textContent = "▶";
});

$("progress").addEventListener("input", event => {
  if (audio.duration) {
    audio.currentTime =
      (Number(event.target.value) / 100) * audio.duration;
  }
});

/* GLISS TIMESTAMPED LYRICS */

function parseLyrics(song) {
  let raw = song.synced_lyrics;

  if (raw) {
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch (error) {
        raw = null;
      }
    }

    const words = Array.isArray(raw)
      ? raw
      : (raw && Array.isArray(raw.words) ? raw.words : null);

    if (words && words.length) {
      return words.map(item => ({
        start:Number(
          item.start ??
          item.startTime ??
          item.start_time ??
          0
        ),
        end:Number(
          item.end ??
          item.endTime ??
          item.end_time ??
          0
        ),
        text:String(item.text ?? item.word ?? "")
      })).filter(item => item.text);
    }
  }

  return null;
}

function prepareLyrics(song) {
  const words = parseLyrics(song);

  lyricLines = [];
  activeLyricLine = -1;

  if (words) {
    let line = [];

    words.forEach(word => {
      const previous = line[line.length - 1];
      const pause = previous
        ? word.start - previous.end
        : 0;

      if (line.length && (pause > 0.8 || line.length >= 8)) {
        lyricLines.push(line);
        line = [];
      }

      line.push(word);
    });

    if (line.length) lyricLines.push(line);
  }

  renderLyrics(song);
}

function renderLyrics(song) {
  $("lyricsSongName").textContent = getSongTitle(song);

  const content = $("lyricsContent");
  content.replaceChildren();

  if (lyricLines.length) {
    lyricLines.forEach((line, lineIndex) => {
      const paragraph = document.createElement("p");
      paragraph.className = "lyric-line";
      paragraph.dataset.line = lineIndex;

      line.forEach((word, wordIndex) => {
        const span = document.createElement("span");

        span.className = "lyric-word";
        span.textContent = word.text;
        span.dataset.start = word.start;
        span.dataset.end = word.end;

        paragraph.appendChild(span);

        if (wordIndex < line.length - 1) {
          paragraph.appendChild(
            document.createTextNode(" ")
          );
        }
      });

      content.appendChild(paragraph);
    });

    return;
  }

  const paragraph = document.createElement("p");
  paragraph.className = "lyric-line";
  paragraph.style.color = "white";
  paragraph.style.whiteSpace = "pre-wrap";

  paragraph.textContent =
    song.lyrics ||
    "Lyrics haven't been added to this song yet.";

  content.appendChild(paragraph);
}

function updateLyricHighlight(time) {
  if (!lyricLines.length) return;

  let foundLine = -1;

  lyricLines.forEach((line, lineIndex) => {
    line.forEach(word => {
      if (time >= word.start && time <= word.end) {
        foundLine = lineIndex;
      }
    });
  });

  if (foundLine < 0) return;

  document.querySelectorAll(".lyric-line").forEach((element, index) => {
    element.classList.toggle(
      "active",
      index === foundLine
    );
  });

  document.querySelectorAll(".lyric-word").forEach(element => {
    const start = Number(element.dataset.start);
    const end = Number(element.dataset.end);

    element.classList.toggle(
      "active",
      time >= start && time <= end
    );
  });

  if (foundLine !== activeLyricLine) {
    activeLyricLine = foundLine;

    const active = document.querySelector(
      '.lyric-line[data-line="' + foundLine + '"]'
    );

    if (active) {
      active.scrollIntoView({
        behavior:"smooth",
        block:"center"
      });
    }
  }
}

function openLyrics() {
  if (!currentSong) {
    alert("Play a song first.");
    return;
  }

  prepareLyrics(currentSong);
  $("lyricsOverlay").classList.add("open");
}

$("lyricsButton").addEventListener("click", openLyrics);

$("closeLyrics").addEventListener("click", () => {
  $("lyricsOverlay").classList.remove("open");
});


/* =====================================
   VOICE-FIRST DJ
   - Tap microphone to speak.
   - Speech is converted to text internally.
   - No transcript is displayed.
   - Message is automatically sent to Groq.
   - DJ reply is automatically spoken by Cartesia.
   - No visible chat messages.
===================================== */

(() => {
  const mic = $("djMic");
  const status = $("djStatus");
  const orb = $("djOrb");
  const input = $("djTextInput");
  const send = $("djTypeSend");

  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  let recognition = null;
  let listening = false;
  let processing = false;
  let speaking = false;

  let finalTranscript = "";
  let djAudio = null;

  let conversation = [];
  let musicWasPlaying = false;

  function setDJStatus(message, state = "") {
    status.textContent = message;
    orb.className = "dj-orb " + state;
  }

  function stopDJVoice() {
    if (djAudio) {
      djAudio.pause();

      if (djAudio.src) {
        URL.revokeObjectURL(djAudio.src);
      }

      djAudio = null;
    }
  }

  function resumeMusic() {
    if (musicWasPlaying && audio.src) {
      audio.play().catch(() => {});
    }

    musicWasPlaying = false;
  }

  async function processDJMessage(message) {
    const clean = message.trim();

    if (!clean || processing || speaking) return;

    processing = true;
    mic.disabled = true;
    send.disabled = true;

    setDJStatus("DJ is thinking...", "thinking");

    try {
      const response = await fetch("/api/chat", {
        method:"POST",
        headers:{
          "Content-Type":"application/json"
        },
        body:JSON.stringify({
          messages:[
            ...conversation,
            {
              role:"user",
              content:clean
            }
          ]
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "DJ chat request failed."
        );
      }

      const reply =
        data.reply ||
        data.message ||
        data.response ||
        data.content ||
        data.answer ||
        data.choices?.[0]?.message?.content;

      if (!reply) {
        throw new Error("DJ returned no response.");
      }

      conversation.push(
        { role:"user", content:clean },
        { role:"assistant", content:reply }
      );

      if (conversation.length > 20) {
        conversation = conversation.slice(-20);
      }

      await speakDJReply(reply);

    } catch (error) {
      setDJStatus(
        "DJ connection failed. Please try again."
      );

      resumeMusic();

    } finally {
      processing = false;
      mic.disabled = false;
      send.disabled = false;
    }
  }

  async function speakDJReply(reply) {
    try {
      setDJStatus("DJ is preparing its voice...", "thinking");

      const response = await fetch("/api/dj-voice", {
        method:"POST",
        headers:{
          "Content-Type":"application/json"
        },
        body:JSON.stringify({
          text:reply
        })
      });

      if (!response.ok) {
        throw new Error(
          "DJ voice request failed (" + response.status + ")"
        );
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("DJ voice returned empty audio.");
      }

      const url = URL.createObjectURL(blob);

      musicWasPlaying = !!(audio.src && !audio.paused);

      if (musicWasPlaying) {
        audio.pause();
      }

      stopDJVoice();

      djAudio = new Audio(url);
      speaking = true;

      setDJStatus("DJ is speaking...", "speaking");

      djAudio.onended = () => {
        URL.revokeObjectURL(url);
        djAudio = null;
        speaking = false;

        setDJStatus("Tap the microphone to speak.");
        resumeMusic();
      };

      djAudio.onerror = () => {
        URL.revokeObjectURL(url);
        djAudio = null;
        speaking = false;

        setDJStatus("DJ voice playback failed.");
        resumeMusic();
      };

      await djAudio.play();

    } catch (error) {
      speaking = false;

      setDJStatus(
        "DJ voice unavailable. Please try again."
      );

      resumeMusic();
    }
  }

  function submitRecognizedSpeech() {
    const message = finalTranscript.trim();

    finalTranscript = "";

    if (message) {
      processDJMessage(message);
    } else {
      setDJStatus(
        "I didn't catch that. Tap the microphone and try again."
      );
    }
  }

  if (SpeechRecognition) {
    recognition = new SpeechRecognition();

    recognition.lang = "en-NG";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      listening = true;
      finalTranscript = "";

      mic.classList.add("active");

      setDJStatus("Listening... speak now.", "listening");
    };

    recognition.onresult = event => {
      finalTranscript = Array.from(event.results)
        .map(result => result[0].transcript)
        .join(" ");
    };

    recognition.onerror = event => {
      listening = false;
      mic.classList.remove("active");

      if (event.error === "not-allowed") {
        setDJStatus(
          "Microphone permission is required."
        );
      } else if (event.error === "no-speech") {
        setDJStatus(
          "No speech detected. Tap and try again."
        );
      } else {
        setDJStatus(
          "Speech recognition failed. Try again."
        );
      }
    };

    recognition.onend = () => {
      listening = false;
      mic.classList.remove("active");

      if (finalTranscript.trim()) {
        submitRecognizedSpeech();
      } else if (!processing && !speaking) {
        setDJStatus(
          "Tap the microphone to speak."
        );
      }
    };

  } else {
    mic.disabled = true;

    setDJStatus(
      "Speech recognition isn't supported in this browser. You can type instead."
    );
  }

  mic.addEventListener("click", () => {
    if (!recognition || processing || speaking) return;

    if (listening) {
      recognition.stop();
      return;
    }

    try {
      recognition.start();
    } catch (error) {
      setDJStatus(
        "Microphone is busy. Please try again."
      );
    }
  });

  async function submitTypedMessage() {
    const message = input.value.trim();

    if (!message || processing || speaking) return;

    input.value = "";

    await processDJMessage(message);
  }

  send.addEventListener("click", submitTypedMessage);

  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitTypedMessage();
    }
  });

})();

/* NAVIGATION */

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.remove("active");
    });

    document.querySelectorAll(".page").forEach(page => {
      page.classList.remove("active");
    });

    button.classList.add("active");

    $(button.dataset.page).classList.add("active");
  });
});

/* REFRESH */

$("refreshButton").addEventListener("click", loadAll);

/* START */

loadAll();

</script>
</body>
</html>
