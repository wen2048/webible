/* WeBible Old-iPad Safari Offline PWA (ES6-safe for iOS 12+ Safari: no optional chaining / nullish coalescing) */
(function () {
  'use strict';

  var SETTINGS_KEY = 'webible_ipad_settings_v1';
  var POS_KEY = 'webible_ipad_pos_v1';
  var USER_KEY = 'webible_user_data_v2'; // Same schema as native/web app for 100% backup compatibility
  var SYNC_META_KEY = 'webible_ipad_sync_meta_v1';
  var IDB_NAME = 'webible_ipad_offline_v1';
  var IDB_STORE = 'books';
  var CLOUD_SYNC_BASE = 'https://webible-sync.lovegoodapp.com/sync';
  var syncProfileMatch = (typeof location !== 'undefined' && location.search) ? location.search.match(/[?&]sync_profile=([a-zA-Z0-9_-]+)/) : null;
  var CLOUD_SYNC_URL = syncProfileMatch ? (CLOUD_SYNC_BASE + '?profile=' + syncProfileMatch[1]) : CLOUD_SYNC_BASE;

  var VERSIONS = [
    { id: 'rcuv', name: '恢复本（简体）', shortName: '恢复本', desc: '含纲目、注解、串珠与书介', lang: 'zh-CN' },
    { id: 'cuv', name: '和合本（简体）', shortName: '和合本', desc: '经典中文和合本译本', lang: 'zh-CN' },
    { id: 'kjv', name: 'King James Version (KJV)', shortName: 'KJV', desc: '经典英文钦定本译本', lang: 'en-US' },
    { id: 'darby', name: 'Darby Bible', shortName: 'Darby', desc: '达秘英文直译本', lang: 'en-US' },
    { id: 'hwuv', name: '文理和合本', shortName: '文理', desc: '古文文理圣经译本', lang: 'zh-CN' }
  ];

  var THEMES = [
    { id: 'gray', label: '灰白', bg: '#EAEAEA', text: '#2B1B14' },
    { id: 'yellow', label: '浅黄', bg: '#F7F0E3', text: '#511D08' },
    { id: 'parchment', label: '米黄', bg: '#F9E5C4', text: '#4D3E33' },
    { id: 'deepGray', label: '深灰', bg: '#373737', text: '#EEEEEE' },
    { id: 'night', label: '黑夜', bg: '#0F0F0F', text: '#9B9B9B' }
  ];

  var MAPS = [
    { id: 'map_1', title: '旧约时代远古近东地区', sub: '美索不达米亚、迦南与埃及全图', file: './maps/map_1.png' },
    { id: 'map_2', title: '旧约时代的以色列', sub: '十二支派分地与南北国界', file: './maps/map_2.png' },
    { id: 'map_3', title: '新约时代的圣地', sub: '加利利、撒玛利亚与犹太全境', file: './maps/map_3.png' },
    { id: 'map_4', title: '保罗的行程', sub: '三次宣教旅程及往罗马路线', file: './maps/map_4.png' },
    { id: 'map_5', title: '神新约的经纶', sub: '福音书、书信与启示录结构总览', file: './maps/map_5.png' },
    { id: 'map_6', title: '七十个七与基督来临并圣徒被提图', sub: '但以理书与启示录末世预言时间轴', file: './maps/map_6.png' },
    { id: 'map_7', title: '耶稣基督的谱系', sub: '马太福音与路加福音家谱对照', file: './maps/map_7.png' },
    { id: 'map_8', title: '诸天之国与神的国分别图', sub: '从已过永远到新天新地的国度全览', file: './maps/map_8.png' },
    { id: 'map_9', title: '兽的数字', sub: '启示录 666 希伯来/希腊字母数值解析', file: './maps/map_9.png' }
  ];

  var PLANS = {
    '0_1': { type: 0, ot: 1, title: '旧约精读计划（364天）', file: './data/plans/a365ot.json', total: 364 },
    '0_0': { type: 0, ot: 0, title: '新约精读计划（364天）', file: './data/plans/a365nt.json', total: 364 },
    '1_1': { type: 1, ot: 1, title: '旧约泛读计划（365天）', file: './data/plans/b365ot.json', total: 365 },
    '1_0': { type: 1, ot: 0, title: '新约泛读计划（365天）', file: './data/plans/b365nt.json', total: 365 }
  };

  var SUP_DIGITS = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  var SUP_LETTERS = { a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', q: 'ᵠ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ' };
  var ZH_NUMS = { '零': 0, '〇': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '百': 100 };

  var state = {
    meta: null,
    booksById: {},
    bookDataMem: {},
    bookIndex: 1,
    chapter: 1,
    posUpdatedAt: 0,
    targetSection: null,
    chromeVisible: true,
    sidebarOpen: false,
    sidebarTestament: 0,
    sidebarSelectedBook: 1,
    settings: {
      theme: 'yellow',
      fontSize: 24,
      boldText: false,
      showOutline: true,
      showFootnote: false,
      showBead: false,
      showTopic: false,
      showDivider: false,
      enabledVersions: ['rcuv']
    },
    userData: {
      nextId: 1,
      bookmarks: [],
      history: [],
      emphases: [],
      notes: [],
      rounds: [],
      records: []
    },
    activeRoundId: null,
    tts: {
      open: false,
      speaking: false,
      section: null,
      rate: 1.0,
      repeat: 'sequence',
      runId: 0
    },
    plansCache: {},
    idb: null,
    cachedBookIds: {},
    lastScrollY: 0,
    toastTimer: null,
    syncMeta: {
      deleted: { bookmarks: {}, notes: {}, emphases: {}, rounds: {}, records: {} },
      emphasesUpdatedAt: {},
      lastSyncAt: null
    },
    syncInFlight: false,
    pendingResync: false,
    syncTimer: null,
    lastSyncDoneMs: 0
  };

  function $(id) { return document.getElementById(id); }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toSupNum(n) {
    return String(n).split('').map(function (c) { return SUP_DIGITS[c] || c; }).join('');
  }

  function toSupLet(s) {
    return String(s || '').toLowerCase().split('').map(function (c) { return SUP_LETTERS[c] || c; }).join('');
  }

  function formatNoteText(raw) {
    if (!raw) return '';
    return String(raw).replace(/\u02cd+/g, '\n\n').trim();
  }

  function showToast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 2200);
  }

  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        showToast('复制成功');
      }).catch(function () {
        fallbackCopy(txt);
      });
    } else {
      fallbackCopy(txt);
    }
  }

  function fallbackCopy(txt) {
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      showToast('复制成功');
    } catch (e) {
      showToast('复制失败，请手动长按选择');
    }
    document.body.removeChild(ta);
  }

  // ===== IndexedDB Offline Storage (works on iOS 10+ Safari) =====
  function openIdb() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) { resolve(null); return; }
      try {
        var req = window.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = function (e) {
          state.idb = e.target.result;
          refreshCachedBookKeys().then(function () { resolve(state.idb); });
        };
        req.onerror = function () { resolve(null); };
      } catch (err) {
        resolve(null);
      }
    });
  }

  function refreshCachedBookKeys() {
    return new Promise(function (resolve) {
      if (!state.idb) { resolve(); return; }
      try {
        var tx = state.idb.transaction([IDB_STORE], 'readonly');
        var store = tx.objectStore(IDB_STORE);
        var req = store.getAllKeys ? store.getAllKeys() : store.openCursor();
        var map = {};
        if (store.getAllKeys) {
          req.onsuccess = function (e) {
            var keys = e.target.result || [];
            for (var i = 0; i < keys.length; i++) map[keys[i]] = true;
            state.cachedBookIds = map;
            resolve();
          };
          req.onerror = function () { resolve(); };
        } else {
          req.onsuccess = function (e) {
            var cursor = e.target.result;
            if (cursor) {
              map[cursor.key] = true;
              cursor.continue();
            } else {
              state.cachedBookIds = map;
              resolve();
            }
          };
          req.onerror = function () { resolve(); };
        }
      } catch (e) {
        resolve();
      }
    });
  }

  function idbGet(id) {
    return new Promise(function (resolve) {
      if (!state.idb) { resolve(null); return; }
      try {
        var tx = state.idb.transaction([IDB_STORE], 'readonly');
        var req = tx.objectStore(IDB_STORE).get(id);
        req.onsuccess = function (e) { resolve(e.target.result || null); };
        req.onerror = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
  }

  function idbPut(obj) {
    return new Promise(function (resolve) {
      if (!state.idb) { resolve(false); return; }
      try {
        var tx = state.idb.transaction([IDB_STORE], 'readwrite');
        tx.objectStore(IDB_STORE).put(obj);
        tx.oncomplete = function () {
          state.cachedBookIds[obj.id] = true;
          resolve(true);
        };
        tx.onerror = function () { resolve(false); };
      } catch (e) {
        resolve(false);
      }
    });
  }

  function loadMeta() {
    return idbGet('meta').then(function (cached) {
      if (cached && cached.books) {
        // Return immediately from Safari IndexedDB, silently refresh in background
        fetch('./data/meta.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (fresh) {
          if (fresh && fresh.books) idbPut({ id: 'meta', books: fresh.books });
        }).catch(function () {});
        return cached;
      }
      return fetch('./data/meta.json').then(function (r) {
        if (!r.ok) throw new Error('无法加载书卷目录');
        return r.json();
      }).then(function (data) {
        idbPut({ id: 'meta', books: data.books });
        return data;
      });
    });
  }

  function loadBook(bookIndex) {
    if (state.bookDataMem[bookIndex]) {
      return Promise.resolve(state.bookDataMem[bookIndex]);
    }
    return idbGet(bookIndex).then(function (cached) {
      if (cached && cached.c) {
        state.bookDataMem[bookIndex] = cached;
        return cached;
      }
      return fetch('./data/books/' + pad2(bookIndex) + '.json').then(function (r) {
        if (!r.ok) throw new Error('网络离线且本卷尚未缓存，请联网后点击「离线」一键缓存全本');
        return r.json();
      }).then(function (data) {
        state.bookDataMem[bookIndex] = data;
        idbPut(data);
        return data;
      });
    });
  }

  function loadPlan(key) {
    if (state.plansCache[key]) return Promise.resolve(state.plansCache[key]);
    var p = PLANS[key];
    var idbKey = 'plan_' + key;
    return idbGet(idbKey).then(function (cached) {
      if (cached && cached.days) {
        state.plansCache[key] = cached.days;
        return cached.days;
      }
      return fetch(p.file).then(function (r) { return r.json(); }).then(function (days) {
        state.plansCache[key] = days;
        idbPut({ id: idbKey, days: days });
        return days;
      });
    });
  }

  // ===== Local Preferences & User Data =====
  function loadLocalStorage() {
    try {
      var s = localStorage.getItem(SETTINGS_KEY);
      if (s) {
        var parsed = JSON.parse(s);
        for (var k in parsed) {
          if (Object.prototype.hasOwnProperty.call(parsed, k)) state.settings[k] = parsed[k];
        }
      }
      var p = localStorage.getItem(POS_KEY);
      if (p) {
        var pos = JSON.parse(p);
        if (pos.bookIndex) state.bookIndex = pos.bookIndex;
        if (pos.chapter) state.chapter = pos.chapter;
        var nonDef = state.bookIndex !== 1 || state.chapter !== 1;
        state.posUpdatedAt = (typeof pos.updatedAt === 'number' && pos.updatedAt > 0) ? pos.updatedAt : (nonDef ? 1 : 0);
      }
      var u = localStorage.getItem(USER_KEY);
      if (u) {
        var ud = JSON.parse(u);
        for (var uk in ud) {
          if (Object.prototype.hasOwnProperty.call(ud, uk)) state.userData[uk] = ud[uk];
        }
      }
      var sm = localStorage.getItem(SYNC_META_KEY);
      if (sm) {
        var parsedSm = JSON.parse(sm);
        if (parsedSm && parsedSm.deleted) {
          var buckets = ['bookmarks', 'notes', 'emphases', 'rounds', 'records'];
          for (var bi = 0; bi < buckets.length; bi++) {
            var bk = buckets[bi];
            if (parsedSm.deleted[bk] && typeof parsedSm.deleted[bk] === 'object') {
              state.syncMeta.deleted[bk] = parsedSm.deleted[bk];
            }
          }
        }
        if (parsedSm && parsedSm.emphasesUpdatedAt) state.syncMeta.emphasesUpdatedAt = parsedSm.emphasesUpdatedAt;
        if (parsedSm && typeof parsedSm.lastSyncAt === 'number') state.syncMeta.lastSyncAt = parsedSm.lastSyncAt;
      }
      if (state.userData.rounds && state.userData.rounds.length > 0) {
        state.activeRoundId = state.userData.rounds[0]._id;
      }
    } catch (e) {}
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (e) {}
  }

  function savePosition() {
    try {
      localStorage.setItem(POS_KEY, JSON.stringify({
        bookIndex: state.bookIndex,
        chapter: state.chapter,
        updatedAt: state.posUpdatedAt
      }));
    } catch (e) {}
  }

  function saveSyncMeta() {
    try { localStorage.setItem(SYNC_META_KEY, JSON.stringify(state.syncMeta)); } catch (e) {}
  }

  function saveUserData(skipSync) {
    try { localStorage.setItem(USER_KEY, JSON.stringify(state.userData)); } catch (e) {}
    if (!skipSync) scheduleCloudSync(900);
  }

  // ===== Zero-Config Bidirectional Cloud Sync =====
  function syncRoundKey(r) {
    return String(Number(r.type) || 0) + '|' + String(Number(r.ot) || 0) + '|' + String(r.start_time || '');
  }

  function syncVerseKey(x) {
    return String(Number(x.book_index) || 1) + '|' + String(Number(x.chapter) || 1) + '|' + String(Number(x.section) || 1) + '|' + String(Number(x.flag) || 0);
  }

  function syncNoteContentKey(n) {
    return syncVerseKey(n) + '|' + String(n.title || '') + '|' + String(n.note || '');
  }

  function recordSyncTombstone(bucket, key) {
    var now = Date.now();
    var map = state.syncMeta.deleted[bucket];
    if (!map) {
      map = {};
      state.syncMeta.deleted[bucket] = map;
    }
    if (!map[key] || now > map[key]) map[key] = now;
    saveSyncMeta();
  }

  function computeSyncFingerprint(ud) {
    var rMap = {};
    var rounds = (ud.rounds || []).map(function (r) {
      var rk = syncRoundKey(r);
      rMap[r._id] = rk;
      return rk + '|' + (r.current || 0) + '|' + (r.total || 0) + '|' + (r.end_time || '');
    }).sort();
    var records = (ud.records || []).map(function (rec) {
      return (rMap[rec.round_id] || rec.round_id) + '|' + rec.day + '|' + rec.time;
    }).sort();
    var bookmarks = (ud.bookmarks || []).map(function (b) {
      return syncVerseKey(b) + '|' + b.time;
    }).sort();
    var notes = (ud.notes || []).map(function (n) {
      return syncNoteContentKey(n) + '|' + n.time;
    }).sort();
    var emphases = (ud.emphases || []).map(function (e) {
      return syncVerseKey(e) + '|' + (e.version || 'rcuv') + '|' + e.location + '|' + e.length + '|' + e.type;
    }).sort();
    var history = (ud.history || []).map(function (h) {
      return h.book_index + '|' + h.chapter + '|' + h.time;
    }).sort();
    return JSON.stringify({ r: rounds, rec: records, bm: bookmarks, n: notes, e: emphases, h: history });
  }

  function formatSyncTimeLabel(ts) {
    if (!ts) return '尚未同步';
    var diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    var d = new Date(ts);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function scheduleCloudSync(delayMs) {
    if (state.syncTimer) clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(function () {
      state.syncTimer = null;
      runCloudSync('auto', 0);
    }, typeof delayMs === 'number' ? delayMs : 1000);
  }

  function runCloudSync(reason, minIntervalMs, onDone) {
    if (minIntervalMs && (Date.now() - state.lastSyncDoneMs < minIntervalMs)) {
      if (onDone) onDone({ ok: true, skipped: true });
      return;
    }
    if (state.syncInFlight) {
      state.pendingResync = true;
      if (onDone) onDone({ ok: true, queued: true });
      return;
    }
    state.syncInFlight = true;

    var localFp = computeSyncFingerprint(state.userData);
    var payload = {
      schemaVersion: 3,
      app: 'webible',
      updatedAt: Date.now(),
      position: {
        bookIndex: state.bookIndex,
        chapter: state.chapter,
        updatedAt: state.posUpdatedAt,
        device: 'ipad-web'
      },
      bookmarks: state.userData.bookmarks || [],
      history: state.userData.history || [],
      emphases: state.userData.emphases || [],
      emphasesUpdatedAt: state.syncMeta.emphasesUpdatedAt || {},
      notes: state.userData.notes || [],
      readingPlanRounds: state.userData.rounds || [],
      readingPlanRecords: state.userData.records || [],
      deleted: state.syncMeta.deleted || { bookmarks: {}, notes: {}, emphases: {}, rounds: {}, records: {} }
    };

    var finished = false;
    function finish(res) {
      if (finished) return;
      finished = true;
      state.syncInFlight = false;
      if (onDone) onDone(res);
      if (state.pendingResync) {
        state.pendingResync = false;
        scheduleCloudSync(600);
      }
    }

    var timeoutId = setTimeout(function () {
      finish({ ok: false, error: '连接超时' });
    }, 8500);

    fetch(CLOUD_SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (resp) {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    }).then(function (json) {
      clearTimeout(timeoutId);
      if (!json || !json.ok || !json.data) throw new Error('同步返回异常');
      var merged = json.data;
      var now = Date.now();
      state.lastSyncDoneMs = now;
      state.syncMeta.lastSyncAt = now;
      if (merged.deleted) state.syncMeta.deleted = merged.deleted;
      if (merged.emphasesUpdatedAt) state.syncMeta.emphasesUpdatedAt = merged.emphasesUpdatedAt;
      saveSyncMeta();

      var posChanged = false;
      if (merged.position && merged.position.updatedAt > state.posUpdatedAt && !state.tts.speaking) {
        var targetBook = state.booksById[merged.position.bookIndex];
        var clampedCh = targetBook ? Math.max(1, Math.min(targetBook.chapters, merged.position.chapter)) : Math.max(1, merged.position.chapter);
        posChanged = (state.bookIndex !== merged.position.bookIndex || state.chapter !== clampedCh);
        state.bookIndex = merged.position.bookIndex;
        state.chapter = clampedCh;
        state.posUpdatedAt = merged.position.updatedAt;
        savePosition();
      }

      var mergedUd = {
        bookmarks: merged.bookmarks || [],
        history: merged.history || [],
        emphases: merged.emphases || [],
        notes: merged.notes || [],
        rounds: merged.readingPlanRounds || [],
        records: merged.readingPlanRecords || []
      };
      var dataChanged = computeSyncFingerprint(mergedUd) !== localFp;
      if (dataChanged) {
        var oldActiveKey = null;
        if (state.activeRoundId) {
          for (var ri = 0; ri < state.userData.rounds.length; ri++) {
            if (state.userData.rounds[ri]._id === state.activeRoundId) {
              oldActiveKey = syncRoundKey(state.userData.rounds[ri]);
              break;
            }
          }
        }
        var maxId = 1;
        var allArrs = [mergedUd.bookmarks, mergedUd.history, mergedUd.emphases, mergedUd.notes, mergedUd.rounds, mergedUd.records];
        for (var ai = 0; ai < allArrs.length; ai++) {
          for (var aj = 0; aj < allArrs[ai].length; aj++) {
            if (allArrs[ai][aj]._id >= maxId) maxId = allArrs[ai][aj]._id + 1;
          }
        }
        state.userData = {
          nextId: maxId,
          bookmarks: mergedUd.bookmarks,
          history: mergedUd.history,
          emphases: mergedUd.emphases,
          notes: mergedUd.notes,
          rounds: mergedUd.rounds,
          records: mergedUd.records
        };
        if (oldActiveKey) {
          var foundId = null;
          for (var rj = 0; rj < state.userData.rounds.length; rj++) {
            if (syncRoundKey(state.userData.rounds[rj]) === oldActiveKey) {
              foundId = state.userData.rounds[rj]._id;
              break;
            }
          }
          state.activeRoundId = foundId || (state.userData.rounds[0] ? state.userData.rounds[0]._id : null);
        } else if (!state.activeRoundId && state.userData.rounds.length > 0) {
          state.activeRoundId = state.userData.rounds[0]._id;
        }
        saveUserData(true);
      }

      if (posChanged || dataChanged) {
        renderChapter();
        renderSidebarIfOpen();
      }
      if (posChanged && reason !== 'manual') {
        var bInfo = state.booksById[state.bookIndex];
        showToast('已同步进度：' + (bInfo ? bInfo.name : '') + ' 第' + state.chapter + '章');
      }
      finish({ ok: true, positionChanged: posChanged, dataChanged: dataChanged });
    }).catch(function (err) {
      clearTimeout(timeoutId);
      finish({ ok: false, error: err && err.message ? err.message : '网络不可用' });
    });
  }

  function applyTheme() {
    document.body.className = 'theme-' + state.settings.theme;
    var metaColor = $('meta-theme-color');
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === state.settings.theme && metaColor) {
        metaColor.setAttribute('content', THEMES[i].bg);
      }
    }
  }

  // ===== Chrome Visibility (WeRead-style full-screen) =====
  function setChromeVisible(vis) {
    state.chromeVisible = vis;
    $('top-bar').classList.toggle('hidden', !vis);
    $('bottom-bar').classList.toggle('hidden', !vis);
    $('immersive-caption').classList.toggle('hidden', vis);
    updateCompareBanner();
    updateTtsUi();
  }

  function updateCompareBanner() {
    var vers = state.settings.enabledVersions;
    var banner = $('compare-banner');
    if (state.chromeVisible && vers.length > 1) {
      var names = vers.map(function (id) {
        for (var i = 0; i < VERSIONS.length; i++) if (VERSIONS[i].id === id) return VERSIONS[i].shortName;
        return id;
      });
      $('compare-banner-text').textContent = '对照模式：' + names.join(' + ');
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
    var navVer = $('nav-versions');
    if (navVer) navVer.classList.toggle('active', vers.length > 1);
  }

  // ===== Scripture Reference Parser (for Footnote Jump Chips) =====
  function parseChineseNum(str) {
    if (/^\d+$/.test(str)) return parseInt(str, 10);
    if (!str) return null;
    if (str.indexOf('十') === -1 && str.indexOf('百') === -1) {
      var digits = '';
      for (var i = 0; i < str.length; i++) {
        if (typeof ZH_NUMS[str[i]] === 'undefined') return null;
        digits += String(ZH_NUMS[str[i]]);
      }
      return parseInt(digits, 10);
    }
    var total = 0, cur = 0;
    for (var j = 0; j < str.length; j++) {
      var v = ZH_NUMS[str[j]];
      if (typeof v === 'undefined') return null;
      if (v === 100) { total += (cur === 0 ? 1 : cur) * 100; cur = 0; }
      else if (v === 10) { total += (cur === 0 ? 1 : cur) * 10; cur = 0; }
      else { cur = v; }
    }
    return total + cur;
  }

  function extractRefs(text) {
    if (!text || !state.meta) return [];
    var books = state.meta.books.slice().sort(function (a, b) { return b.abbr.length - a.abbr.length; });
    var abbrMap = {};
    var parts = [];
    for (var i = 0; i < books.length; i++) {
      abbrMap[books[i].abbr] = books[i];
      parts.push(books[i].abbr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    }
    var re = new RegExp('(' + parts.join('|') + ')\\s*([一二三四五六七八九十百零〇]+|\\d+)[:：]?(\\d+)', 'g');
    var seen = {};
    var out = [];
    var m;
    while ((m = re.exec(text)) !== null) {
      var b = abbrMap[m[1]];
      var ch = parseChineseNum(m[2]);
      var sec = parseInt(m[3], 10);
      if (b && ch && ch >= 1 && ch <= b.chapters && sec >= 1) {
        var k = b.id + ':' + ch + ':' + sec;
        if (!seen[k]) {
          seen[k] = true;
          out.push({ label: b.abbr + ' ' + ch + ':' + sec, bookIndex: b.id, chapter: ch, section: sec });
        }
      }
    }
    return out;
  }

  // ===== Render Chapter =====
  function renderChapter() {
    var book = state.booksById[state.bookIndex];
    if (!book) return;

    $('btn-title').textContent = book.name + ' 第' + state.chapter + '章 ▾';
    $('immersive-caption').textContent = book.name + ' ' + state.chapter;
    var atStart = state.bookIndex === 1 && state.chapter === 1;
    var atEnd = state.bookIndex === 66 && state.chapter === book.chapters;
    $('btn-prev-top').disabled = atStart;
    $('btn-prev-chapter').disabled = atStart;
    $('btn-next-top').disabled = atEnd;
    $('btn-next-chapter').disabled = atEnd;
    updateCompareBanner();
    renderSidebarIfOpen();

    var contentEl = $('reader-content');
    contentEl.innerHTML = '<div class="loading-box">正在加载 ' + escHtml(book.name) + ' 第' + state.chapter + '章…</div>';
    $('chapter-footer').classList.add('hidden');

    loadBook(state.bookIndex).then(function (bookData) {
      var chData = bookData.c[String(state.chapter)];
      if (!chData) {
        contentEl.innerHTML = '<div class="loading-box">未找到本章经文</div>';
        return;
      }

      // Record reading history
      if (chData.v && chData.v.length > 0) {
        state.userData.history = state.userData.history.filter(function (h) {
          return !(h.book_index === state.bookIndex && h.chapter === state.chapter);
        });
        state.userData.history.unshift({
          _id: state.userData.nextId++,
          book_index: state.bookIndex,
          chapter: state.chapter,
          section: 1,
          flag: 0,
          content: chData.v[0][2].slice(0, 60),
          time: new Date().toISOString(),
          version: state.settings.enabledVersions[0] || 'rcuv'
        });
        if (state.userData.history.length > 100) state.userData.history = state.userData.history.slice(0, 100);
        saveUserData(true);
      }

      paintChapterDom(book, chData);
    }).catch(function (err) {
      contentEl.innerHTML =
        '<div class="loading-box">' + escHtml(err.message || String(err)) +
        '<br><button id="btn-retry-offline" class="primary-btn" style="max-width:260px;margin:16px auto 0">打开离线缓存管理</button></div>';
      var btn = $('btn-retry-offline');
      if (btn) btn.onclick = openOfflineSheet;
    });
  }

  function paintChapterDom(book, chData) {
    var contentEl = $('reader-content');
    var s = state.settings;
    var fontSize = s.fontSize;
    var lineHeight = Math.round(fontSize * 1.72);
    var numSize = Math.max(13, Math.min(20, Math.round(fontSize * 0.65)));
    var gutterW = Math.max(42, Math.round(numSize * 2.4));

    // Group outlines, footnotes, beads by sec_flag
    var outMap = {}, fnMap = {}, beadMap = {};
    var i, item, k;
    for (i = 0; i < (chData.o || []).length; i++) {
      item = chData.o[i];
      k = item[0] + '_' + item[1];
      if (!outMap[k]) outMap[k] = [];
      outMap[k].push(item);
    }
    for (i = 0; i < (chData.f || []).length; i++) {
      item = chData.f[i];
      k = item[0] + '_' + item[1];
      if (!fnMap[k]) fnMap[k] = [];
      fnMap[k].push(item);
    }
    for (i = 0; i < (chData.b || []).length; i++) {
      item = chData.b[i];
      k = item[0] + '_' + item[1];
      if (!beadMap[k]) beadMap[k] = [];
      beadMap[k].push(item);
    }

    // Bookmarks & notes lookup
    var bmSet = {}, noteSet = {};
    for (i = 0; i < state.userData.bookmarks.length; i++) {
      var bm = state.userData.bookmarks[i];
      if (bm.book_index === book.id && bm.chapter === state.chapter) bmSet[bm.section + '_' + (bm.flag || 0)] = true;
    }
    for (i = 0; i < state.userData.notes.length; i++) {
      var nt = state.userData.notes[i];
      if (nt.book_index === book.id && nt.chapter === state.chapter) noteSet[nt.section + '_' + (nt.flag || 0)] = true;
    }

    var showRcuv = s.enabledVersions.indexOf('rcuv') !== -1;
    var otherVers = s.enabledVersions.filter(function (v) { return v !== 'rcuv'; });
    var isCompare = s.enabledVersions.length > 1;
    var html = [];

    if (s.showTopic && state.chapter === 1 && book.topic) {
      html.push('<div class="topic-box"><strong>主题：</strong>' + escHtml(book.topic) + '</div>');
    }

    for (i = 0; i < chData.v.length; i++) {
      var v = chData.v[i]; // [sec, flag, content]
      var sec = v[0], flag = v[1], text = v[2];
      k = sec + '_' + flag;

      // Outlines
      if (s.showOutline && outMap[k]) {
        html.push('<div class="outline-band">');
        for (var oi = 0; oi < outMap[k].length; oi++) {
          var o = outMap[k][oi]; // [sec, flag, level, text]
          var indent = Math.min(2, Math.max(0, o[2] - 1)) * 14;
          var oSize = Math.max(14, Math.min(24, fontSize - 4));
          html.push('<div class="outline-line' + (o[2] <= 2 ? ' major' : '') + '" style="padding-left:' + indent + 'px;font-size:' + oSize + 'px">' + escHtml(o[3]) + '</div>');
        }
        html.push('</div>');
      }

      var secLabel = flag === 1 ? sec + '上' : (flag === 2 ? sec + '下' : String(sec));
      var isSpeakingRow = state.tts.speaking && state.tts.section === sec;
      var rowCls = 'verse-row' +
        (isSpeakingRow ? ' speaking' : '') +
        (state.targetSection === sec ? ' highlighted' : '') +
        (s.showDivider ? ' with-divider' : '');

      html.push('<div class="' + rowCls + '" data-sec="' + sec + '" data-flag="' + flag + '" id="verse-' + sec + '-' + flag + '">');
      html.push('<div class="verse-gutter' + (isSpeakingRow || bmSet[k] ? ' active' : '') + '" data-action="verse-menu" style="width:' + gutterW + 'px;font-size:' + numSize + 'px;line-height:' + lineHeight + 'px">' +
        escHtml(secLabel) + (bmSet[k] ? '<div style="font-size:10px;line-height:10px;margin-top:-4px">★</div>' : '') +
        (noteSet[k] ? '<div style="font-size:10px;line-height:12px">✎</div>' : '') +
        '</div>');

      html.push('<div class="verse-body" style="font-size:' + fontSize + 'px;line-height:' + lineHeight + 'px;font-weight:' + (s.boldText ? '600' : '400') + '">');

      if (showRcuv) {
        if (isCompare) html.push('<span class="ver-tag">恢复本</span>');
        html.push(renderVerseRichHtml(text, fnMap[k] || [], beadMap[k] || [], s.showFootnote, s.showBead, sec, flag));
      }

      if (flag !== 2) {
        for (var vi = 0; vi < otherVers.length; vi++) {
          var vid = otherVers[vi];
          var extraTxt = chData.t && chData.t[vid] ? chData.t[vid][String(sec)] : '';
          if (extraTxt) {
            var vMeta = null;
            for (var vm = 0; vm < VERSIONS.length; vm++) if (VERSIONS[vm].id === vid) vMeta = VERSIONS[vm];
            html.push('<div class="' + (isCompare ? 'parallel-ver' : '') + '">');
            if (isCompare && vMeta) html.push('<span class="ver-tag">' + escHtml(vMeta.shortName) + '</span>');
            html.push(escHtml(extraTxt) + '</div>');
          }
        }
      }

      html.push('</div></div>');
    }

    contentEl.innerHTML = html.join('');
    $('chapter-footer').classList.remove('hidden');

    if (state.targetSection) {
      state.ignoreScrollHideUntil = Date.now() + 700;
      var targetEl = document.querySelector('[data-sec="' + state.targetSection + '"]');
      if (targetEl && targetEl.scrollIntoView) {
        targetEl.scrollIntoView({ block: 'center' });
      }
      state.targetSection = null;
    } else {
      state.ignoreScrollHideUntil = Date.now() + 400;
      $('reader-scroll').scrollTop = 0;
    }
  }

  function renderVerseRichHtml(text, fns, beads, showFn, showBead, sec, flag) {
    if (!showFn && !showBead) return escHtml(text);
    var markers = {};
    var i, idx;
    if (showFn) {
      for (i = 0; i < fns.length; i++) {
        idx = Math.max(0, Math.min(text.length, fns[i][2] - 1));
        if (!markers[idx]) markers[idx] = [];
        markers[idx].push('<span class="sup-fn" data-fn-sec="' + sec + '" data-fn-flag="' + flag + '" data-fn-seq="' + fns[i][3] + '">' + toSupNum(fns[i][3]) + '</span>');
      }
    }
    if (showBead) {
      for (i = 0; i < beads.length; i++) {
        idx = Math.max(0, Math.min(text.length, beads[i][2] - 1));
        if (!markers[idx]) markers[idx] = [];
        markers[idx].push('<span class="sup-bead" data-bead-sec="' + sec + '" data-bead-flag="' + flag + '" data-bead-idx="' + i + '">' + toSupLet(beads[i][3]) + '</span>');
      }
    }
    var out = '';
    for (i = 0; i < text.length; i++) {
      if (markers[i]) out += markers[i].join('');
      out += escHtml(text.charAt(i));
    }
    if (markers[text.length]) out += markers[text.length].join('');
    return out;
  }

  function navigateTo(bookIndex, chapter, section) {
    stopTts();
    var b = state.booksById[bookIndex];
    if (!b) return;
    state.bookIndex = bookIndex;
    state.chapter = Math.max(1, Math.min(b.chapters, chapter));
    state.posUpdatedAt = Date.now();
    state.targetSection = section || null;
    savePosition();
    renderChapter();
    scheduleCloudSync(1200);
  }

  function goPrevChapter() {
    if (state.chapter > 1) {
      navigateTo(state.bookIndex, state.chapter - 1);
    } else if (state.bookIndex > 1) {
      var prev = state.booksById[state.bookIndex - 1];
      if (prev) navigateTo(prev.id, prev.chapters);
    }
  }

  function goNextChapter() {
    var cur = state.booksById[state.bookIndex];
    if (cur && state.chapter < cur.chapters) {
      navigateTo(state.bookIndex, state.chapter + 1);
    } else if (state.bookIndex < 66) {
      navigateTo(state.bookIndex + 1, 1);
    }
  }

  // ===== Modal Sheet Helper =====
  function openModal(opts) {
    $('modal-title').textContent = opts.title || '';
    $('modal-subtitle').textContent = opts.subtitle || '';
    $('modal-header-right').innerHTML = '';
    if (opts.headerRight) $('modal-header-right').appendChild(opts.headerRight);
    var sheet = $('modal-sheet');
    var body = $('modal-body');
    sheet.classList.toggle('tall', Boolean(opts.tall));
    body.classList.toggle('no-pad', Boolean(opts.noPad));
    body.innerHTML = '';
    if (typeof opts.content === 'string') body.innerHTML = opts.content;
    else if (opts.content) body.appendChild(opts.content);
    $('modal-overlay').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-overlay').classList.add('hidden');
  }

  // ===== iPad Landscape Sidebar =====
  function renderSidebarIfOpen() {
    var sb = $('ipad-sidebar');
    if (!state.sidebarOpen || !state.meta) {
      sb.classList.remove('open-desktop');
      sb.classList.add('hidden');
      return;
    }
    sb.classList.remove('hidden');
    sb.classList.add('open-desktop');

    var booksEl = $('sidebar-books');
    var chapsEl = $('sidebar-chapters');
    var list = state.meta.books.filter(function (b) { return b.testament === state.sidebarTestament; });
    var bHtml = [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var act = b.id === state.sidebarSelectedBook;
      bHtml.push('<button class="book-item' + (act ? ' active' : '') + '" data-sb-book="' + b.id + '" type="button"><span>' + escHtml(b.name) + '</span><span style="font-size:12px;opacity:.6">' + b.chapters + '</span></button>');
    }
    booksEl.innerHTML = bHtml.join('');

    var selBook = state.booksById[state.sidebarSelectedBook] || list[0];
    if (selBook) {
      var cHtml = ['<div style="font-size:13px;font-weight:700;color:var(--text2);margin-bottom:8px">' + escHtml(selBook.name) + '（共' + selBook.chapters + '章）</div><div class="chap-grid">'];
      for (var c = 1; c <= selBook.chapters; c++) {
        var isCur = selBook.id === state.bookIndex && c === state.chapter;
        cHtml.push('<button class="chap-btn' + (isCur ? ' active' : '') + '" data-sb-chap="' + c + '" data-sb-bid="' + selBook.id + '" type="button">' + c + '</button>');
      }
      cHtml.push('</div>');
      chapsEl.innerHTML = cHtml.join('');
    }
  }

  // ===== 1. Book / Bookmark / History Drawer =====
  function openBookDrawer() {
    if (window.innerWidth >= 920) {
      state.sidebarOpen = !state.sidebarOpen;
      state.sidebarSelectedBook = state.bookIndex;
      state.sidebarTestament = state.bookIndex <= 39 ? 0 : 1;
      renderSidebarIfOpen();
      return;
    }

    var activeTab = 'books';
    var testament = state.bookIndex <= 39 ? 0 : 1;
    var selectedBookId = state.bookIndex;

    var wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.height = '100%';

    function renderInner() {
      var topHtml =
        '<div class="drawer-top">' +
          '<div class="seg-bar">' +
            '<button class="seg-btn' + (activeTab === 'books' ? ' active' : '') + '" data-dtab="books" type="button">书卷</button>' +
            '<button class="seg-btn' + (activeTab === 'bookmarks' ? ' active' : '') + '" data-dtab="bookmarks" type="button">收藏(' + state.userData.bookmarks.length + ')</button>' +
            '<button class="seg-btn' + (activeTab === 'history' ? ' active' : '') + '" data-dtab="history" type="button">历史</button>' +
          '</div>' +
          (activeTab === 'books'
            ? '<div class="row-flex" style="margin-top:10px">' +
                '<button class="chip-btn' + (testament === 0 ? ' active' : '') + '" data-dtest="0" type="button">旧约 (39卷)</button>' +
                '<button class="chip-btn' + (testament === 1 ? ' active' : '') + '" data-dtest="1" type="button">新约 (27卷)</button>' +
              '</div>'
            : '') +
        '</div>';

      var bodyHtml = '';
      if (activeTab === 'books') {
        var list = state.meta.books.filter(function (b) { return b.testament === testament; });
        var selBook = state.booksById[selectedBookId] || list[0];
        var booksStr = list.map(function (b) {
          var isCached = state.cachedBookIds[b.id] ? '·' : '';
          return '<button class="book-item' + (b.id === selBook.id ? ' active' : '') + '" data-dbook="' + b.id + '" type="button"><span>' + escHtml(b.name) + '</span><span style="font-size:12px;opacity:.6">' + isCached + b.chapters + '</span></button>';
        }).join('');
        var chapsStr = '<div style="font-size:13px;font-weight:700;color:var(--text2);margin-bottom:10px">' + escHtml(selBook.name) + '（共' + selBook.chapters + '章）</div><div class="chap-grid">';
        for (var c = 1; c <= selBook.chapters; c++) {
          var isCur = selBook.id === state.bookIndex && c === state.chapter;
          chapsStr += '<button class="chap-btn' + (isCur ? ' active' : '') + '" data-dchap="' + c + '" data-dbid="' + selBook.id + '" type="button">' + c + '</button>';
        }
        chapsStr += '</div>';
        bodyHtml = '<div class="drawer-split"><div class="book-col">' + booksStr + '</div><div class="chap-col">' + chapsStr + '</div></div>';
      } else if (activeTab === 'bookmarks') {
        if (state.userData.bookmarks.length === 0) {
          bodyHtml = '<div class="loading-box">无收藏<br><span style="font-size:13px">点击经文左侧节号即可收藏</span></div>';
        } else {
          bodyHtml = '<div style="flex:1;overflow-y:auto;padding:14px">' + state.userData.bookmarks.map(function (bm) {
            var b = state.booksById[bm.book_index];
            return '<div class="card-list" style="margin-bottom:10px"><div class="card-row">' +
              '<div style="flex:1;cursor:pointer" data-jump-b="' + bm.book_index + '" data-jump-c="' + bm.chapter + '" data-jump-s="' + bm.section + '">' +
                '<div class="card-row-title" style="color:var(--accent)">' + escHtml((b ? b.name : '') + ' ' + bm.chapter + ':' + bm.section) + '</div>' +
                '<div class="card-row-sub">' + escHtml(bm.content) + '</div>' +
              '</div>' +
              '<button data-del-bm="' + bm._id + '" style="padding:8px;color:var(--muted)" type="button">删除</button>' +
            '</div></div>';
          }).join('') + '</div>';
        }
      } else {
        if (state.userData.history.length === 0) {
          bodyHtml = '<div class="loading-box">无阅读历史</div>';
        } else {
          bodyHtml = '<div style="flex:1;overflow-y:auto;padding:14px"><button id="btn-clear-hist" class="secondary-btn" style="margin:0 0 12px" type="button">清空全部历史</button>' +
            state.userData.history.map(function (h) {
              var b = state.booksById[h.book_index];
              return '<div class="card-list" style="margin-bottom:8px"><button class="card-row" data-jump-b="' + h.book_index + '" data-jump-c="' + h.chapter + '" data-jump-s="' + (h.section || 1) + '" type="button">' +
                '<div><div class="card-row-title">' + escHtml((b ? b.name : '') + ' 第' + h.chapter + '章') + '</div>' +
                '<div class="card-row-sub">' + escHtml(h.content || '') + '</div></div><span>›</span></button></div>';
            }).join('') + '</div>';
        }
      }

      wrap.innerHTML = topHtml + bodyHtml;
    }

    wrap.onclick = function (e) {
      var t = e.target.closest('button, [data-jump-b]');
      if (!t) return;
      if (t.dataset.dtab) { activeTab = t.dataset.dtab; renderInner(); return; }
      if (t.dataset.dtest !== undefined) {
        testament = parseInt(t.dataset.dtest, 10);
        var first = state.meta.books.filter(function (b) { return b.testament === testament; })[0];
        if (first) selectedBookId = first.id;
        renderInner();
        return;
      }
      if (t.dataset.dbook) { selectedBookId = parseInt(t.dataset.dbook, 10); renderInner(); return; }
      if (t.dataset.dchap) {
        closeModal();
        navigateTo(parseInt(t.dataset.dbid, 10), parseInt(t.dataset.dchap, 10));
        return;
      }
      if (t.dataset.delBm) {
        var delId = parseInt(t.dataset.delBm, 10);
        var delTarget = state.userData.bookmarks.filter(function (x) { return x._id === delId; })[0];
        state.userData.bookmarks = state.userData.bookmarks.filter(function (x) { return x._id !== delId; });
        if (delTarget) recordSyncTombstone('bookmarks', syncVerseKey(delTarget));
        saveUserData();
        renderInner();
        renderChapter();
        return;
      }
      if (t.id === 'btn-clear-hist') {
        state.userData.history = [];
        saveUserData();
        renderInner();
        return;
      }
      if (t.dataset.jumpB) {
        closeModal();
        navigateTo(parseInt(t.dataset.jumpB, 10), parseInt(t.dataset.jumpC, 10), parseInt(t.dataset.jumpS || '1', 10));
      }
    };

    renderInner();
    openModal({ title: '经卷目录', tall: true, noPad: true, content: wrap });
  }

  // ===== 2. Verse Action Sheet & Footnotes =====
  function openVerseActions(sec, flag) {
    var book = state.booksById[state.bookIndex];
    var bData = state.bookDataMem[state.bookIndex];
    if (!book || !bData) return;
    var chData = bData.c[String(state.chapter)];
    var verse = null;
    for (var i = 0; i < chData.v.length; i++) {
      if (chData.v[i][0] === sec && chData.v[i][1] === flag) { verse = chData.v[i]; break; }
    }
    if (!verse) return;

    var fns = (chData.f || []).filter(function (f) { return f[0] === sec && f[1] === flag && f[4]; });
    var isBm = state.userData.bookmarks.some(function (bm) {
      return bm.book_index === book.id && bm.chapter === state.chapter && bm.section === sec && (bm.flag || 0) === flag;
    });
    var refLabel = book.name + ' ' + state.chapter + ':' + sec + (flag === 1 ? '上' : (flag === 2 ? '下' : ''));

    var div = document.createElement('div');
    div.className = 'card-list';
    var items = [];
    if (fns.length > 0) {
      items.push({ id: 'fn', label: '查看本节恢复本注解（' + fns.length + '条）', accent: true });
    }
    items.push({ id: 'tts', label: '从本节开始朗读', accent: true });
    items.push({ id: 'copy', label: '复制本节经文' });
    items.push({ id: 'bm', label: isBm ? '取消收藏' : '添加至收藏夹' });
    items.push({ id: 'note', label: '写灵修笔记' });

    div.innerHTML = items.map(function (it) {
      return '<button class="card-row" data-vact="' + it.id + '" type="button"><span class="card-row-title" style="' + (it.accent ? 'color:var(--accent)' : '') + '">' + escHtml(it.label) + '</span><span>›</span></button>';
    }).join('');

    div.onclick = function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var act = btn.dataset.vact;
      closeModal();
      if (act === 'fn') {
        var combined = fns.map(function (f) { return '【注' + f[3] + '】\n' + formatNoteText(f[4]); }).join('\n\n');
        openStudyNoteModal('恢复本注解', refLabel, combined);
      } else if (act === 'tts') {
        state.tts.open = true;
        setChromeVisible(false);
        startTtsFromSection(sec);
      } else if (act === 'copy') {
        copyText(book.abbr + state.chapter + ':' + sec + ' ' + verse[2]);
      } else if (act === 'bm') {
        if (isBm) {
          state.userData.bookmarks = state.userData.bookmarks.filter(function (bm) {
            return !(bm.book_index === book.id && bm.chapter === state.chapter && bm.section === sec && (bm.flag || 0) === flag);
          });
          recordSyncTombstone('bookmarks', syncVerseKey({ book_index: book.id, chapter: state.chapter, section: sec, flag: flag }));
          showToast('取消收藏成功');
        } else {
          state.userData.bookmarks.unshift({
            _id: state.userData.nextId++,
            book_index: book.id,
            chapter: state.chapter,
            section: sec,
            flag: flag,
            content: verse[2],
            time: new Date().toISOString(),
            version: 'rcuv'
          });
          showToast('收藏成功');
        }
        saveUserData();
        renderChapter();
      } else if (act === 'note') {
        openNoteEditor(book.id, state.chapter, sec, flag, verse[2]);
      }
    };

    openModal({ title: refLabel, subtitle: verse[2], content: div });
  }

  function openStudyNoteModal(title, subtitle, bodyText) {
    var refs = extractRefs(bodyText);
    var div = document.createElement('div');
    var copyBtn = document.createElement('button');
    copyBtn.className = 'pill-accent-btn';
    copyBtn.type = 'button';
    copyBtn.textContent = '复制';
    copyBtn.onclick = function () { copyText(title + ' ' + subtitle + '\n' + bodyText); };

    var html = '<div style="font-size:16px;line-height:1.75;white-space:pre-wrap;color:var(--text)">' + escHtml(bodyText) + '</div>';
    if (refs.length > 0) {
      html += '<div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--div)"><div style="font-size:12px;font-weight:700;color:var(--text2);margin-bottom:8px">文中引用经节（点击直达）</div><div>';
      for (var i = 0; i < Math.min(24, refs.length); i++) {
        html += '<button class="ref-chip" data-rb="' + refs[i].bookIndex + '" data-rc="' + refs[i].chapter + '" data-rs="' + refs[i].section + '" type="button">' + escHtml(refs[i].label) + '</button>';
      }
      html += '</div></div>';
    }
    div.innerHTML = html;
    div.onclick = function (e) {
      var btn = e.target.closest('button[data-rb]');
      if (!btn) return;
      closeModal();
      navigateTo(parseInt(btn.dataset.rb, 10), parseInt(btn.dataset.rc, 10), parseInt(btn.dataset.rs, 10));
    };
    openModal({ title: title, subtitle: subtitle, headerRight: copyBtn, content: div });
  }

  // ===== 3. Appearance Sheet =====
  function openAppearanceSheet() {
    var div = document.createElement('div');
    function render() {
      var s = state.settings;
      var pure = !s.showFootnote && !s.showBead;
      var presets = [{ l: '标准', v: 22 }, { l: '大字', v: 26 }, { l: '特大', v: 30 }, { l: '超大', v: 34 }];
      var toggles = [
        { k: 'showOutline', l: '经文纲目' },
        { k: 'showFootnote', l: '行内注解小数字（关则更清爽）' },
        { k: 'showBead', l: '经节串珠' },
        { k: 'showTopic', l: '书卷主题（第1章）' },
        { k: 'showDivider', l: '经节分割线' }
      ];
      div.innerHTML =
        '<div class="seg-bar">' +
          '<button class="seg-btn' + (pure ? ' active' : '') + '" data-ap="pure" type="button">清爽阅读（无小数字）</button>' +
          '<button class="seg-btn' + (!pure ? ' active' : '') + '" data-ap="study" type="button">研读模式（显示注解）</button>' +
        '</div>' +
        '<div class="section-label">字号与字重（长辈友好大字）</div>' +
        '<div class="row-flex">' +
          '<button class="chip-btn" data-fs="-2" type="button">A-</button>' +
          '<div class="chip-btn" style="cursor:default">' + s.fontSize + ' px</div>' +
          '<button class="chip-btn" data-fs="2" type="button">A+</button>' +
          '<button class="chip-btn' + (s.boldText ? ' active' : '') + '" data-bold="1" type="button">加粗</button>' +
        '</div>' +
        '<div class="row-flex" style="margin-top:8px">' +
          presets.map(function (p) {
            return '<button class="chip-btn' + (s.fontSize === p.v ? ' active' : '') + '" data-fset="' + p.v + '" type="button">' + p.l + '</button>';
          }).join('') +
        '</div>' +
        '<div class="section-label">5 套阅读主题</div>' +
        '<div class="row-flex">' +
          THEMES.map(function (t) {
            return '<button class="chip-btn" data-th="' + t.id + '" style="background:' + t.bg + ';color:' + t.text + ';border:' + (s.theme === t.id ? '2.5px solid var(--accent)' : '1px solid var(--div)') + '" type="button">' + t.label + '</button>';
          }).join('') +
        '</div>' +
        '<div class="section-label">显示选项</div>' +
        '<div class="card-list">' +
          toggles.map(function (t) {
            return '<button class="card-row" data-tog="' + t.k + '" type="button"><span class="card-row-title">' + t.l + '</span><span style="font-weight:700;color:' + (s[t.k] ? 'var(--accent)' : 'var(--muted)') + '">' + (s[t.k] ? '已开启' : '已关闭') + '</span></button>';
          }).join('') +
        '</div>';
    }

    div.onclick = function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var s = state.settings;
      if (btn.dataset.ap === 'pure') { s.showFootnote = false; s.showBead = false; }
      else if (btn.dataset.ap === 'study') { s.showFootnote = true; s.showOutline = true; }
      else if (btn.dataset.fs) { s.fontSize = Math.max(16, Math.min(38, s.fontSize + parseInt(btn.dataset.fs, 10))); }
      else if (btn.dataset.fset) { s.fontSize = parseInt(btn.dataset.fset, 10); }
      else if (btn.dataset.bold) { s.boldText = !s.boldText; }
      else if (btn.dataset.th) { s.theme = btn.dataset.th; applyTheme(); }
      else if (btn.dataset.tog) { s[btn.dataset.tog] = !s[btn.dataset.tog]; }
      saveSettings();
      render();
      renderChapter();
    };

    render();
    openModal({ title: '阅读排版与主题', content: div });
  }

  // ===== 4. Versions Sheet =====
  function openVersionsSheet() {
    var compareMode = state.settings.enabledVersions.length > 1;
    var div = document.createElement('div');
    function render() {
      var en = state.settings.enabledVersions;
      div.innerHTML =
        '<div class="seg-bar" style="margin-bottom:12px">' +
          '<button class="seg-btn' + (!compareMode ? ' active' : '') + '" data-vmode="single" type="button">单译本阅读</button>' +
          '<button class="seg-btn' + (compareMode ? ' active' : '') + '" data-vmode="multi" type="button">多译本对照</button>' +
        '</div>' +
        '<div class="card-list">' +
          VERSIONS.map(function (v) {
            var checked = en.indexOf(v.id) !== -1;
            return '<button class="card-row" data-vid="' + v.id + '" type="button">' +
              '<div><div class="card-row-title" style="' + (checked ? 'color:var(--accent)' : '') + '">' + escHtml(v.name) + '</div>' +
              '<div class="card-row-sub">' + escHtml(v.desc) + '</div></div>' +
              '<span style="font-size:18px;color:' + (checked ? 'var(--accent)' : 'var(--muted)') + '">' + (checked ? '✓' : '○') + '</span></button>';
          }).join('') +
        '</div>';
    }
    div.onclick = function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.vmode) {
        compareMode = btn.dataset.vmode === 'multi';
        if (!compareMode && state.settings.enabledVersions.length > 1) {
          state.settings.enabledVersions = [state.settings.enabledVersions[0]];
          saveSettings();
          renderChapter();
        }
        render();
        return;
      }
      if (btn.dataset.vid) {
        var vid = btn.dataset.vid;
        if (!compareMode) {
          state.settings.enabledVersions = [vid];
          saveSettings();
          closeModal();
          renderChapter();
        } else {
          var cur = state.settings.enabledVersions;
          if (cur.indexOf(vid) !== -1) {
            if (cur.length <= 1) { showToast('请至少选择一个译本'); return; }
            state.settings.enabledVersions = cur.filter(function (x) { return x !== vid; });
          } else {
            var order = ['rcuv', 'cuv', 'kjv', 'darby', 'hwuv'];
            state.settings.enabledVersions = order.filter(function (x) { return x === vid || cur.indexOf(x) !== -1; });
          }
          saveSettings();
          render();
          renderChapter();
        }
      }
    };
    render();
    openModal({ title: '圣经译本', subtitle: '支持单译本切换与多译本对照', content: div });
  }

  // ===== 5. Safari Offline Cache Manager =====
  function getCachedBookCount() {
    var cnt = 0;
    for (var i = 1; i <= 66; i++) if (state.cachedBookIds[i]) cnt++;
    return cnt;
  }

  function openOfflineSheet() {
    var div = document.createElement('div');
    var downloading = false;

    function render(progressMsg, pct) {
      var cnt = getCachedBookCount();
      div.innerHTML =
        '<div class="card-list" style="padding:14px">' +
          '<div class="card-row-title">Safari 本地离线缓存进度</div>' +
          '<div class="card-row-sub" style="margin-top:6px">已离线保存：<strong>' + cnt + ' / 66 卷</strong>（每打开一卷也会自动缓存）</div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + (typeof pct === 'number' ? pct : Math.round((cnt / 66) * 100)) + '%"></div></div>' +
          (progressMsg ? '<div style="font-size:13px;color:var(--accent);font-weight:600">' + escHtml(progressMsg) + '</div>' : '') +
          '<button id="btn-dl-all-books" class="primary-btn" type="button"' + (downloading ? ' disabled' : '') + '>' +
            (downloading ? '正在缓存至 Safari 本地…' : (cnt === 66 ? '已全本离线可用（点击重新校验）' : '一键离线缓存全本 66 卷圣经（约 9 MB）')) +
          '</button>' +
          '<button id="btn-dl-maps" class="secondary-btn" type="button"' + (downloading ? ' disabled' : '') + '>同时离线缓存 9 张圣经高清图表</button>' +
        '</div>' +
        '<div class="card-list" style="padding:14px;margin-top:14px">' +
          '<div class="card-row-title">旧款 iPad 最佳使用方式</div>' +
          '<div style="font-size:14px;line-height:1.75;color:var(--text2);margin-top:6px">' +
            '1. 在 Wi-Fi 下点击上方<strong>「一键离线缓存全本 66 卷圣经」</strong>，全部 5 个译本、注解、纲目与读经计划会直接存入 Safari 本地 IndexedDB。<br>' +
            '2. 点击 Safari 地址栏旁的<strong>分享按钮（方框加向上箭头）</strong> → 选择<strong>「添加到主屏幕」</strong>。<br>' +
            '3. 以后直接从 iPad 桌面图标打开，即可无地址栏全屏使用，<strong>飞行模式/断网也能完整读经与搜索</strong>。' +
          '</div>' +
        '</div>';

      var btnBooks = div.querySelector('#btn-dl-all-books');
      if (btnBooks) {
        btnBooks.onclick = function () {
          if (downloading) return;
          downloading = true;
          var done = 0;
          var queue = [];
          for (var b = 1; b <= 66; b++) queue.push(b);
          render('开始下载 66 卷圣经与 4 套读经计划…', 1);

          function nextBatch() {
            if (queue.length === 0) {
              // Also cache all 4 reading plans
              Promise.all([loadPlan('0_1'), loadPlan('0_0'), loadPlan('1_1'), loadPlan('1_0')])
                .then(function () {
                  downloading = false;
                  render('全部 66 卷圣经与读经计划已离线缓存完成！', 100);
                  showToast('全本圣经离线缓存完成');
                })
                .catch(function () {
                  downloading = false;
                  render('圣经已完成缓存（部分计划缓存失败，可重试）', 100);
                });
              return;
            }
            var chunk = queue.splice(0, 4);
            Promise.all(chunk.map(function (bid) {
              return loadBook(bid).then(function () {
                // Free from RAM to keep old iPad memory super low; stays persisted in IndexedDB!
                if (bid !== state.bookIndex) delete state.bookDataMem[bid];
                done++;
              });
            })).then(function () {
              render('正在缓存：' + done + ' / 66 卷…', Math.round((done / 66) * 100));
              setTimeout(nextBatch, 15);
            }).catch(function () {
              downloading = false;
              render('网络中断，已缓存 ' + getCachedBookCount() + ' / 66 卷，连网后可继续断点续传', Math.round((getCachedBookCount() / 66) * 100));
            });
          }
          nextBatch();
        };
      }

      var btnMaps = div.querySelector('#btn-dl-maps');
      if (btnMaps) {
        btnMaps.onclick = function () {
          if (!window.caches) { showToast('当前浏览器不支持图表离线缓存'); return; }
          downloading = true;
          render('正在缓存 9 张高清图表…', 20);
          caches.open('webible-ipad-shell-v3').then(function (cache) {
            return cache.addAll(MAPS.map(function (m) { return m.file; }));
          }).then(function () {
            downloading = false;
            render('9 张高清圣经图表已全部离线缓存！', 100);
            showToast('图表离线缓存完成');
          }).catch(function () {
            downloading = false;
            render('图表缓存失败，请检查网络连接', 0);
          });
        };
      }
    }

    render('', null);
    openModal({ title: 'Safari 本地离线缓存', subtitle: '存入 iPad 本地，断网亦可畅读全本圣经', content: div });
  }

  // ===== 6. Offline Full-Text Search =====
  function openSearchSheet() {
    var div = document.createElement('div');
    var cachedCnt = getCachedBookCount();
    div.innerHTML =
      '<div class="row-flex" style="margin-bottom:10px">' +
        '<input id="search-input" class="text-input" placeholder="输入关键词搜索经文和注解…" style="flex:1;margin-right:8px" />' +
        '<button id="btn-do-search" class="pill-accent-btn" style="padding:11px 16px;font-size:15px" type="button">搜索</button>' +
      '</div>' +
      '<div style="font-size:12px;color:var(--text2);margin-bottom:10px">' +
        '当前已离线缓存 ' + cachedCnt + '/66 卷' + (cachedCnt < 66 ? '（在「离线」中一键缓存全本即可离线搜索全本圣经）' : '（支持全本离线毫秒检索）') +
      '</div>' +
      '<div id="search-results"></div>';

    openModal({ title: '搜索经文与注解', tall: true, content: div });

    function doSearch() {
      var kw = ($('search-input').value || '').trim();
      if (!kw) return;
      var resEl = $('search-results');
      resEl.innerHTML = '<div class="loading-box">正在检索本地缓存…</div>';
      var kwLower = kw.toLowerCase();
      var verseMatches = [];
      var noteMatches = [];
      var bookIds = [];
      for (var b = 1; b <= 66; b++) {
        if (state.cachedBookIds[b] || state.bookDataMem[b]) bookIds.push(b);
      }
      if (bookIds.indexOf(state.bookIndex) === -1) bookIds.unshift(state.bookIndex);

      var idx = 0;
      function scanNext() {
        if (idx >= bookIds.length || (verseMatches.length >= 80 && noteMatches.length >= 80)) {
          var matches = verseMatches.concat(noteMatches).slice(0, 120);
          if (matches.length === 0) {
            resEl.innerHTML = '<div class="loading-box">未在已缓存书卷中找到「' + escHtml(kw) + '」</div>';
            return;
          }
          resEl.innerHTML = '<div style="font-size:12px;color:var(--text2);margin-bottom:8px">找到 ' + verseMatches.length + ' 条经文、' + noteMatches.length + ' 条注解（经文优先）</div>' +
            matches.map(function (m) {
              var bk = state.booksById[m.b];
              return '<div class="card-list" style="margin-bottom:8px"><button class="card-row" data-sb="' + m.b + '" data-sc="' + m.c + '" data-ss="' + m.s + '" type="button">' +
                '<div><div class="card-row-title" style="color:var(--accent)">' + escHtml((bk ? bk.name : '') + ' ' + m.c + ':' + m.s) + ' <span style="font-size:11px;color:var(--text2)">[' + m.tag + ']</span></div>' +
                '<div class="card-row-sub" style="font-size:14px;color:var(--text)">' + escHtml(m.txt.slice(0, 140)) + '</div></div></button></div>';
            }).join('');
          resEl.onclick = function (e) {
            var btn = e.target.closest('button[data-sb]');
            if (!btn) return;
            closeModal();
            navigateTo(parseInt(btn.dataset.sb, 10), parseInt(btn.dataset.sc, 10), parseInt(btn.dataset.ss, 10));
          };
          return;
        }
        var bid = bookIds[idx++];
        loadBook(bid).then(function (bData) {
          var chapters = bData.c || {};
          for (var chKey in chapters) {
            if (!Object.prototype.hasOwnProperty.call(chapters, chKey)) continue;
            var ch = chapters[chKey];
            if (verseMatches.length < 80) {
              for (var vi = 0; vi < ch.v.length; vi++) {
                if (ch.v[vi][2].toLowerCase().indexOf(kwLower) !== -1) {
                  verseMatches.push({ b: bid, c: parseInt(chKey, 10), s: ch.v[vi][0], tag: '经文', txt: ch.v[vi][2] });
                  if (verseMatches.length >= 80) break;
                }
              }
            }
            if (noteMatches.length < 80) {
              for (var fi = 0; fi < (ch.f || []).length; fi++) {
                if (ch.f[fi][4] && ch.f[fi][4].toLowerCase().indexOf(kwLower) !== -1) {
                  noteMatches.push({ b: bid, c: parseInt(chKey, 10), s: ch.f[fi][0], tag: '注解', txt: formatNoteText(ch.f[fi][4]) });
                  if (noteMatches.length >= 80) break;
                }
              }
            }
          }
          if (bid !== state.bookIndex) delete state.bookDataMem[bid];
          setTimeout(scanNext, 0);
        }).catch(function () { setTimeout(scanNext, 0); });
      }
      scanNext();
    }

    $('btn-do-search').onclick = doSearch;
    $('search-input').onkeydown = function (e) { if (e.key === 'Enter') doSearch(); };
  }

  // ===== 7. TTS Audio Player (iPad Safari speechSynthesis) =====
  function updateTtsUi() {
    var pill = $('tts-floating-pill');
    var dock = $('tts-dock');
    var navTts = $('nav-tts');
    navTts.classList.toggle('active', state.tts.open || state.tts.speaking);

    if (!state.tts.open && !state.tts.speaking) {
      pill.classList.add('hidden');
      dock.classList.add('hidden');
      return;
    }

    if (!state.chromeVisible) {
      dock.classList.add('hidden');
      if (state.tts.speaking) {
        $('btn-tts-pill-expand').textContent = '朗读 第' + (state.tts.section || 1) + '节';
        pill.classList.remove('hidden');
      } else {
        pill.classList.add('hidden');
      }
    } else {
      pill.classList.add('hidden');
      dock.classList.remove('hidden');
      $('btn-tts-play').textContent = state.tts.speaking ? '❚❚' : '▶';
      $('btn-tts-repeat').textContent = state.tts.repeat === 'single' ? '循环' : '顺序';
      $('btn-tts-rate').textContent = state.tts.rate.toFixed(1) + 'x';
      $('tts-sec-label').textContent = state.tts.section ? '第' + state.tts.section + '节' : '就绪';
    }
  }

  function highlightSpeakingRow(sec) {
    var prev = document.querySelectorAll('.verse-row.speaking');
    for (var i = 0; i < prev.length; i++) prev[i].classList.remove('speaking');
    if (!sec) return;
    var rows = document.querySelectorAll('.verse-row[data-sec="' + sec + '"]');
    for (var j = 0; j < rows.length; j++) rows[j].classList.add('speaking');
    if (rows[0] && rows[0].scrollIntoView) {
      rows[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function stopTts() {
    state.tts.runId += 1;
    state.tts.speaking = false;
    state.tts.section = null;
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    highlightSpeakingRow(null);
    updateTtsUi();
  }

  function startTtsFromSection(startSec) {
    if (!window.speechSynthesis) {
      showToast('当前 Safari 版本不支持语音朗读');
      return;
    }
    var bData = state.bookDataMem[state.bookIndex];
    if (!bData) return;
    var chData = bData.c[String(state.chapter)];
    if (!chData || !chData.v || chData.v.length === 0) return;

    var primaryVer = state.settings.enabledVersions[0] || 'rcuv';
    var lang = (primaryVer === 'kjv' || primaryVer === 'darby') ? 'en-US' : 'zh-CN';
    var queue = [];
    var seen = {};
    for (var i = 0; i < chData.v.length; i++) {
      var v = chData.v[i];
      if (primaryVer === 'rcuv') {
        queue.push({ sec: v[0], txt: v[2] });
      } else if (!seen[v[0]]) {
        seen[v[0]] = true;
        var t = chData.t && chData.t[primaryVer] ? chData.t[primaryVer][String(v[0])] : v[2];
        if (t) queue.push({ sec: v[0], txt: t });
      }
    }

    var startIdx = 0;
    for (var k = 0; k < queue.length; k++) {
      if (queue[k].sec >= startSec) { startIdx = k; break; }
    }

    var runId = ++state.tts.runId;
    try { window.speechSynthesis.cancel(); } catch (e) {}

    function speakIdx(idx) {
      if (state.tts.runId !== runId) return;
      if (idx >= queue.length) {
        if (state.tts.repeat === 'single') { speakIdx(0); return; }
        stopTts();
        goNextChapter();
        return;
      }
      var item = queue[idx];
      state.tts.speaking = true;
      state.tts.section = item.sec;
      highlightSpeakingRow(item.sec);
      updateTtsUi();

      var utter = new SpeechSynthesisUtterance(item.txt);
      utter.lang = lang;
      utter.rate = state.tts.rate;
      utter.onend = function () { speakIdx(idx + 1); };
      utter.onerror = function () {
        if (state.tts.runId === runId) {
          state.tts.speaking = false;
          updateTtsUi();
        }
      };
      window.speechSynthesis.speak(utter);
    }

    speakIdx(startIdx);
  }

  // ===== 8. Reading Plans =====
  function getMannaColor(iso) {
    var h = new Date(iso).getHours();
    if (h >= 4 && h < 8) return 'green';
    if (h >= 8 && h < 18) return 'yellow';
    return 'red';
  }

  function openPlanSheet() {
    var div = document.createElement('div');
    function render() {
      var rounds = state.userData.rounds || [];
      var active = null;
      for (var i = 0; i < rounds.length; i++) {
        if (rounds[i]._id === state.activeRoundId) active = rounds[i];
      }
      if (!active && rounds.length > 0) {
        active = rounds[0];
        state.activeRoundId = active._id;
      }

      if (!active) {
        div.innerHTML =
          '<div class="loading-box" style="padding:28px 10px">选择一套一年读经计划开始每日打卡</div>' +
          '<div class="card-list">' +
            Object.keys(PLANS).map(function (pk) {
              return '<button class="card-row" data-newplan="' + pk + '" type="button"><span class="card-row-title">' + escHtml(PLANS[pk].title) + '</span><span style="color:var(--accent);font-weight:700">开启 ›</span></button>';
            }).join('') +
          '</div>';
        return;
      }

      var pKey = active.type + '_' + (active.ot ? 1 : 0);
      var pDef = PLANS[pKey] || PLANS['1_0'];
      var recs = (state.userData.records || []).filter(function (r) { return r.round_id === active._id; });
      var byDay = {};
      for (var r = 0; r < recs.length; r++) byDay[recs[r].day] = recs[r];
      var nextDay = 1;
      for (var d = 1; d <= pDef.total; d++) { if (!byDay[d]) { nextDay = d; break; } }

      var html =
        '<div class="card-list" style="padding:14px;margin-bottom:14px">' +
          '<div class="card-row-title">' + escHtml(pDef.title) + '</div>' +
          '<div class="card-row-sub">已完成 ' + recs.length + ' / ' + pDef.total + ' 天 · 开始于 ' + escHtml(active.start_time.slice(0, 10)) + '</div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + Math.round((recs.length / pDef.total) * 100) + '%"></div></div>' +
          '<button class="primary-btn" data-planday="' + nextDay + '" data-pkey="' + pKey + '" data-rid="' + active._id + '" type="button">今日读经（第 ' + nextDay + ' 天）</button>' +
          '<div style="display:flex;justify-content:space-around;font-size:12px;color:var(--text2);margin-top:10px">' +
            '<span>🟢 早4-8点</span><span>🟡 8-18点</span><span>🔴 其他</span>' +
          '</div>' +
        '</div>' +
        '<div class="day-grid">';
      for (var day = 1; day <= pDef.total; day++) {
        var rec = byDay[day];
        var cls = rec ? ' ' + getMannaColor(rec.time) : '';
        html += '<button class="day-cell' + cls + '" data-planday="' + day + '" data-pkey="' + pKey + '" data-rid="' + active._id + '" type="button">' + day + '</button>';
      }
      html += '</div><button id="btn-switch-plan" class="secondary-btn" type="button">开启新一轮其他计划</button>';
      div.innerHTML = html;
    }

    div.onclick = function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.newplan) {
        var p = PLANS[btn.dataset.newplan];
        var created = {
          _id: state.userData.nextId++,
          type: p.type,
          ot: p.ot,
          current: 0,
          total: p.total,
          start_time: new Date().toISOString(),
          end_time: null,
          use_time: 0
        };
        state.userData.rounds.unshift(created);
        state.activeRoundId = created._id;
        saveUserData();
        render();
        return;
      }
      if (btn.id === 'btn-switch-plan') {
        state.activeRoundId = -1;
        state.userData.rounds.unshift({ _id: -999 }); // temp clear handled below
        state.userData.rounds.shift();
        div.innerHTML = '<div class="card-list">' +
          Object.keys(PLANS).map(function (pk) {
            return '<button class="card-row" data-newplan="' + pk + '" type="button"><span class="card-row-title">' + escHtml(PLANS[pk].title) + '</span><span style="color:var(--accent);font-weight:700">开启 ›</span></button>';
          }).join('') + '</div>';
        return;
      }
      if (btn.dataset.planday) {
        var dayNum = parseInt(btn.dataset.planday, 10);
        var pKey = btn.dataset.pkey;
        var rid = parseInt(btn.dataset.rid, 10);
        loadPlan(pKey).then(function (days) {
          var entry = days[dayNum - 1];
          if (!entry) return;
          openPlanDayModal(rid, pKey, dayNum, entry);
        });
      }
    };

    render();
    openModal({ title: '读经计划', tall: true, content: div });
  }

  function openPlanDayModal(roundId, pKey, day, entry) {
    var b1 = state.booksById[entry.book];
    var b2 = state.booksById[entry.book_to];
    var title = '第 ' + day + ' 天读经';
    var subtitle = (b1 ? b1.name : '') + ' ' + entry.chapter + ':' + entry.section + ' ～ ' + (b2 ? b2.name : '') + ' ' + entry.chapter_to + ':' + entry.section_to;
    var div = document.createElement('div');
    div.innerHTML = '<div class="loading-box">正在加载当日经文…</div>';
    openModal({ title: title, subtitle: subtitle, tall: true, content: div });

    var bookPromises = [];
    for (var b = entry.book; b <= entry.book_to; b++) bookPromises.push(loadBook(b));
    Promise.all(bookPromises).then(function (bDatas) {
      var startK = entry.book * 1000000 + entry.chapter * 1000 + entry.section;
      var endK = entry.book_to * 1000000 + entry.chapter_to * 1000 + entry.section_to;
      var html = [];
      for (var bi = 0; bi < bDatas.length; bi++) {
        var bd = bDatas[bi];
        var bk = state.booksById[bd.id];
        var chKeys = Object.keys(bd.c).map(Number).sort(function (a, b) { return a - b; });
        for (var ci = 0; ci < chKeys.length; ci++) {
          var chNum = chKeys[ci];
          var vs = bd.c[String(chNum)].v;
          var chapAdded = false;
          for (var vi = 0; vi < vs.length; vi++) {
            var v = vs[vi];
            var vk = bd.id * 1000000 + chNum * 1000 + v[0];
            if (vk >= startK && vk <= endK) {
              if (!chapAdded) {
                html.push('<div style="font-size:17px;font-weight:700;color:var(--accent);margin:14px 0 8px">' + escHtml(bk.name + ' 第' + chNum + '章') + '</div>');
                chapAdded = true;
              }
              html.push('<div style="font-size:' + state.settings.fontSize + 'px;line-height:1.7;margin-bottom:8px"><span style="font-size:14px;color:var(--text2);margin-right:6px">' + v[0] + '</span>' + escHtml(v[2]) + '</div>');
            }
          }
        }
      }
      var existing = state.userData.records.filter(function (r) { return r.round_id === roundId && r.day === day; })[0];
      html.push('<button id="btn-plan-checkin" class="primary-btn" style="margin-top:20px" type="button">' + (existing ? '已打卡（点击取消）' : '标记今日经文已读') + '</button>');
      html.push('<button id="btn-plan-jump" class="secondary-btn" type="button">在主阅读器打开本段</button>');
      div.innerHTML = html.join('');

      $('btn-plan-checkin').onclick = function () {
        var idx = -1;
        for (var i = 0; i < state.userData.records.length; i++) {
          if (state.userData.records[i].round_id === roundId && state.userData.records[i].day === day) { idx = i; break; }
        }
        if (idx >= 0) {
          var roundObj = state.userData.rounds.filter(function (r) { return r._id === roundId; })[0];
          state.userData.records.splice(idx, 1);
          if (roundObj) recordSyncTombstone('records', syncRoundKey(roundObj) + '|' + day);
          showToast('已取消打卡');
        } else {
          state.userData.records.push({ _id: state.userData.nextId++, day: day, time: new Date().toISOString(), round_id: roundId });
          showToast('打卡成功！');
        }
        saveUserData();
        openPlanSheet();
      };
      $('btn-plan-jump').onclick = function () {
        closeModal();
        navigateTo(entry.book, entry.chapter, entry.section);
      };
    }).catch(function () {
      div.innerHTML = '<div class="loading-box">加载失败，请先联网或在「离线」中缓存全本圣经</div>';
    });
  }

  // ===== 9. Notes, Maps, Backup & More =====
  function openNoteEditor(bookIndex, chapter, section, flag, previewText, existingNote) {
    var b = state.booksById[bookIndex];
    var div = document.createElement('div');
    div.innerHTML =
      (previewText ? '<div class="topic-box" style="margin:0 0 12px">' + escHtml(previewText) + '</div>' : '') +
      '<input id="note-title-in" class="text-input" placeholder="标题（可选）" value="' + escHtml(existingNote ? existingNote.title : '') + '" style="margin-bottom:10px" />' +
      '<textarea id="note-body-in" class="text-area" placeholder="记录灵修亮光与祷告…">' + escHtml(existingNote ? existingNote.note : '') + '</textarea>' +
      '<button id="btn-save-note" class="primary-btn" type="button">保存笔记</button>';
    openModal({
      title: existingNote ? '编辑笔记' : '新增笔记',
      subtitle: (b ? b.name : '') + ' ' + chapter + ':' + section,
      content: div
    });
    $('btn-save-note').onclick = function () {
      var body = ($('note-body-in').value || '').trim();
      if (!body) { showToast('请填写笔记内容'); return; }
      var title = ($('note-title-in').value || '').trim();
      if (existingNote) {
        recordSyncTombstone('notes', syncVerseKey(existingNote) + '|' + String(existingNote.time || ''));
        recordSyncTombstone('notes', syncNoteContentKey(existingNote));
        existingNote.title = title;
        existingNote.note = body;
        existingNote.time = new Date().toISOString();
      } else {
        state.userData.notes.unshift({
          _id: state.userData.nextId++,
          version: 'rcuv',
          book_index: bookIndex,
          chapter: chapter,
          section: section,
          flag: flag || 0,
          title: title,
          note: body,
          time: new Date().toISOString()
        });
      }
      saveUserData();
      closeModal();
      showToast('笔记已保存');
      renderChapter();
    };
  }

  function openNotesListSheet() {
    var div = document.createElement('div');
    function render() {
      var notes = state.userData.notes;
      if (notes.length === 0) {
        div.innerHTML = '<div class="loading-box">暂无灵修笔记<br><span style="font-size:13px">点击经文左侧节号即可新增笔记</span></div>';
        return;
      }
      div.innerHTML = notes.map(function (n) {
        var b = state.booksById[n.book_index];
        return '<div class="card-list" style="margin-bottom:10px"><div class="card-row">' +
          '<div style="flex:1;cursor:pointer" data-edit-note="' + n._id + '">' +
            '<div class="card-row-title" style="color:var(--accent)">' + escHtml((b ? b.name : '') + ' ' + n.chapter + ':' + n.section + (n.title ? ' · ' + n.title : '')) + '</div>' +
            '<div class="card-row-sub" style="font-size:14px;color:var(--text)">' + escHtml(n.note) + '</div>' +
          '</div>' +
          '<button data-del-note="' + n._id + '" style="padding:8px;color:var(--muted)" type="button">删除</button>' +
        '</div></div>';
      }).join('');
    }
    div.onclick = function (e) {
      var del = e.target.closest('[data-del-note]');
      if (del) {
        var id = parseInt(del.dataset.delNote, 10);
        var delNote = state.userData.notes.filter(function (x) { return x._id === id; })[0];
        state.userData.notes = state.userData.notes.filter(function (x) { return x._id !== id; });
        if (delNote) {
          recordSyncTombstone('notes', syncVerseKey(delNote) + '|' + String(delNote.time || ''));
          recordSyncTombstone('notes', syncNoteContentKey(delNote));
        }
        saveUserData();
        render();
        renderChapter();
        return;
      }
      var ed = e.target.closest('[data-edit-note]');
      if (ed) {
        var eid = parseInt(ed.dataset.editNote, 10);
        var match = state.userData.notes.filter(function (x) { return x._id === eid; })[0];
        if (match) openNoteEditor(match.book_index, match.chapter, match.section, match.flag, '', match);
      }
    };
    render();
    openModal({ title: '灵修笔记', tall: true, content: div });
  }

  function openMapsSheet() {
    var div = document.createElement('div');
    div.innerHTML = MAPS.map(function (m, i) {
      return '<button class="map-card" data-map-idx="' + i + '" type="button">' +
        '<img class="map-thumb" src="' + m.file + '" alt="" />' +
        '<div><div class="card-row-title">图 ' + (i + 1) + ' · ' + escHtml(m.title) + '</div><div class="card-row-sub">' + escHtml(m.sub) + '</div></div></button>';
    }).join('');
    div.onclick = function (e) {
      var btn = e.target.closest('button[data-map-idx]');
      if (!btn) return;
      var m = MAPS[parseInt(btn.dataset.mapIdx, 10)];
      var zoom = 1;
      var viewer = document.createElement('div');
      viewer.innerHTML =
        '<div class="row-flex" style="margin-bottom:10px">' +
          '<button id="btn-map-z1" class="chip-btn active" type="button">适应屏幕</button>' +
          '<button id="btn-map-z2" class="chip-btn" type="button">放大 1.8x</button>' +
          '<button id="btn-map-z3" class="chip-btn" type="button">放大 2.8x</button>' +
        '</div>' +
        '<div class="map-viewer-wrap"><img id="map-big-img" src="' + m.file + '" style="width:100%;display:block" /></div>';
      openModal({ title: m.title, subtitle: m.sub, tall: true, content: viewer });
      function setZ(val, id) {
        zoom = val;
        $('map-big-img').style.width = Math.round(zoom * 100) + '%';
        ['btn-map-z1', 'btn-map-z2', 'btn-map-z3'].forEach(function (bid) {
          $(bid).classList.toggle('active', bid === id);
        });
      }
      $('btn-map-z1').onclick = function () { setZ(1, 'btn-map-z1'); };
      $('btn-map-z2').onclick = function () { setZ(1.8, 'btn-map-z2'); };
      $('btn-map-z3').onclick = function () { setZ(2.8, 'btn-map-z3'); };
    };
    openModal({ title: '圣经图表（9张）', tall: true, content: div });
  }

  function openBackupSheet() {
    var payload = {
      schemaVersion: 2,
      app: 'webible',
      exportedAt: new Date().toISOString(),
      bookmarks: state.userData.bookmarks,
      history: state.userData.history,
      emphases: state.userData.emphases,
      notes: state.userData.notes,
      readingPlanRounds: state.userData.rounds,
      readingPlanRecords: state.userData.records
    };
    var div = document.createElement('div');
    div.innerHTML =
      '<div class="card-list" style="padding:14px">' +
        '<div class="card-row-title">跨设备数据备份（与 Android/iOS App 完全互通）</div>' +
        '<div class="card-row-sub" style="margin-top:4px">收藏 ' + payload.bookmarks.length + ' · 笔记 ' + payload.notes.length + ' · 历史 ' + payload.history.length + ' · 读经记录 ' + payload.readingPlanRecords.length + '</div>' +
        '<button id="btn-export-json" class="primary-btn" type="button">复制备份 JSON 到剪贴板</button>' +
      '</div>' +
      '<div class="card-list" style="padding:14px;margin-top:12px">' +
        '<div class="card-row-title" style="margin-bottom:8px">粘贴备份 JSON 导入</div>' +
        '<textarea id="import-json-in" class="text-area" placeholder=\'{"schemaVersion":2,"app":"webible",...}\'></textarea>' +
        '<button id="btn-import-json" class="primary-btn" type="button">执行导入</button>' +
      '</div>';
    openModal({ title: '数据备份与迁移', content: div });
    $('btn-export-json').onclick = function () { copyText(JSON.stringify(payload, null, 2)); };
    $('btn-import-json').onclick = function () {
      try {
        var parsed = JSON.parse($('import-json-in').value || '');
        if (parsed.app !== 'webible') { showToast('备份格式无法识别'); return; }
        (parsed.bookmarks || []).forEach(function (x) { state.userData.bookmarks.push(x); });
        (parsed.notes || []).forEach(function (x) { state.userData.notes.push(x); });
        (parsed.history || []).forEach(function (x) { state.userData.history.push(x); });
        saveUserData();
        closeModal();
        showToast('备份导入成功');
        renderChapter();
      } catch (e) {
        showToast('JSON 格式有误');
      }
    };
  }

  function openBookIntroSheet() {
    var b = state.booksById[state.bookIndex];
    if (!b) return;
    var txt = (b.topic ? '【主题】\n' + b.topic + '\n\n' : '') + (b.intros || []).join('\n\n');
    openStudyNoteModal(b.name + ' · 书介', b.engf + ' · 共' + b.chapters + '章', txt || '暂无书卷简介');
  }

  function openMoreSheet() {
    var b = state.booksById[state.bookIndex];
    var verNames = state.settings.enabledVersions.map(function (id) {
      for (var vi = 0; vi < VERSIONS.length; vi++) if (VERSIONS[vi].id === id) return VERSIONS[vi].shortName;
      return id;
    }).join(' + ');
    var div = document.createElement('div');
    div.innerHTML =
      '<div class="card-list">' +
        '<button class="card-row" data-mact="plan" type="button"><div><div class="card-row-title">读经计划</div><div class="card-row-sub">每日读经打卡、旧约/新约精读与泛读计划</div></div><span>›</span></button>' +
        '<button class="card-row" data-mact="versions" type="button"><div><div class="card-row-title">圣经译本与对照</div><div class="card-row-sub">当前：' + escHtml(verNames) + '（支持 5 大译本切换与对照）</div></div><span>›</span></button>' +
        '<button class="card-row" data-mact="offline" type="button"><div><div class="card-row-title">Safari 离线缓存管理</div><div class="card-row-sub">已缓存 ' + getCachedBookCount() + ' / 66 卷，支持一键全本离线</div></div><span>›</span></button>' +
        '<button class="card-row" data-mact="sync" type="button"><div><div class="card-row-title" style="color:var(--accent)">云端自动同步（立即同步）</div><div class="card-row-sub">与手机 App 自动互通阅读进度、读经打卡与笔记 · 上次同步：' + escHtml(formatSyncTimeLabel(state.syncMeta.lastSyncAt)) + '</div></div><span>↻</span></button>' +
        '<button class="card-row" data-mact="notes" type="button"><div><div class="card-row-title">灵修笔记</div><div class="card-row-sub">管理全部经文笔记（共 ' + state.userData.notes.length + ' 条）</div></div><span>›</span></button>' +
        '<button class="card-row" data-mact="maps" type="button"><div><div class="card-row-title">圣经图表（9张）</div><div class="card-row-sub">地图、保罗行程、神新约的经纶与七十个七</div></div><span>›</span></button>' +
        '<button class="card-row" data-mact="intro" type="button"><div><div class="card-row-title">查看本卷书介（' + escHtml(b ? b.name : '') + '）</div><div class="card-row-sub">著者、著时、主题与书卷背景</div></div><span>›</span></button>' +
        '<button class="card-row" data-mact="backup" type="button"><div><div class="card-row-title">数据备份与迁移</div><div class="card-row-sub">与 Android / iOS 客户端 JSON 互通</div></div><span>›</span></button>' +
        '<button class="card-row" data-mact="download-apk" type="button"><div><div class="card-row-title" style="color:var(--accent)">高速下载 Android 最新版 APK</div><div class="card-row-sub">Cloudflare 亚太加速通道，手机端独立离线版</div></div><span>↗</span></button>' +
      '</div>';
    div.onclick = function (e) {
      var btn = e.target.closest('button[data-mact]');
      if (!btn) return;
      var act = btn.dataset.mact;
      if (act === 'plan') openPlanSheet();
      else if (act === 'versions') openVersionsSheet();
      else if (act === 'offline') openOfflineSheet();
      else if (act === 'sync') {
        showToast('正在同步阅读进度…');
        runCloudSync('manual', 0, function (res) {
          if (!res || !res.ok) {
            showToast('同步失败：' + ((res && res.error) || '请检查网络'));
          } else if (res.positionChanged) {
            var nb = state.booksById[state.bookIndex];
            showToast('同步成功，已跳至 ' + (nb ? nb.name : '') + ' 第' + state.chapter + '章');
            closeModal();
          } else if (res.dataChanged) {
            showToast('同步成功，已合并最新记录');
            openMoreSheet();
          } else {
            showToast('云端同步完成，已是最新进度');
            openMoreSheet();
          }
        });
      }
      else if (act === 'notes') openNotesListSheet();
      else if (act === 'maps') openMapsSheet();
      else if (act === 'intro') openBookIntroSheet();
      else if (act === 'backup') openBackupSheet();
      else if (act === 'download-apk') {
        fetch('./version.json?t=' + Date.now()).then(function (r) { return r.json(); }).then(function (v) {
          window.open((v && v.downloadUrl) || 'https://github.com/wen2048/webible/releases/latest', '_blank');
        }).catch(function () {
          window.open('https://github.com/wen2048/webible/releases/latest', '_blank');
        });
      }
    };
    openModal({ title: '更多与研读工具', subtitle: '微圣经 · 旧款 iPad Safari 离线网页版', content: div });
  }

  // ===== Event Wiring & Boot =====
  function bindEvents() {
    $('nav-drawer').onclick = openBookDrawer;
    $('btn-title').onclick = openBookDrawer;
    $('btn-prev-top').onclick = goPrevChapter;
    $('btn-next-top').onclick = goNextChapter;
    $('btn-prev-chapter').onclick = goPrevChapter;
    $('btn-next-chapter').onclick = goNextChapter;
    $('btn-search').onclick = openSearchSheet;
    $('immersive-caption').onclick = function () { setChromeVisible(true); };
    $('btn-reset-compare').onclick = function () {
      state.settings.enabledVersions = [state.settings.enabledVersions[0] || 'rcuv'];
      saveSettings();
      renderChapter();
    };

    $('nav-tts').onclick = function () {
      if (!state.tts.open && !state.tts.speaking) {
        state.tts.open = true;
        startTtsFromSection(state.tts.section || 1);
      } else {
        state.tts.open = !state.tts.open;
        updateTtsUi();
      }
    };
    $('nav-appearance').onclick = openAppearanceSheet;
    $('nav-more').onclick = openMoreSheet;

    $('btn-tts-play').onclick = function () {
      if (state.tts.speaking) stopTts();
      else startTtsFromSection(state.tts.section || 1);
    };
    $('btn-tts-pill-toggle').onclick = function () { stopTts(); };
    $('btn-tts-pill-expand').onclick = function () { state.tts.open = true; setChromeVisible(true); };
    $('btn-tts-prev').onclick = function () { stopTts(); goPrevChapter(); };
    $('btn-tts-next').onclick = function () { stopTts(); goNextChapter(); };
    $('btn-tts-rate').onclick = function () {
      var rates = [0.8, 1.0, 1.2, 1.5];
      state.tts.rate = rates[(rates.indexOf(state.tts.rate) + 1) % rates.length];
      updateTtsUi();
      if (state.tts.speaking) startTtsFromSection(state.tts.section || 1);
    };
    $('btn-tts-repeat').onclick = function () {
      state.tts.repeat = state.tts.repeat === 'sequence' ? 'single' : 'sequence';
      showToast(state.tts.repeat === 'single' ? '切换到本章循环播放' : '切换到顺序播放');
      updateTtsUi();
    };
    $('btn-tts-close').onclick = function () {
      state.tts.open = false;
      stopTts();
    };

    $('modal-close').onclick = closeModal;
    $('modal-backdrop').onclick = closeModal;

    // Sidebar clicks
    $('ipad-sidebar').onclick = function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.sideTestament !== undefined) {
        state.sidebarTestament = parseInt(t.dataset.sideTestament, 10);
        var btns = $('ipad-sidebar').querySelectorAll('[data-side-testament]');
        for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i] === t);
        var first = state.meta.books.filter(function (b) { return b.testament === state.sidebarTestament; })[0];
        if (first) state.sidebarSelectedBook = first.id;
        renderSidebarIfOpen();
        return;
      }
      if (t.dataset.sbBook) {
        state.sidebarSelectedBook = parseInt(t.dataset.sbBook, 10);
        renderSidebarIfOpen();
        return;
      }
      if (t.dataset.sbChap) {
        navigateTo(parseInt(t.dataset.sbBid, 10), parseInt(t.dataset.sbChap, 10));
      }
    };

    // Reader delegation: footnote tap, bead tap, gutter tap -> verse menu, body tap -> WeRead full-screen toggle
    $('reader-content').onclick = function (e) {
      var fnEl = e.target.closest('.sup-fn');
      if (fnEl) {
        var bData = state.bookDataMem[state.bookIndex];
        var chData = bData && bData.c[String(state.chapter)];
        var sec = parseInt(fnEl.dataset.fnSec, 10);
        var flag = parseInt(fnEl.dataset.fnFlag, 10);
        var seq = parseInt(fnEl.dataset.fnSeq, 10);
        var noteTxt = '';
        if (chData && chData.f) {
          for (var i = 0; i < chData.f.length; i++) {
            if (chData.f[i][0] === sec && chData.f[i][3] === seq && chData.f[i][4]) {
              noteTxt = formatNoteText(chData.f[i][4]);
              break;
            }
          }
        }
        var bk = state.booksById[state.bookIndex];
        openStudyNoteModal('注解 [' + seq + ']', (bk ? bk.name : '') + ' ' + state.chapter + ':' + sec, noteTxt || '（无详细内容）');
        return;
      }

      var beadEl = e.target.closest('.sup-bead');
      if (beadEl) {
        var bData2 = state.bookDataMem[state.bookIndex];
        var chData2 = bData2 && bData2.c[String(state.chapter)];
        var bSec = parseInt(beadEl.dataset.beadSec, 10);
        var bFlag = parseInt(beadEl.dataset.beadFlag, 10);
        var bIdx = parseInt(beadEl.dataset.beadIdx, 10);
        var list = (chData2 && chData2.b ? chData2.b : []).filter(function (x) { return x[0] === bSec && x[1] === bFlag; });
        var bItem = list[bIdx];
        if (bItem) {
          var bk2 = state.booksById[state.bookIndex];
          openStudyNoteModal('经节串珠 (' + bItem[3] + ')', (bk2 ? bk2.name : '') + ' ' + state.chapter + ':' + bSec, bItem[4]);
        }
        return;
      }

      var gutter = e.target.closest('[data-action="verse-menu"]');
      if (gutter) {
        var row = gutter.closest('.verse-row');
        if (row) openVerseActions(parseInt(row.dataset.sec, 10), parseInt(row.dataset.flag, 10));
        return;
      }

      // Single-tap scripture body toggles WeRead-style full-screen chrome!
      if (e.target.closest('.verse-body')) {
        setChromeVisible(!state.chromeVisible);
      }
    };

    // Auto-hide chrome when scrolling down (skip programmatic jumps)
    $('reader-scroll').addEventListener('scroll', function () {
      var y = $('reader-scroll').scrollTop;
      if (state.ignoreScrollHideUntil && Date.now() < state.ignoreScrollHideUntil) {
        state.lastScrollY = y;
        return;
      }
      if (state.chromeVisible && y > 45 && y - state.lastScrollY > 18) {
        setChromeVisible(false);
      }
      state.lastScrollY = y;
    }, { passive: true });

    // Disable double-tap zoom across old iOS/iPadOS Safari while preserving single-tap & rapid button clicks
    document.addEventListener('dblclick', function (e) {
      e.preventDefault();
    }, false);
    var lastTouchEndMs = 0;
    document.addEventListener('touchend', function (e) {
      var now = Date.now();
      var target = e.target;
      var isControl = target && target.closest && target.closest('button, a, input, textarea, select');
      if (now - lastTouchEndMs <= 320 && !isControl && (!e.touches || e.touches.length === 0)) {
        e.preventDefault();
      }
      lastTouchEndMs = now;
    }, { passive: false });

    // Auto-sync on tab return / foreground / network reconnect
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        runCloudSync('resume', 5000);
      }
    });
    window.addEventListener('focus', function () {
      runCloudSync('resume', 8000);
    });
    window.addEventListener('online', function () {
      runCloudSync('resume', 2000);
    });
  }

  function registerSw() {
    if ('serviceWorker' in navigator) {
      try {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      } catch (e) {}
    }
  }

  function boot() {
    loadLocalStorage();
    applyTheme();
    bindEvents();
    registerSw();

    openIdb().then(loadMeta).then(function (meta) {
      state.meta = meta;
      for (var i = 0; i < meta.books.length; i++) {
        state.booksById[meta.books[i].id] = meta.books[i];
      }
      renderChapter();
      setTimeout(function () {
        runCloudSync('startup', 0);
      }, 500);
    }).catch(function (err) {
      $('reader-content').innerHTML = '<div class="loading-box">初始化失败：' + escHtml(err.message || String(err)) + '</div>';
    });
  }

  boot();
})();
