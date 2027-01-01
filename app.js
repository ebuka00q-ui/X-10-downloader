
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
