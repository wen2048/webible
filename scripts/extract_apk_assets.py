#!/usr/bin/env python3
"""
Extract and optimize all offline Bible databases, reading plans, maps, fonts,
pinyin dictionary, and app icons from webible.apk into webible-app/assets/.
"""

import json
import os
import sqlite3
import tempfile
import zipfile

APK_PATH = "/Users/chenwen/Downloads/webible/webible.apk"
PROJECT_DIR = "/Users/chenwen/Downloads/webible/webible-app"
ASSETS_DIR = os.path.join(PROJECT_DIR, "assets")


def ensure_dirs():
    for sub in ["db", "plans", "maps", "fonts", "data", "images"]:
        os.makedirs(os.path.join(ASSETS_DIR, sub), exist_ok=True)


def extract_static_files(z: zipfile.ZipFile):
    # 1. Reading plans
    plans = {
        "a365nt.json": "res/2k.json",
        "a365ot.json": "res/zy.json",
        "b365nt.json": "res/kO.json",
        "b365ot.json": "res/LU.json",
    }
    for out_name, src in plans.items():
        data = json.loads(z.read(src).decode("utf-8"))
        out_path = os.path.join(ASSETS_DIR, "plans", out_name)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print(f"Plan {out_name}: {len(data)} days -> {os.path.getsize(out_path)/1024:.1f} KB")

    # 2. Bible maps (verified visually against map titles)
    maps = {
        "map_1.png": "res/EO.png",  # 旧约时代远古近东地区
        "map_2.png": "res/O9.png",  # 旧约时代的以色列
        "map_3.png": "res/Mr.png",  # 新约时代的圣地
        "map_4.png": "res/kE.png",  # 保罗的行程
        "map_5.png": "res/18.png",  # 神新约的经纶
        "map_6.png": "res/KR.png",  # 七十个七与基督来临并圣徒被提图
        "map_7.png": "res/XJ.png",  # 耶稣基督的谱系
        "map_8.png": "res/br.png",  # 诸天之国与神的国分别图
        "map_9.png": "res/NW.png",  # 兽的数字
    }
    for out_name, src in maps.items():
        out_path = os.path.join(ASSETS_DIR, "maps", out_name)
        with open(out_path, "wb") as f:
            f.write(z.read(src))
    print(f"Extracted {len(maps)} maps")

    # 3. Hebrew & Greek fonts
    for out_name, src in [("cobsh.ttf", "assets/fonts/cobsh.ttf"), ("cobsg.ttf", "assets/fonts/cobsg.ttf")]:
        out_path = os.path.join(ASSETS_DIR, "fonts", out_name)
        with open(out_path, "wb") as f:
            f.write(z.read(src))
    print("Extracted cobsh.ttf & cobsg.ttf")

    # 4. App icons
    icon_bytes = z.read("res/-c.png")
    for icon_name in ["icon.png", "adaptive-icon.png", "splash-icon.png", "favicon.png"]:
        with open(os.path.join(ASSETS_DIR, "images", icon_name), "wb") as f:
            f.write(icon_bytes)
    print("Extracted app icons")


def build_databases_and_pinyin(z: zipfile.ZipFile):
    with tempfile.TemporaryDirectory() as td:
        src_map = {
            "cg": "res/CG.db",
            "cuv": "res/n5.db",
            "kjv": "res/xy.db",
            "darby": "res/Zf.db",
            "hwuv": "res/2o.db",
            "orig": "res/s_.db",
        }
        paths = {}
        for k, v in src_map.items():
            p = os.path.join(td, f"{k}.db")
            with open(p, "wb") as f:
                f.write(z.read(v))
            paths[k] = p

        # Build bible_core.db
        core_path = os.path.join(ASSETS_DIR, "db", "bible_core.db")
        if os.path.exists(core_path):
            os.remove(core_path)
        core = sqlite3.connect(core_path)
        core.execute("PRAGMA page_size = 4096")
        core.execute("PRAGMA journal_mode = OFF")
        core.execute("PRAGMA synchronous = OFF")

        core.executescript("""
            CREATE TABLE books (
                id INTEGER PRIMARY KEY,
                engs TEXT NOT NULL,
                engf TEXT NOT NULL,
                name_zh TEXT NOT NULL,
                abbr_zh TEXT NOT NULL,
                testament INTEGER NOT NULL,
                chapter_count INTEGER NOT NULL,
                topic TEXT NOT NULL
            );

            CREATE TABLE book_intro (
                id INTEGER PRIMARY KEY,
                book_index INTEGER NOT NULL,
                type INTEGER NOT NULL,
                intro TEXT NOT NULL
            );
            CREATE INDEX idx_book_intro_book ON book_intro(book_index, type);

            CREATE TABLE recovery_verse (
                id INTEGER PRIMARY KEY,
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                flag INTEGER NOT NULL,
                content TEXT NOT NULL
            );
            CREATE INDEX idx_rv_bc ON recovery_verse(book_index, chapter, section, flag);

            CREATE TABLE footnote (
                id INTEGER PRIMARY KEY,
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                flag INTEGER NOT NULL,
                location INTEGER NOT NULL,
                seq INTEGER NOT NULL,
                note TEXT
            );
            CREATE INDEX idx_fn_bcs ON footnote(book_index, chapter, section, flag, location);

            CREATE TABLE bead (
                id INTEGER PRIMARY KEY,
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                flag INTEGER NOT NULL,
                location INTEGER NOT NULL,
                seq TEXT NOT NULL,
                bead TEXT NOT NULL
            );
            CREATE INDEX idx_bead_bcs ON bead(book_index, chapter, section, flag, location);

            CREATE TABLE outline (
                id INTEGER PRIMARY KEY,
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                flag INTEGER NOT NULL,
                level INTEGER NOT NULL,
                outline TEXT NOT NULL
            );
            CREATE INDEX idx_outline_bc ON outline(book_index, chapter, section, flag);

            CREATE TABLE outline_overview (
                id INTEGER PRIMARY KEY,
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                flag INTEGER NOT NULL,
                level INTEGER NOT NULL,
                outline TEXT NOT NULL
            );
            CREATE INDEX idx_outline_ov_book ON outline_overview(book_index, id);

            CREATE TABLE translations (
                version TEXT NOT NULL,
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                txt TEXT NOT NULL,
                PRIMARY KEY (version, book_index, chapter, section)
            ) WITHOUT ROWID;
        """)

        cg = sqlite3.connect(paths["cg"])
        cuv = sqlite3.connect(paths["cuv"])

        # Map book metadata from CG.db + CUV main
        cuv_main = {
            r[0]: (r[1].strip(), r[2].strip())
            for r in cuv.execute("SELECT id, engs, engf FROM main")
        }
        topics = {
            r[0]: (r[1] or "").strip()
            for r in cg.execute("SELECT book_index, topic FROM topic")
        }
        chap_counts = {
            r[0]: r[1]
            for r in cg.execute("SELECT book_index, MAX(chapter) FROM content GROUP BY book_index")
        }
        zh_names = {
            int(r[0]): (r[1].strip(), r[2].strip())
            for r in cg.execute("SELECT book_index, name, acronym_name FROM book_name WHERE _id BETWEEN 67 AND 132")
        }

        engs_to_id = {}
        book_rows = []
        for bid in range(1, 67):
            engs, engf = cuv_main[bid]
            name_zh, abbr_zh = zh_names[bid]
            engs_to_id[engs] = bid
            book_rows.append((bid, engs, engf, name_zh, abbr_zh, 0 if bid <= 39 else 1, chap_counts[bid], topics.get(bid, "")))
        core.executemany("INSERT INTO books VALUES (?,?,?,?,?,?,?,?)", book_rows)

        # Copy CG tables & gather unique chars for compact pinyin dictionary
        bible_chars = set()
        rv_rows = []
        for r in cg.execute("SELECT _id, book_index, chapter, section, flag, content FROM content ORDER BY book_index, chapter, section, flag"):
            txt = r[5] or ""
            bible_chars.update(txt)
            rv_rows.append((r[0], r[1], r[2], r[3], r[4], txt))
        core.executemany("INSERT INTO recovery_verse VALUES (?,?,?,?,?,?)", rv_rows)

        core.executemany(
            "INSERT INTO book_intro VALUES (?,?,?,?)",
            cg.execute("SELECT _id, book_index, type, intro FROM book_intro ORDER BY book_index, type"),
        )
        core.executemany(
            "INSERT INTO footnote VALUES (?,?,?,?,?,?,?,?)",
            cg.execute("SELECT _id, book_index, chapter, section, flag, location, seq, note FROM footnote ORDER BY book_index, chapter, section, flag, location"),
        )
        core.executemany(
            "INSERT INTO bead VALUES (?,?,?,?,?,?,?,?)",
            ((r[0], r[1], r[2], r[3], r[4], r[5], r[6] or "", r[7] or "") for r in cg.execute("SELECT _id, book_index, chapter, section, flag, location, seq, bead FROM bead ORDER BY book_index, chapter, section, flag, location")),
        )
        core.executemany(
            "INSERT INTO outline VALUES (?,?,?,?,?,?,?)",
            cg.execute("SELECT _id, book_index, chapter, section, flag, level, outline FROM outline ORDER BY _id"),
        )
        core.executemany(
            "INSERT INTO outline_overview VALUES (?,?,?,?,?,?,?)",
            cg.execute("SELECT _id, book_index, chapter, section, flag, level, outline FROM outline_overview ORDER BY _id"),
        )
        cg.close()
        cuv.close()

        # Copy 4 additional translations into translations table
        trans_sources = [
            ("cuv", paths["cuv"], "nstrunv"),
            ("kjv", paths["kjv"], "nstrkjv"),
            ("darby", paths["darby"], "darby"),
            ("hwuv", paths["hwuv"], "wlunv"),
        ]
        for ver, dbp, tbl in trans_sources:
            tcon = sqlite3.connect(dbp)
            rows = []
            seen = set()
            for engs, chap, sec, txt in tcon.execute(f"SELECT engs, chap, sec, txt FROM {tbl}"):
                bid = engs_to_id[engs.strip()]
                key = (ver, bid, int(chap), int(sec))
                if key in seen:
                    continue
                seen.add(key)
                rows.append((ver, bid, int(chap), int(sec), (txt or "").strip()))
            core.executemany("INSERT INTO translations VALUES (?,?,?,?,?)", rows)
            tcon.close()
            print(f"Loaded translation {ver}: {len(rows)} verses")

        core.commit()
        core.execute("VACUUM")
        core.execute("ANALYZE")
        core.close()
        print(f"Built bible_core.db: {os.path.getsize(core_path)/1024/1024:.2f} MB")

        # Build bible_original.db
        orig_out = os.path.join(ASSETS_DIR, "db", "bible_original.db")
        if os.path.exists(orig_out):
            os.remove(orig_out)
        odb = sqlite3.connect(orig_out)
        odb.execute("PRAGMA page_size = 4096")
        odb.execute("PRAGMA journal_mode = OFF")
        odb.execute("PRAGMA synchronous = OFF")
        odb.executescript("""
            CREATE TABLE unv_strong (
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                txt TEXT NOT NULL,
                PRIMARY KEY (book_index, chapter, section)
            ) WITHOUT ROWID;

            CREATE TABLE parsing (
                testament INTEGER NOT NULL,
                book_index INTEGER NOT NULL,
                chapter INTEGER NOT NULL,
                section INTEGER NOT NULL,
                wid INTEGER NOT NULL,
                word TEXT NOT NULL,
                sn TEXT,
                pro TEXT,
                wform TEXT,
                orig TEXT,
                exp TEXT,
                remark TEXT,
                PRIMARY KEY (book_index, chapter, section, wid)
            ) WITHOUT ROWID;
            CREATE INDEX idx_parsing_sn ON parsing(testament, sn) WHERE sn IS NOT NULL AND sn != '';

            CREATE TABLE lexicon (
                testament INTEGER NOT NULL,
                sn TEXT NOT NULL,
                txt TEXT,
                orig TEXT,
                PRIMARY KEY (testament, sn)
            ) WITHOUT ROWID;
        """)

        scon = sqlite3.connect(paths["orig"])

        # unv_strong
        u_rows = []
        u_seen = set()
        for engs, chap, sec, txt in scon.execute("SELECT engs, chap, sec, txt FROM unv"):
            bid = engs_to_id[engs.strip()]
            key = (bid, int(chap), int(sec))
            if key in u_seen:
                continue
            u_seen.add(key)
            u_rows.append((bid, int(chap), int(sec), (txt or "").strip()))
        odb.executemany("INSERT INTO unv_strong VALUES (?,?,?,?)", u_rows)
        print(f"Loaded unv_strong: {len(u_rows)} rows")

        # lparsing (OT=0) & fhlwhparsing (NT=1)
        for testament, tbl in [(0, "lparsing"), (1, "fhlwhparsing")]:
            p_rows = []
            p_seen = set()
            for engs, chap, sec, wid, word, sn, pro, wform, orig, exp, remark in scon.execute(
                f"SELECT engs, chap, sec, wid, word, sn, pro, wform, orig, exp, remark FROM {tbl}"
            ):
                bid = engs_to_id[engs.strip()]
                key = (bid, int(chap), int(sec), int(wid))
                if key in p_seen:
                    continue
                p_seen.add(key)
                sn_clean = (sn or "").strip().lstrip("0") or None if sn else None
                p_rows.append((
                    testament,
                    bid,
                    int(chap),
                    int(sec),
                    int(wid),
                    word or "",
                    sn_clean,
                    (pro or "").strip() or None,
                    (wform or "").strip() or None,
                    (orig or "").strip() or None,
                    (exp or "").strip() or None,
                    (remark or "").strip() or None,
                ))
            odb.executemany("INSERT INTO parsing VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", p_rows)
            print(f"Loaded {tbl}: {len(p_rows)} rows")

        # hfhl (OT=0) & gfhl (NT=1)
        for testament, tbl, col in [(0, "hfhl", "hsnum"), (1, "gfhl", "gsnum")]:
            l_rows = []
            l_seen = set()
            for sn, txt, orig in scon.execute(f"SELECT {col}, txt, orig FROM {tbl}"):
                sn_clean = (sn or "").strip().lstrip("0") or "0"
                key = (testament, sn_clean)
                if key in l_seen:
                    continue
                l_seen.add(key)
                if txt is None and orig is None:
                    continue
                l_rows.append((testament, sn_clean, txt, orig))
            odb.executemany("INSERT INTO lexicon VALUES (?,?,?,?)", l_rows)
            print(f"Loaded {tbl}: {len(l_rows)} rows")

        scon.close()
        odb.commit()
        odb.execute("VACUUM")
        odb.execute("ANALYZE")
        odb.close()
        print(f"Built bible_original.db: {os.path.getsize(orig_out)/1024/1024:.2f} MB")

        # Build compact pinyin dictionary (chars occurring in Recovery Version + overrides + phrase overrides)
        chars_map = {}
        for line in z.read("pinyin_dict_char.txt").decode("utf-8").splitlines():
            if ":" in line:
                ch, py = line.split(":", 1)
                if ch in bible_chars:
                    chars_map[ch] = py.split(",")[0].strip()
        for line in z.read("pinyin_dict_char_define.txt").decode("utf-8").splitlines():
            if ":" in line:
                ch, py = line.split(":", 1)
                chars_map[ch] = py.split(",")[0].strip()
        phrases_map = {}
        for line in z.read("pinyin_dict_phrase_define.txt").decode("utf-8").splitlines():
            if ":" in line:
                ph, py = line.split(":", 1)
                phrases_map[ph.strip()] = py.strip()
        pinyin_out = os.path.join(ASSETS_DIR, "data", "pinyin.json")
        with open(pinyin_out, "w", encoding="utf-8") as f:
            json.dump({"chars": chars_map, "phrases": phrases_map}, f, ensure_ascii=False, separators=(",", ":"))
        print(f"Built pinyin.json: {len(chars_map)} chars, {len(phrases_map)} phrases -> {os.path.getsize(pinyin_out)/1024:.1f} KB")


if __name__ == "__main__":
    ensure_dirs()
    with zipfile.ZipFile(APK_PATH) as zf:
        extract_static_files(zf)
        build_databases_and_pinyin(zf)
    print("ALL ASSETS EXTRACTED SUCCESSFULLY.")
