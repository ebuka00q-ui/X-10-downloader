/* VIC-SOUND Listener Download Engine v1
 * No UI and no service-worker logic. Load before the Listener app.
 * Completed audio remains compatible with vic-sound-listener / songs / audioBlob.
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VicSoundDownloadEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULTS = {
    partialDB: "vic-sound-download-engine",
    partialVersion: 1,
    listenerDB: "vic-sound-listener",
    listenerVersion: 1,
    mediaAPI: "/api/public-media",
    analyticsAPI: "/api/analytics",
    chunkSize: 512 * 1024,
    workers: 2
  };

  function id() {
    return crypto && crypto.randomUUID ? crypto.randomUUID() :
      "vic-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  }
  function key(v) { return String(v); }
  function stamp() { return new Date().toISOString(); }
  function err(message, code) { var e = new Error(message); e.code = code; return e; }
  function req(r) {
    return new Promise(function (resolve, reject) {
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || err("IndexedDB request failed", "IDB")); };
    });
  }
  function done(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = function () { reject(tx.error || err("IndexedDB transaction failed", "IDB")); };
    });
  }
  function openDB(name, version, upgrade) {
    return new Promise(function (resolve, reject) {
      var r = indexedDB.open(name, version);
      r.onupgradeneeded = function () { upgrade(r.result); };
      r.onsuccess = function () { r.result.onversionchange = function () { r.result.close(); }; resolve(r.result); };
      r.onerror = function () { reject(r.error || err("Cannot open IndexedDB", "IDB_OPEN")); };
      r.onblocked = function () { reject(err("IndexedDB upgrade blocked by another open tab", "IDB_BLOCKED")); };
    });
  }
  function copy(v) {
    if (typeof structuredClone === "function") return structuredClone(v);
    return JSON.parse(JSON.stringify(v));
  }

  function create(options) {
    var cfg = Object.assign({}, DEFAULTS, options || {});
    var partialDB, listenerDB, ready = false, stopped = false, pumping = false;
    var jobs = new Map(), queue = [], active = new Map(), subscribers = new Set();
    var anonId = null;

    function emit(type, job, extra) {
      var data = Object.assign({ type: type, at: stamp() }, job ? view(job) : {}, extra || {});
      subscribers.forEach(function (fn) { try { fn(data); } catch (_) {} });
    }
    function subscribe(fn) {
      subscribers.add(fn);
      return function () { subscribers.delete(fn); };
    }
    function anonymousId() {
      if (anonId) return anonId;
      var k = "vic-sound-anonymous-id-v2";
      try {
        anonId = localStorage.getItem(k);
        if (!anonId) { anonId = id(); localStorage.setItem(k, anonId); }
      } catch (_) { anonId = id(); }
      return anonId;
    }
    function requireReady() { if (!ready) throw err("Call init() first", "NOT_READY"); }
    async function init() {
      if (ready) return api;
      if (!("indexedDB" in globalThis)) throw err("IndexedDB unavailable", "IDB_UNAVAILABLE");
      partialDB = await openDB(cfg.partialDB, cfg.partialVersion, function (db) {
        if (!db.objectStoreNames.contains("jobs")) db.createObjectStore("jobs", { keyPath: "songId" });
        if (!db.objectStoreNames.contains("chunks")) db.createObjectStore("chunks", { keyPath: ["songId", "index"] });
        if (!db.objectStoreNames.contains("events")) db.createObjectStore("events", { keyPath: "eventId" });
      });
      /* Keep the existing Listener DB at v1. Partial chunks/jobs use a separate DB. */
      listenerDB = await openDB(cfg.listenerDB, cfg.listenerVersion, function (db) {
        if (!db.objectStoreNames.contains("songs")) db.createObjectStore("songs", { keyPath: "id" });
        if (!db.objectStoreNames.contains("releases")) db.createObjectStore("releases", { keyPath: "id" });
        if (!db.objectStoreNames.contains("markers")) db.createObjectStore("markers", { keyPath: "k" });
      });
      anonymousId();
      ready = true;
      if (typeof window !== "undefined") window.addEventListener("online", flushAnalytics);
      var saved = await all(partialDB, "jobs");
      saved.forEach(function (j) {
        if (j.state === "completed" || j.state === "cancelled") return;
        if (["started", "downloading", "validating"].includes(j.state)) j.state = "paused";
        jobs.set(j.songId, j);
        if (!queue.includes(j.songId)) queue.push(j.songId);
      });
      emit("ready", null, { restoredJobs: queue.length });
      flushAnalytics();
      return api;
    }
    async function get(db, store, k) {
      return req(db.transaction(store, "readonly").objectStore(store).get(k));
    }
    async function all(db, store) {
      return req(db.transaction(store, "readonly").objectStore(store).getAll());
    }
    async function put(db, store, value) {
      var tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(value);
      await done(tx);
    }
    async function remove(db, store, k) {
      var tx = db.transaction(store, "readwrite");
      tx.objectStore(store).delete(k);
      await done(tx);
    }
    async function chunks(songId) {
      var range = IDBKeyRange.bound([songId, 0], [songId, Number.MAX_SAFE_INTEGER]);
      var rows = await req(partialDB.transaction("chunks", "readonly").objectStore("chunks").getAll(range));
      rows.sort(function (a, b) { return a.index - b.index; });
      return rows;
    }
    async function clearChunks(songId) {
      var tx = partialDB.transaction("chunks", "readwrite");
      tx.objectStore("chunks").delete(IDBKeyRange.bound([songId, 0], [songId, Number.MAX_SAFE_INTEGER]));
      await done(tx);
    }
    function view(j) {
      return {
        songId: j.songId, releaseId: j.releaseId, state: j.state,
        expectedBytes: j.expectedBytes || 0, receivedBytes: j.receivedBytes || 0,
        progress: j.expectedBytes ? Math.min(100, Math.floor(j.receivedBytes / j.expectedBytes * 100)) : null,
        retries: j.retries || 0, failureReason: j.failureReason || null
      };
    }
    async function saveJob(j) {
      j.updatedAt = stamp();
      await put(partialDB, "jobs", {
        songId: j.songId, releaseId: j.releaseId, state: j.state,
        expectedBytes: j.expectedBytes || 0, receivedBytes: j.receivedBytes || 0,
        chunkCount: j.chunkCount || 0, retries: j.retries || 0,
        createdAt: j.createdAt, updatedAt: j.updatedAt, metadata: j.metadata,
        source: j.source, startEventSent: !!j.startEventSent,
        failureReason: j.failureReason || null
      });
    }
    async function addEvent(name, j, extra) {
      var event = Object.assign({
        eventId: id(), event: name, anonymousId: anonymousId(),
        songId: j ? j.songId : null, releaseId: j ? j.releaseId : null,
        source: j ? j.source : "listener", timestamp: stamp()
      }, extra || {});
      try { await put(partialDB, "events", event); } catch (_) {}
      flushAnalytics();
      return event.eventId;
    }
    var analyticsSending = false;
    async function flushAnalytics() {
      if (!ready || analyticsSending || !navigator.onLine) return;
      analyticsSending = true;
      try {
        var pending = await all(partialDB, "events");
        pending.sort(function (a, b) { return a.timestamp.localeCompare(b.timestamp); });
        for (var i = 0; i < pending.length; i++) {
          var response = await fetch(cfg.analyticsAPI, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(pending[i]), keepalive: true
          });
          if (!response.ok) break;
          await remove(partialDB, "events", pending[i].eventId);
        }
      } catch (_) {
        /* Analytics is best-effort and must never block a download. */
      } finally { analyticsSending = false; }
    }
    async function offline(songId) {
      requireReady();
      var r = await get(listenerDB, "songs", songId);
      if (!r || !(r.audioBlob instanceof Blob) || !r.audioBlob.size) return null;
      if (Number(r.audioByteLength) !== r.audioBlob.size) return null;
      return r;
    }
    function metadataFor(song, release) {
      var m = copy(song);
      m.id = song.id;
      m.release_id = song.release_id || release.id;
      m.release_title = release.title || release.name || song.release_title || song.album || null;
      m.release_type = release.type || song.release_type || null;
      m.release_date = release.release_date || song.release_date || null;
      m.artist = song.artist || release.artist || null;
      m.release_metadata = copy(release);
      return m; // Preserve original category, mood, cover, lyrics and other catalogue fields.
    }
    async function enqueueSong(song, release, source) {
      requireReady();
      if (!song || song.id == null || !release || release.id == null) throw err("Song and release IDs are required", "INVALID_INPUT");
      if (release.status !== "published") throw err("Only published releases can be downloaded", "NOT_PUBLISHED");
      if (!["home", "latest"].includes(release.publish_destination)) throw err("Invalid release destination", "INVALID_DESTINATION");
      var songId = key(song.id);
      if (await offline(song.id)) return { songId: songId, state: "completed", deduplicated: true };
      var old = jobs.get(songId) || await get(partialDB, "jobs", songId);
      if (old && ["requested", "started", "downloading", "paused", "validating", "completed"].includes(old.state)) {
        jobs.set(songId, old);
        return Object.assign(view(old), { deduplicated: true });
      }
      var j = {
        songId: songId, releaseId: key(release.id), state: "requested",
        expectedBytes: Number(song.file_size || song.size_bytes || song.filesize || 0) || 0,
        receivedBytes: 0, chunkCount: 0, retries: old ? old.retries || 0 : 0,
        createdAt: old ? old.createdAt : stamp(), updatedAt: stamp(),
        metadata: metadataFor(song, release),
        source: source || release.publish_destination,
        startEventSent: false, failureReason: null
      };
      jobs.set(songId, j);
      await addEvent("download_requested", j);
      await saveJob(j);
      if (!queue.includes(songId)) queue.push(songId);
      emit("requested", j);
      pump();
      return view(j);
    }
    async function enqueueRelease(release, songs, source) {
      requireReady();
      if (!Array.isArray(songs) || !songs.length) throw err("Release has no tracks", "EMPTY_RELEASE");
      var out = [];
      for (var i = 0; i < songs.length; i++) out.push(await enqueueSong(songs[i], release, source));
      return out;
    }
    async function signedURL(songId) {
      var r = await fetch(cfg.mediaAPI, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset: "audio", songId: songId })
      });
      var body = {};
      try { body = await r.json(); } catch (_) {}
      if (!r.ok || !body.url) throw err("Audio URL request failed (HTTP " + r.status + ")", "MEDIA_URL");
      return body;
    }
    async function persistChunk(j, blob) {
      var tx = partialDB.transaction(["chunks", "jobs"], "readwrite");
      tx.objectStore("chunks").put({ songId: j.songId, index: j.chunkCount, data: blob, byteLength: blob.size });
      j.chunkCount++;
      j.receivedBytes += blob.size;
      j.updatedAt = stamp();
      tx.objectStore("jobs").put({
        songId: j.songId, releaseId: j.releaseId, state: j.state,
        expectedBytes: j.expectedBytes, receivedBytes: j.receivedBytes,
        chunkCount: j.chunkCount, retries: j.retries, createdAt: j.createdAt,
        updatedAt: j.updatedAt, metadata: j.metadata, source: j.source,
        startEventSent: j.startEventSent, failureReason: j.failureReason
      });
      await done(tx);
      emit("progress", j);
    }
    async function resetPartial(j) {
      await clearChunks(j.songId);
      j.receivedBytes = 0;
      j.chunkCount = 0;
      await saveJob(j);
    }
    async function validateAndCommit(j, media) {
      j.state = "validating";
      await saveJob(j);
      emit("validating", j);
      var list = await chunks(j.songId);
      var total = 0;
      list.forEach(function (c, index) {
        if (c.index !== index || !(c.data instanceof Blob) || c.data.size !== c.byteLength) {
          throw err("Saved chunk validation failed", "CHUNK_INVALID");
        }
        total += c.data.size;
      });
      if (!total || total !== j.receivedBytes) throw err("Saved bytes do not match received bytes", "BYTE_TOTAL");
      if (j.expectedBytes && total !== j.expectedBytes) throw err("Expected file size mismatch", "SIZE_MISMATCH");
      var mime = media.contentType || (list[0] && list[0].data.type) || "application/octet-stream";
      var blob = new Blob(list.map(function (c) { return c.data; }), { type: mime });
      if (blob.size !== total) throw err("Assembled audio size mismatch", "BLOB_SIZE");
      var record = Object.assign({}, copy(j.metadata), {
        id: j.songId, release_id: j.releaseId, audioBlob: blob,
        audioMimeType: mime, audioByteLength: blob.size,
        completedAt: stamp(), cachedAt: stamp(), downloadState: "completed"
      });
      await put(listenerDB, "songs", record);
      var check = await offline(j.songId);
      if (!check || check.audioByteLength !== blob.size || key(check.release_id) !== j.releaseId) {
        throw err("Offline record read-back verification failed", "READBACK");
      }
      j.state = "completed";
      j.failureReason = null;
      await saveJob(j);
      await addEvent("download_completed", j, { byteLength: blob.size, completedAt: stamp() });
      await clearChunks(j.songId);
      emit("completed", j, { byteLength: blob.size });
    }
    async function download(j, controller) {
      var media = await signedURL(j.songId);
      var serverSize = Number(media.byteLength || media.size || 0);
      if (serverSize && j.expectedBytes && serverSize !== j.expectedBytes) {
        throw err("Catalogue and media file sizes disagree", "EXPECTED_SIZE_CONFLICT");
      }
      if (serverSize) j.expectedBytes = serverSize;
      j.state = "started";
      j.attempt = (j.attempt || 0) + 1;
      await addEvent("download_started", j, { expectedBytes: j.expectedBytes || null, attempt: j.attempt });
      await saveJob(j);
      emit("started", j);

      var saved = await chunks(j.songId);
      var savedBytes = saved.reduce(function (n, c) { return n + c.byteLength; }, 0);
      if (savedBytes !== j.receivedBytes || saved.length !== j.chunkCount) {
        await resetPartial(j);
        savedBytes = 0;
      }
      j.state = "downloading";
      await saveJob(j);
      var offset = savedBytes;

      if (j.expectedBytes > 0) {
        while (offset < j.expectedBytes) {
          if (stopped || controller.signal.aborted) throw err("Download paused", "PAUSED");
          var end = Math.min(offset + cfg.chunkSize - 1, j.expectedBytes - 1);
          var response = await fetch(media.url, {
            headers: { Range: "bytes=" + offset + "-" + end },
            signal: controller.signal
          });
          if (response.status === 200) {
            /* Origin ignored Range: discard partial data and use this full response from byte zero. */
            await resetPartial(j);
            offset = 0;
            var reader = response.body.getReader();
            while (true) {
              if (stopped || controller.signal.aborted) { try { await reader.cancel(); } catch (_) {} throw err("Download paused", "PAUSED"); }
              var item = await reader.read();
              if (item.done) break;
              await persistChunk(j, new Blob([item.value], { type: media.contentType || "application/octet-stream" }));
              offset = j.receivedBytes;
            }
            break;
          }
          if (response.status !== 206) throw err("Range request returned HTTP " + response.status, "RANGE_STATUS");
          var cr = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("Content-Range") || "");
          if (!cr || Number(cr[1]) !== offset || Number(cr[2]) !== end || Number(cr[3]) !== j.expectedBytes) {
            throw err("Invalid Content-Range response", "RANGE_HEADER");
          }
          var part = await response.blob();
          if (part.size !== end - offset + 1) throw err("Range chunk size mismatch", "RANGE_LENGTH");
          await persistChunk(j, part);
          offset = j.receivedBytes;
        }
      } else {
        /* Unknown total: stream safely, but restart from byte zero after interruption. */
        if (offset) { await resetPartial(j); offset = 0; }
        var full = await fetch(media.url, { signal: controller.signal });
        if (!full.ok || full.status === 206) throw err("Full request returned HTTP " + full.status, "FULL_STATUS");
        var stream = full.body.getReader();
        while (true) {
          if (stopped || controller.signal.aborted) { try { await stream.cancel(); } catch (_) {} throw err("Download paused", "PAUSED"); }
          var next = await stream.read();
          if (next.done) break;
          await persistChunk(j, new Blob([next.value], { type: media.contentType || "application/octet-stream" }));
        }
        var length = Number(full.headers.get("Content-Length") || 0);
        if (length) j.expectedBytes = length;
      }
      if (j.expectedBytes && j.receivedBytes !== j.expectedBytes) throw err("Final byte count mismatch", "TOTAL_SIZE");
      await validateAndCommit(j, media);
    }
    async function runJob(j) {
      var controller = new AbortController();
      active.set(j.songId, controller);
      try {
        await download(j, controller);
      } catch (e) {
        if (j.state === "cancelled") {
          emit("cancelled", j);
        } else if (e.code === "PAUSED" || controller.signal.aborted || stopped) {
          j.state = "paused";
          emit("paused", j);
          if (!stopped && !queue.includes(j.songId)) queue.push(j.songId);
        } else {
          j.state = "failed";
          j.failureReason = e.message || String(e);
          j.retries = (j.retries || 0) + 1;
          await addEvent("download_failed", j, { reason: j.failureReason, retry: j.retries });
          emit("failed", j);
        }
        await saveJob(j);
      } finally {
        active.delete(j.songId);
        if (j.state === "cancelled") { try { await clearChunks(j.songId); } catch (_) {} }
        pump();
      }
    }
    function pump() {
      if (!ready || stopped || pumping) return;
      pumping = true;
      Promise.resolve().then(function () {
        while (!stopped && active.size < Math.max(1, Number(cfg.workers) || 1) && queue.length) {
          var songId = queue.shift();
          var j = jobs.get(songId);
          if (!j || ["completed", "cancelled", "downloading", "started", "validating"].includes(j.state)) continue;
          runJob(j);
        }
      }).finally(function () { pumping = false; });
    }
    async function pause() {
      requireReady();
      stopped = true;
      active.forEach(function (controller) { controller.abort(); });
      emit("queue_paused", null);
    }
    async function resume() {
      requireReady();
      stopped = false;
      jobs.forEach(function (j) {
        if (j.state === "paused" || j.state === "failed" || j.state === "requested") {
          if (!queue.includes(j.songId)) queue.push(j.songId);
        }
      });
      emit("queue_resumed", null);
      pump();
    }
    async function retry(songId) {
      requireReady();
      var k = key(songId), j = jobs.get(k) || await get(partialDB, "jobs", k);
      if (!j) throw err("No saved job for this song", "JOB_NOT_FOUND");
      if (j.state === "completed") return view(j);
      jobs.set(k, j);
      j.state = "paused";
      j.failureReason = null;
      stopped = false;
      if (!queue.includes(k)) queue.push(k);
      await saveJob(j);
      pump();
      return view(j);
    }
    async function cancel(songId) {
      requireReady();
      var k = key(songId), j = jobs.get(k);
      queue = queue.filter(function (x) { return x !== k; });
      if (j) {
        j.state = "cancelled";
        await saveJob(j);
        if (active.has(k)) active.get(k).abort();
        else await clearChunks(k);
        emit("cancelled", j);
      }
      return true;
    }
    async function getStatus(songId) {
      requireReady();
      var k = key(songId), j = jobs.get(k) || await get(partialDB, "jobs", k);
      if (j) return view(j);
      var saved = await offline(songId);
      return saved ? { songId: k, state: "completed", progress: 100, receivedBytes: saved.audioByteLength, expectedBytes: saved.audioByteLength } :
        { songId: k, state: "not_downloaded", progress: 0, receivedBytes: 0, expectedBytes: 0 };
    }
    function getQueue() {
      requireReady();
      return queue.map(function (k) { return jobs.get(k); }).filter(Boolean).map(view);
    }
    async function storageSummary() {
      requireReady();
      var songs = await all(listenerDB, "songs"), partial = await all(partialDB, "jobs");
      var count = 0, bytes = 0;
      songs.forEach(function (s) {
        if (s.audioBlob instanceof Blob && s.audioBlob.size && Number(s.audioByteLength) === s.audioBlob.size) {
          count++; bytes += s.audioBlob.size;
        }
      });
      return { completedSongs: count, completedBytes: bytes, unfinishedJobs: partial.filter(function (j) {
        return !["completed", "cancelled"].includes(j.state);
      }).length };
    }

    var api = {
      init: init, subscribe: subscribe, enqueueRelease: enqueueRelease, enqueueSong: enqueueSong,
      pause: pause, resume: resume, retry: retry, cancel: cancel, getStatus: getStatus,
      getQueue: getQueue, getOfflineSong: offline, getStorageSummary: storageSummary,
      flushAnalytics: flushAnalytics, getAnonymousId: anonymousId
    };
    return api;
  }

  var instance;
  return {
    create: create,
    init: function (options) { if (!instance) instance = create(options); return instance.init(); },
    get: function () { if (!instance) instance = create(); return instance; },
    version: "1.0.0"
  };
});
