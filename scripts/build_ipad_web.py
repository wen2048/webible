#!/usr/bin/env python3
"""
Build the static Old-iPad-compatible Safari Offline PWA into web-ipad/dist/
from assets/db/bible_core.db, assets/plans/, assets/maps/, and assets/images/.
"""

import json
import os
import shutil
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE_DB = os.path.join(ROOT, "assets", "db", "bible_core.db")
PLANS_DIR = os.path.join(ROOT, "assets", "plans")
MAPS_DIR = os.path.join(ROOT, "assets", "maps")
ICON_SRC = os.path.join(ROOT, "assets", "images", "icon.png")
SRC_DIR = os.path.join(ROOT, "web-ipad", "src")
DIST_DIR = os.path.join(ROOT, "web-ipad", "dist")


def ensure_clean_dist():
    if os.path.exists(DIST_DIR):
        shutil.rmtree(DIST_DIR)
    for sub in ["data/books", "data/plans", "maps", "icons"]:
        os.makedirs(os.path.join(DIST_DIR, sub), exist_ok=True)


def copy_static_shell():
    for fname in ["index.html", "app.css", "app.js", "sw.js", "manifest.json"]:
        src = os.path.join(SRC_DIR, fname)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(DIST_DIR, fname))

    # Copy icon for iPad Home Screen & favicon
    shutil.copy2(ICON_SRC, os.path.join(DIST_DIR, "icons", "apple-touch-icon.png"))
    shutil.copy2(ICON_SRC, os.path.join(DIST_DIR, "icons", "icon-512.png"))

    # Copy reading plans
    for fname in os.listdir(PLANS_DIR):
        if fname.endswith(".json"):
            shutil.copy2(os.path.join(PLANS_DIR, fname), os.path.join(DIST_DIR, "data", "plans", fname))

    # Copy 9 Bible maps
    for fname in os.listdir(MAPS_DIR):
        if fname.endswith(".png"):
            shutil.copy2(os.path.join(MAPS_DIR, fname), os.path.join(DIST_DIR, "maps", fname))

    # Emit default version.json (updated dynamically in GitHub Actions release pipeline)
    app_json = json.load(open(os.path.join(ROOT, "app.json"), "r", encoding="utf-8"))
    expo = app_json["expo"]
    version = expo.get("version", "2.0.3")
    version_code = expo.get("android", {}).get("versionCode", 4)
    ver_payload = {
        "version": version,
        "versionCode": version_code,
        "downloadUrl": "https://github.com/wen2048/webible/releases/latest/download/webible-latest.apk",
        "releasePageUrl": "https://github.com/wen2048/webible/releases/latest",
        "notes": "微圣经跨平台最新版（含自动检查更新与旧款 iPad 离线网页版支持）",
        "publishedAt": "",
    }
    with open(os.path.join(DIST_DIR, "version.json"), "w", encoding="utf-8") as f:
        json.dump(ver_payload, f, ensure_ascii=False, indent=2)


def export_bible_json():
    if not os.path.exists(CORE_DB):
        print(f"ERROR: {CORE_DB} not found. Run gunzip -kf assets/db/bible_core.db.gz first.", file=sys.stderr)
        sys.exit(1)

    con = sqlite3.connect(CORE_DB)
    books = con.execute(
        "SELECT id, engs, engf, name_zh, abbr_zh, testament, chapter_count, topic FROM books ORDER BY id ASC"
    ).fetchall()

    intros_by_book = {}
    for bid, intro in con.execute("SELECT book_index, intro FROM book_intro ORDER BY book_index, type"):
        intros_by_book.setdefault(bid, []).append(intro)

    meta_books = []
    for r in books:
        bid = r[0]
        meta_books.append({
            "id": bid,
            "engs": r[1],
            "engf": r[2],
            "name": r[3],
            "abbr": r[4],
            "testament": r[5],
            "chapters": r[6],
            "topic": r[7],
            "intros": intros_by_book.get(bid, []),
        })

    meta_path = os.path.join(DIST_DIR, "data", "meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump({"books": meta_books}, f, ensure_ascii=False, separators=(",", ":"))

    total_bytes = 0
    max_book = (0, 0)

    for b in meta_books:
        bid = b["id"]
        chapters_obj = {}

        def ensure_chap(ch):
            key = str(ch)
            if key not in chapters_obj:
                chapters_obj[key] = {"v": [], "f": [], "b": [], "o": [], "t": {}}
            return chapters_obj[key]

        for ch, sec, flag, content in con.execute(
            "SELECT chapter, section, flag, content FROM recovery_verse WHERE book_index=? ORDER BY chapter, section, flag",
            (bid,),
        ):
            ensure_chap(ch)["v"].append([sec, flag, content])

        for ch, sec, flag, loc, seq, note in con.execute(
            "SELECT chapter, section, flag, location, seq, note FROM footnote WHERE book_index=? ORDER BY chapter, section, flag, location, seq",
            (bid,),
        ):
            ensure_chap(ch)["f"].append([sec, flag, loc, seq, note])

        for ch, sec, flag, loc, seq, bead in con.execute(
            "SELECT chapter, section, flag, location, seq, bead FROM bead WHERE book_index=? ORDER BY chapter, section, flag, location",
            (bid,),
        ):
            ensure_chap(ch)["b"].append([sec, flag, loc, seq, bead])

        for ch, sec, flag, level, outline in con.execute(
            "SELECT chapter, section, flag, level, outline FROM outline WHERE book_index=? ORDER BY id ASC",
            (bid,),
        ):
            ensure_chap(ch)["o"].append([sec, flag, level, outline])

        for ver, ch, sec, txt in con.execute(
            "SELECT version, chapter, section, txt FROM translations WHERE book_index=? ORDER BY version, chapter, section",
            (bid,),
        ):
            cobj = ensure_chap(ch)
            if ver not in cobj["t"]:
                cobj["t"][ver] = {}
            cobj["t"][ver][str(sec)] = txt

        out_file = os.path.join(DIST_DIR, "data", "books", f"{bid:02d}.json")
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump({"id": bid, "c": chapters_obj}, f, ensure_ascii=False, separators=(",", ":"))
        sz = os.path.getsize(out_file)
        total_bytes += sz
        if sz > max_book[1]:
            max_book = (bid, sz)

    con.close()
    print(
        f"Exported 66 books to web-ipad/dist/data/books/ -> total {total_bytes/1024/1024:.2f} MB "
        f"(largest book #{max_book[0]}: {max_book[1]/1024:.1f} KB), meta.json: {os.path.getsize(meta_path)/1024:.1f} KB"
    )


if __name__ == "__main__":
    ensure_clean_dist()
    copy_static_shell()
    export_bible_json()
    print("iPad Safari Offline PWA built successfully in web-ipad/dist/")
