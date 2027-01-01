// WeBible Cloud Sync & R2 APK Accelerator Worker (Cloudflare Workers + D1 + R2)
// 1. /sync  -> Zero-config family sync (Android <-> iPad Safari) backed by D1
// 2. /apk/:tag/:filename -> Fast APAC R2-backed mirror for GitHub Release APKs

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

const GITHUB_RELEASE_BASE = 'https://github.com/wen2048/webible/releases/download';
const TAG_RE = /^v\d+\.\d+\.\d+(-[a-zA-Z0-9._-]+)?$/;
const FILE_RE = /^webible-[a-zA-Z0-9._-]+\.apk$/;

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB guard for sync JSON
const TOMBSTONE_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function parseTs(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val) {
    const n = Date.parse(val);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function emptyState() {
  return {
    schemaVersion: 3,
    app: 'webible',
    updatedAt: 0,
    position: { bookIndex: 1, chapter: 1, updatedAt: 0, device: 'init' },
    bookmarks: [],
    history: [],
    emphases: [],
    emphasesUpdatedAt: {},
    notes: [],
    readingPlanRounds: [],
    readingPlanRecords: [],
    deleted: { bookmarks: {}, notes: {}, emphases: {}, rounds: {}, records: {} },
  };
}

function normalizeState(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const pos = raw.position && typeof raw.position === 'object' ? raw.position : {};
  const del = raw.deleted && typeof raw.deleted === 'object' ? raw.deleted : {};
  const normMap = (m) => {
    const out = {};
    if (m && typeof m === 'object') {
      for (const [k, v] of Object.entries(m)) {
        const ts = parseTs(v);
        if (ts > 0) out[k] = ts;
      }
    }
    return out;
  };
  return {
    schemaVersion: 3,
    app: 'webible',
    updatedAt: parseTs(raw.updatedAt),
    position: {
      bookIndex: Math.max(1, Math.min(66, Number(pos.bookIndex) || 1)),
      chapter: Math.max(1, Number(pos.chapter) || 1),
      updatedAt: parseTs(pos.updatedAt),
      device: typeof pos.device === 'string' ? pos.device.slice(0, 32) : 'unknown',
    },
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [],
    history: Array.isArray(raw.history) ? raw.history : [],
    emphases: Array.isArray(raw.emphases) ? raw.emphases : [],
    emphasesUpdatedAt: normMap(raw.emphasesUpdatedAt),
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    readingPlanRounds: Array.isArray(raw.readingPlanRounds) ? raw.readingPlanRounds : [],
    readingPlanRecords: Array.isArray(raw.readingPlanRecords) ? raw.readingPlanRecords : [],
    deleted: {
      bookmarks: normMap(del.bookmarks),
      notes: normMap(del.notes),
      emphases: normMap(del.emphases),
      rounds: normMap(del.rounds),
      records: normMap(del.records),
    },
  };
}

function mergeTombstoneMap(a, b, cutoff) {
  const out = {};
  for (const src of [a, b]) {
    for (const [k, v] of Object.entries(src || {})) {
      const ts = parseTs(v);
      if (ts > cutoff && ts > (out[k] || 0)) out[k] = ts;
    }
  }
  return out;
}

function roundKey(r) { return `${Number(r.type) || 0}|${Number(r.ot) || 0}|${String(r.start_time || '')}`; }
function verseKey(x) { return `${Number(x.book_index) || 1}|${Number(x.chapter) || 1}|${Number(x.section) || 1}|${Number(x.flag) || 0}`; }
function empVerseKey(x) { return `${verseKey(x)}|${String(x.version || 'rcuv')}`; }
function noteContentKey(n) { return `${verseKey(n)}|${String(n.title || '')}|${String(n.note || '')}`; }

function mergeStates(rawServer, rawIncoming, nowMs) {
  const a = normalizeState(rawServer);
  const b = normalizeState(rawIncoming);
  const cutoff = nowMs - TOMBSTONE_TTL_MS;

  const deleted = {
    bookmarks: mergeTombstoneMap(a.deleted.bookmarks, b.deleted.bookmarks, cutoff),
    notes: mergeTombstoneMap(a.deleted.notes, b.deleted.notes, cutoff),
    emphases: mergeTombstoneMap(a.deleted.emphases, b.deleted.emphases, cutoff),
    rounds: mergeTombstoneMap(a.deleted.rounds, b.deleted.rounds, cutoff),
    records: mergeTombstoneMap(a.deleted.records, b.deleted.records, cutoff),
  };

  let position = a.position;
  if (b.position.updatedAt > a.position.updatedAt) {
    position = b.position;
  } else if (
    b.position.updatedAt === a.position.updatedAt &&
    a.position.updatedAt === 0 &&
    (b.position.bookIndex !== 1 || b.position.chapter !== 1)
  ) {
    position = b.position;
  }

  const bmMap = new Map();
  for (const bm of [...a.bookmarks, ...b.bookmarks]) {
    if (!bm || typeof bm !== 'object') continue;
    const k = verseKey(bm);
    const ts = parseTs(bm.time);
    if ((deleted.bookmarks[k] || 0) > ts) continue;
    const prev = bmMap.get(k);
    if (!prev || ts >= parseTs(prev.time)) {
      bmMap.set(k, {
        book_index: Number(bm.book_index) || 1,
        chapter: Number(bm.chapter) || 1,
        section: Number(bm.section) || 1,
        flag: Number(bm.flag) || 0,
        content: String(bm.content || ''),
        time: String(bm.time || new Date(nowMs).toISOString()),
        version: String(bm.version || 'rcuv'),
      });
    }
  }
  const bookmarks = Array.from(bmMap.values())
    .sort((x, y) => parseTs(y.time) - parseTs(x.time))
    .map((x, idx) => ({ _id: idx + 1, ...x }));

  const noteMap = new Map();
  for (const n of [...a.notes, ...b.notes]) {
    if (!n || typeof n !== 'object') continue;
    const ts = parseTs(n.time);
    const timeKey = `${verseKey(n)}|${String(n.time || '')}`;
    const cKey = noteContentKey(n);
    if ((deleted.notes[timeKey] || 0) > ts || (deleted.notes[cKey] || 0) > ts) continue;
    const prev = noteMap.get(cKey);
    if (!prev || ts >= parseTs(prev.time)) {
      noteMap.set(cKey, {
        version: String(n.version || 'rcuv'),
        book_index: Number(n.book_index) || 1,
        chapter: Number(n.chapter) || 1,
        section: Number(n.section) || 1,
        flag: Number(n.flag) || 0,
        title: String(n.title || ''),
        note: String(n.note || ''),
        time: String(n.time || new Date(nowMs).toISOString()),
      });
    }
  }
  const notes = Array.from(noteMap.values())
    .sort((x, y) => parseTs(y.time) - parseTs(x.time))
    .map((x, idx) => ({ _id: idx + 1, ...x }));

  const groupEmps = (list) => {
    const m = new Map();
    for (const e of list) {
      if (!e || typeof e !== 'object') continue;
      const vk = empVerseKey(e);
      if (!m.has(vk)) m.set(vk, []);
      m.get(vk).push({
        book_index: Number(e.book_index) || 1,
        chapter: Number(e.chapter) || 1,
        section: Number(e.section) || 1,
        flag: Number(e.flag) || 0,
        location: Number(e.location) || 0,
        length: Number(e.length) || 0,
        type: Number(e.type) || 1,
        version: String(e.version || 'rcuv'),
      });
    }
    return m;
  };
  const empA = groupEmps(a.emphases);
  const empB = groupEmps(b.emphases);
  const allVk = new Set([
    ...empA.keys(),
    ...empB.keys(),
    ...Object.keys(a.emphasesUpdatedAt),
    ...Object.keys(b.emphasesUpdatedAt),
  ]);
  const emphasesUpdatedAt = {};
  const mergedEmphases = [];
  for (const vk of allVk) {
    const tsA = a.emphasesUpdatedAt[vk] || 0;
    const tsB = b.emphasesUpdatedAt[vk] || 0;
    const delTs = deleted.emphases[vk] || 0;
    const maxTs = Math.max(tsA, tsB);
    if (maxTs > 0) emphasesUpdatedAt[vk] = maxTs;
    if (delTs > maxTs) continue;
    let chosen;
    if (tsA > 0 || tsB > 0) {
      chosen = tsB >= tsA ? (empB.get(vk) || []) : (empA.get(vk) || []);
    } else {
      const dedup = new Map();
      for (const e of [...(empA.get(vk) || []), ...(empB.get(vk) || [])]) {
        dedup.set(`${e.location}|${e.length}|${e.type}`, e);
      }
      chosen = Array.from(dedup.values());
    }
    for (const e of chosen) mergedEmphases.push(e);
  }
  const emphases = mergedEmphases.map((x, idx) => ({ _id: idx + 1, ...x }));

  const roundMap = new Map();
  const buildIdToKey = (rounds) => {
    const m = new Map();
    for (const r of rounds) {
      if (!r || typeof r !== 'object') continue;
      const rk = roundKey(r);
      m.set(r._id, rk);
      const startTs = parseTs(r.start_time);
      if ((deleted.rounds[rk] || 0) > startTs) continue;
      if (!roundMap.has(rk)) {
        roundMap.set(rk, {
          type: Number(r.type) || 0,
          ot: Number(r.ot) || 0,
          current: Number(r.current) || 0,
          total: Number(r.total) || 365,
          start_time: String(r.start_time || new Date(nowMs).toISOString()),
          end_time: r.end_time ? String(r.end_time) : null,
          use_time: Number(r.use_time) || 0,
        });
      }
    }
    return m;
  };
  const idToKeyA = buildIdToKey(a.readingPlanRounds);
  const idToKeyB = buildIdToKey(b.readingPlanRounds);

  const recMap = new Map();
  const collectRecs = (recs, idToKey) => {
    for (const rec of recs) {
      if (!rec || typeof rec !== 'object') continue;
      const rk = rec.round_key || idToKey.get(rec.round_id);
      if (!rk || !roundMap.has(rk)) continue;
      const day = Number(rec.day) || 0;
      if (day <= 0) continue;
      const recKey = `${rk}|${day}`;
      const ts = parseTs(rec.time);
      if ((deleted.records[recKey] || 0) > ts) continue;
      const prev = recMap.get(recKey);
      if (!prev || ts >= parseTs(prev.time)) {
        recMap.set(recKey, { round_key: rk, day, time: String(rec.time || new Date(nowMs).toISOString()) });
      }
    }
  };
  collectRecs(a.readingPlanRecords, idToKeyA);
  collectRecs(b.readingPlanRecords, idToKeyB);

  const sortedRounds = Array.from(roundMap.entries()).sort(
    (x, y) => parseTs(x[1].start_time) - parseTs(y[1].start_time)
  );
  const readingPlanRounds = [];
  const readingPlanRecords = [];

  sortedRounds.forEach(([rk, r], idx) => {
    const newId = idx + 1;
    const recsForRound = [];
    let latestRecTime = null;
    let latestRecTs = 0;
    for (const rec of recMap.values()) {
      if (rec.round_key === rk) {
        recsForRound.push(rec);
        const rts = parseTs(rec.time);
        if (rts > latestRecTs) { latestRecTs = rts; latestRecTime = rec.time; }
      }
    }
    recsForRound.sort((x, y) => x.day - y.day);
    for (const rec of recsForRound) {
      readingPlanRecords.push({ _id: readingPlanRecords.length + 1, day: rec.day, time: rec.time, round_id: newId });
    }
    const count = recsForRound.length;
    readingPlanRounds.push({
      _id: newId,
      type: r.type,
      ot: r.ot,
      current: count,
      total: r.total,
      start_time: r.start_time,
      end_time: count >= r.total ? (r.end_time || latestRecTime) : null,
      use_time: r.use_time,
    });
  });

  const histMap = new Map();
  for (const h of [...a.history, ...b.history]) {
    if (!h || typeof h !== 'object') continue;
    const k = `${Number(h.book_index) || 1}|${Number(h.chapter) || 1}`;
    const ts = parseTs(h.time);
    const prev = histMap.get(k);
    if (!prev || ts >= parseTs(prev.time)) {
      histMap.set(k, {
        book_index: Number(h.book_index) || 1,
        chapter: Number(h.chapter) || 1,
        section: Number(h.section) || 1,
        flag: Number(h.flag) || 0,
        content: String(h.content || '').slice(0, 120),
        time: String(h.time || new Date(nowMs).toISOString()),
        version: String(h.version || 'rcuv'),
      });
    }
  }
  const history = Array.from(histMap.values())
    .sort((x, y) => parseTs(y.time) - parseTs(x.time))
    .slice(0, 100)
    .map((x, idx) => ({ _id: idx + 1, ...x }));

  return {
    schemaVersion: 3,
    app: 'webible',
    updatedAt: Math.max(nowMs, a.updatedAt, b.updatedAt),
    position,
    bookmarks,
    history,
    emphases,
    emphasesUpdatedAt,
    notes,
    readingPlanRounds,
    readingPlanRecords,
    deleted,
  };
}

async function ensureSchema(db) {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS sync_state (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at INTEGER NOT NULL)'
    )
    .run();
}

function parseRangeHeader(rangeHeader, totalSize) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const spec = rangeHeader.slice(6).split(',')[0].trim();
  const [startStr, endStr] = spec.split('-');
  if (startStr === '' && endStr !== '') {
    const suffix = Number(endStr);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    const offset = Math.max(0, totalSize - suffix);
    return { offset, length: totalSize - offset, end: totalSize - 1 };
  }
  const start = Number(startStr);
  const end = endStr === '' ? totalSize - 1 : Math.min(totalSize - 1, Number(endStr));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= totalSize) {
    return null;
  }
  return { offset: start, length: end - start + 1, end };
}

async function handleApkWarm(env, tag, filename) {
  if (!TAG_RE.test(tag) || !FILE_RE.test(filename)) {
    return jsonResponse({ ok: false, error: 'Invalid tag or filename' }, 400);
  }
  const key = `apk/${tag}/${filename}`;
  const existing = await env.RELEASES_R2.head(key);
  if (existing && existing.size > 1000000) {
    return jsonResponse({ ok: true, cached: true, key, size: existing.size });
  }
  const upstreamUrl = `${GITHUB_RELEASE_BASE}/${tag}/${filename}`;
  const upstream = await fetch(upstreamUrl, { redirect: 'follow' });
  if (!upstream.ok || !upstream.body) {
    return jsonResponse({ ok: false, error: `Upstream HTTP ${upstream.status}` }, 502);
  }
  const len = Number(upstream.headers.get('content-length') || 0);
  if (len <= 0) {
    return jsonResponse({ ok: false, error: 'Upstream missing content-length' }, 502);
  }
  const fixed = new FixedLengthStream(len);
  const pipePromise = upstream.body.pipeTo(fixed.writable);
  await Promise.all([
    pipePromise,
    env.RELEASES_R2.put(key, fixed.readable, {
      httpMetadata: {
        contentType: 'application/vnd.android.package-archive',
        contentDisposition: `attachment; filename="webible-${tag}.apk"`,
        cacheControl: 'public, max-age=31536000, immutable',
      },
      customMetadata: { tag, filename },
    }),
  ]);
  console.log(JSON.stringify({ event: 'apk_warmed', key, size: len }));
  return jsonResponse({ ok: true, cached: false, warmed: true, key, size: len });
}

async function handleApkDownload(request, env, ctx, tag, filename) {
  if (!TAG_RE.test(tag) || !FILE_RE.test(filename)) {
    return jsonResponse({ ok: false, error: 'Invalid APK path' }, 400);
  }
  const key = `apk/${tag}/${filename}`;
  const downloadName = filename === 'webible-latest.apk' ? `webible-${tag}.apk` : filename;
  const method = request.method.toUpperCase();

  // 1. Check R2 APAC cache first (supports HEAD + Range resume!)
  const head = await env.RELEASES_R2.head(key);
  if (head && head.size > 1000000) {
    const baseHeaders = {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': `attachment; filename="${downloadName}"`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'ETag': head.httpEtag,
      'X-Apk-Cache': 'R2-HIT',
      'Access-Control-Allow-Origin': '*',
    };

    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers: { ...baseHeaders, 'Content-Length': String(head.size) } });
    }

    const rangeHeader = request.headers.get('range');
    const parsedRange = parseRangeHeader(rangeHeader, head.size);
    if (rangeHeader && !parsedRange) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${head.size}`, 'Access-Control-Allow-Origin': '*' },
      });
    }

    if (parsedRange) {
      const obj = await env.RELEASES_R2.get(key, {
        range: { offset: parsedRange.offset, length: parsedRange.length },
      });
      if (!obj) return jsonResponse({ ok: false, error: 'R2 read failed' }, 500);
      return new Response(obj.body, {
        status: 206,
        headers: {
          ...baseHeaders,
          'Content-Length': String(parsedRange.length),
          'Content-Range': `bytes ${parsedRange.offset}-${parsedRange.end}/${head.size}`,
        },
      });
    }

    const obj = await env.RELEASES_R2.get(key);
    if (!obj) return jsonResponse({ ok: false, error: 'R2 read failed' }, 500);
    return new Response(obj.body, {
      status: 200,
      headers: { ...baseHeaders, 'Content-Length': String(head.size) },
    });
  }

  // 2. Cache miss: stream from GitHub Release immediately AND tee into R2 in background
  const upstreamUrl = `${GITHUB_RELEASE_BASE}/${tag}/${filename}`;
  const upstream = await fetch(upstreamUrl, { redirect: 'follow' });
  if (!upstream.ok || !upstream.body) {
    return jsonResponse({ ok: false, error: `GitHub Release fetch failed (HTTP ${upstream.status})` }, 502);
  }
  const len = Number(upstream.headers.get('content-length') || 0);
  const missHeaders = {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': `attachment; filename="${downloadName}"`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Apk-Cache': 'R2-MISS-BACKFILL',
    'Access-Control-Allow-Origin': '*',
    ...(len > 0 ? { 'Content-Length': String(len) } : {}),
  };

  if (method === 'HEAD') {
    await upstream.body.cancel();
    return new Response(null, { status: 200, headers: missHeaders });
  }

  if (len > 1000000 && env.RELEASES_R2) {
    const [clientStream, r2Stream] = upstream.body.tee();
    const fixed = new FixedLengthStream(len);
    ctx.waitUntil(
      Promise.all([
        r2Stream.pipeTo(fixed.writable),
        env.RELEASES_R2.put(key, fixed.readable, {
          httpMetadata: {
            contentType: 'application/vnd.android.package-archive',
            contentDisposition: `attachment; filename="${downloadName}"`,
            cacheControl: 'public, max-age=31536000, immutable',
          },
          customMetadata: { tag, filename },
        }),
      ]).catch((err) => {
        console.error(JSON.stringify({ event: 'r2_backfill_error', key, error: String(err) }));
      })
    );
    return new Response(clientStream, { status: 200, headers: missHeaders });
  }

  return new Response(upstream.body, { status: 200, headers: missHeaders });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {
      // Fast APAC R2-backed APK download mirror
      const warmMatch = url.pathname.match(/^\/apk\/warm\/([^/]+)\/([^/]+)$/);
      if (warmMatch && (method === 'POST' || method === 'PUT')) {
        return handleApkWarm(env, decodeURIComponent(warmMatch[1]), decodeURIComponent(warmMatch[2]));
      }
      const apkMatch = url.pathname.match(/^\/apk\/([^/]+)\/([^/]+)$/);
      if (apkMatch && (method === 'GET' || method === 'HEAD')) {
        return handleApkDownload(request, env, ctx, decodeURIComponent(apkMatch[1]), decodeURIComponent(apkMatch[2]));
      }

      const profileId =
        (url.searchParams.get('profile') || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'default';

      await ensureSchema(env.DB);

      if (url.pathname === '/' || url.pathname === '/health') {
        const row = await env.DB.prepare('SELECT updated_at FROM sync_state WHERE id = ?').bind(profileId).first();
        return jsonResponse({
          ok: true,
          service: 'webible-sync',
          profile: profileId,
          updatedAt: row ? row.updated_at : 0,
          apkMirror: Boolean(env.RELEASES_R2),
        });
      }

      if (url.pathname === '/sync') {
        if (method === 'GET') {
          const row = await env.DB.prepare('SELECT payload FROM sync_state WHERE id = ?').bind(profileId).first();
          const data = row ? normalizeState(JSON.parse(row.payload)) : emptyState();
          return jsonResponse({ ok: true, data });
        }

        if (method === 'POST' || method === 'PUT') {
          const lenHeader = Number(request.headers.get('content-length') || 0);
          if (lenHeader > MAX_BODY_BYTES) {
            return jsonResponse({ ok: false, error: 'Payload too large' }, 413);
          }

          const rawBody = await request.text();
          if (rawBody.length > MAX_BODY_BYTES) {
            return jsonResponse({ ok: false, error: 'Payload too large' }, 413);
          }

          let incoming;
          try {
            incoming = JSON.parse(rawBody);
          } catch {
            return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
          }

          const row = await env.DB.prepare('SELECT payload FROM sync_state WHERE id = ?').bind(profileId).first();
          const existing = row ? JSON.parse(row.payload) : emptyState();
          const nowMs = Date.now();
          const merged = mergeStates(existing, incoming, nowMs);

          await env.DB.prepare(
            'INSERT INTO sync_state (id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at'
          )
            .bind(profileId, JSON.stringify(merged), merged.updatedAt)
            .run();

          console.log(
            JSON.stringify({
              event: 'sync_merged',
              profile: profileId,
              device: incoming?.position?.device || 'unknown',
              pos: `${merged.position.bookIndex}:${merged.position.chapter}`,
              rounds: merged.readingPlanRounds.length,
              records: merged.readingPlanRecords.length,
              bookmarks: merged.bookmarks.length,
              notes: merged.notes.length,
            })
          );

          return jsonResponse({ ok: true, data: merged });
        }

        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
      }

      return jsonResponse({ ok: false, error: 'Not found' }, 404);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'worker_error',
          path: url.pathname,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return jsonResponse({ ok: false, error: 'Internal server error' }, 500);
    }
  },
};
