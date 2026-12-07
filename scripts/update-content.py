#!/usr/bin/env python3
"""
Incremental, non-destructive content updater for Land of Myths.

Safely add or update a single chapter, add an Art Atelier illustration plate,
or snapshot live Supabase chapters/plates into static JSON without touching
other books, maps, lore, or force-pushing.

Examples:
  python scripts/update-content.py chapter --book alettertogod --num 1 --title "The Unopened Letter" --file ch1.md
  python scripts/update-content.py chapter --book chronicles --num 58 --title "New Dawn" --file ch58.txt --illustration art.jpg
  python scripts/update-content.py plate --book killerpetals --file rose.jpg --caption "The Crimson Rose"
  python scripts/update-content.py sync-supabase
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import os
import re
import shutil
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
LIBRARY_PATH = os.path.join(DATA_DIR, "library.json")
SEARCH_PATH = os.path.join(DATA_DIR, "search.json")


def read_json(path: str):
    with open(path, "r", encoding="utf-8-sig") as f:
        return json.load(f)


def write_json(path: str, data) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)


def strip_tags(raw_html: str) -> str:
    txt = re.sub(r"<[^>]+>", " ", raw_html or "")
    return re.sub(r"\s+", " ", html.unescape(txt)).strip()


def inline_md(text: str) -> str:
    s = html.escape(text, quote=False)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", s)
    return s


def text_to_html(raw: str) -> str:
    blocks = [b.strip() for b in re.split(r"\n\s*\n", raw or "") if b.strip()]
    out = []
    for b in blocks:
        if b in ("***", "---"):
            out.append("<hr>")
            continue
        m = re.match(r"^!\[([^\]]*)\]\(([^)\s]+)\)$", b)
        if m and re.match(r"^(https?://|assets/)", m.group(2), re.I):
            cap = m.group(1).strip()
            src = html.escape(m.group(2).strip(), quote=True)
            cap_html = f"<figcaption>{html.escape(cap)}</figcaption>" if cap else ""
            alt = html.escape(cap or "Chapter illustration", quote=True)
            out.append(f'<figure class="prose-illus"><img src="{src}" alt="{alt}" loading="lazy">{cap_html}</figure>')
            continue
        if b.startswith("## "):
            out.append(f"<h2>{inline_md(b[3:])}</h2>")
        elif b.startswith("> "):
            out.append(f"<blockquote><p>{inline_md(b[2:])}</p></blockquote>")
        else:
            out.append(f"<p>{inline_md(b).replace(chr(10), '<br>')}</p>")
    return "".join(out)


def load_chapter_source(path: str) -> str:
    ext = os.path.splitext(path)[1].lower()
    if ext == ".docx":
        try:
            from docx import Document
        except ImportError as exc:
            raise SystemExit("python-docx is required to read .docx files (pip install python-docx)") from exc
        doc = Document(path)
        return "\n\n".join(p.text.strip() for p in doc.paragraphs if p.text.strip())
    with open(path, "r", encoding="utf-8-sig") as f:
        return f.read()


def copy_asset(src_path: str, book_key: str) -> str:
    if re.match(r"^https?://", src_path, re.I):
        return src_path
    if not os.path.isfile(src_path):
        raise SystemExit(f"Asset file not found: {src_path}")
    dest_dir = os.path.join(ROOT, "assets", book_key)
    os.makedirs(dest_dir, exist_ok=True)
    name = os.path.basename(src_path)
    dest_path = os.path.join(dest_dir, name)
    if os.path.abspath(src_path) != os.path.abspath(dest_path):
        shutil.copy2(src_path, dest_path)
    return f"assets/{book_key}/{name}"


def update_library_and_search(book_key: str, book_data: dict, lib: dict, search: list) -> None:
    book_meta = next((b for b in lib.get("books", []) if b.get("key") == book_key), None)
    if not book_meta:
        raise SystemExit(f"Unknown book key in library.json: {book_key}")

    chapters = sorted(book_data.get("chapters", []), key=lambda c: c["n"])
    book_data["chapters"] = chapters

    book_meta["chapters"] = [
        {"n": c["n"], "title": c["title"], "words": c["words"], "readMins": c["readMins"],
         **({"isAdvance": True} if c.get("isAdvance") else {})}
        for c in chapters
    ]
    book_meta["chaptersCount"] = len(chapters)
    book_meta["words"] = sum(c.get("words", 0) for c in chapters)
    book_meta["lastUpdatedLabel"] = dt.date.today().strftime("%d %b %Y").lstrip("0")

    # Recompute site totals across all books
    lib.setdefault("site", {})
    lib["site"]["totalChapters"] = sum(b.get("chaptersCount", 0) for b in lib.get("books", []))
    lib["site"]["totalWords"] = sum(b.get("words", 0) for b in lib.get("books", []))

    # Update search.json entries for this book's chapters without touching other entries
    prefix = f"#/read/{book_key}/"
    kept = [item for item in search if not (item.get("r", "").startswith(prefix) and "chapter" in item.get("k", ""))]
    label = f"{book_meta.get('short') or book_meta.get('title')} · chapter"
    for c in chapters:
        kept.append({
            "k": label,
            "t": f"{c['n']}. {c['title']}",
            "r": f"#/read/{book_key}/{c['n']}",
            "s": strip_tags(c.get("html", ""))[:10500],
        })
    search[:] = kept


def cmd_chapter(args) -> None:
    lib = read_json(LIBRARY_PATH)
    search = read_json(SEARCH_PATH)
    book_path = os.path.join(DATA_DIR, "books", f"{args.book}.json")
    book_data = read_json(book_path) if os.path.isfile(book_path) else {"key": args.book, "chapters": []}

    raw_text = load_chapter_source(args.file)
    body_html = text_to_html(raw_text)
    words = len(strip_tags(body_html).split())
    read_mins = max(1, round(words / 220))

    entry = {
        "n": args.num,
        "title": args.title.strip(),
        "words": words,
        "readMins": read_mins,
        "html": body_html,
    }
    if args.advance:
        entry["isAdvance"] = True
    if args.illustration:
        entry["illustration_url"] = copy_asset(args.illustration, args.book)

    chapters = [c for c in book_data.get("chapters", []) if c.get("n") != args.num]
    chapters.append(entry)
    book_data["chapters"] = chapters

    update_library_and_search(args.book, book_data, lib, search)
    write_json(book_path, book_data)
    write_json(LIBRARY_PATH, lib)
    write_json(SEARCH_PATH, search)
    print(f"Updated {args.book} Ch. {args.num} ({words} words) -> {book_path}")


def cmd_plate(args) -> None:
    lib = read_json(LIBRARY_PATH)
    book_meta = next((b for b in lib.get("books", []) if b.get("key") == args.book), None)
    if not book_meta:
        raise SystemExit(f"Unknown book key in library.json: {args.book}")

    src = copy_asset(args.file, args.book)
    plate = {
        "src": src,
        "caption": args.caption.strip(),
        "alt": args.caption.strip(),
        "book": args.book,
        "bookTitle": book_meta.get("short") or book_meta.get("title"),
    }
    plates = [p for p in book_meta.get("plates", []) if p.get("src") != src]
    plates.insert(0, plate)
    book_meta["plates"] = plates
    write_json(LIBRARY_PATH, lib)
    print(f"Added plate '{args.caption}' ({src}) to {args.book} in library.json")


def parse_supabase_config() -> tuple[str, str]:
    cfg_path = os.path.join(ROOT, "config.js")
    with open(cfg_path, "r", encoding="utf-8") as f:
        txt = f.read()
    url_m = re.search(r'url\s*:\s*["\']([^"\']+)["\']', txt)
    key_m = re.search(r'anonKey\s*:\s*["\']([^"\']+)["\']', txt)
    if not url_m or not key_m:
        raise SystemExit("Could not find Supabase url/anonKey in config.js")
    return url_m.group(1).rstrip("/"), key_m.group(1)


def sb_get(url: str, key: str, path: str) -> list:
    req = urllib.request.Request(
        f"{url}/rest/v1/{path}",
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def cmd_sync_supabase(_args) -> None:
    url, key = parse_supabase_config()
    rows = sb_get(url, key, "chapters?select=book_key,chapter_num,title,body_html,illustration_url,words,read_mins&order=chapter_num.asc")
    plates = sb_get(url, key, "gallery_plates?select=book_key,src,caption,alt&order=created_at.desc")

    lib = read_json(LIBRARY_PATH)
    search = read_json(SEARCH_PATH)

    touched_books = set()
    by_book: dict[str, list] = {}
    for r in rows:
        by_book.setdefault(r["book_key"], []).append(r)

    for book_key, ch_rows in by_book.items():
        book_path = os.path.join(DATA_DIR, "books", f"{book_key}.json")
        if not os.path.isfile(book_path):
            continue
        book_data = read_json(book_path)
        ch_map = {c["n"]: c for c in book_data.get("chapters", [])}
        for r in ch_rows:
            n = int(r["chapter_num"])
            if r["title"] == "__DELETED__":
                ch_map.pop(n, None)
            else:
                raw_title = str(r["title"] or "")
                is_adv = bool(re.match(r"^\[ADVANCE\]\s*", raw_title, re.I))
                clean_title = re.sub(r"^\[ADVANCE\]\s*", "", raw_title, flags=re.I)
                item = {
                    "n": n,
                    "title": clean_title,
                    "words": r.get("words") or 0,
                    "readMins": r.get("read_mins") or 1,
                    "html": r.get("body_html") or "",
                }
                if is_adv:
                    item["isAdvance"] = True
                if r.get("illustration_url"):
                    item["illustration_url"] = r["illustration_url"]
                ch_map[n] = item
        book_data["chapters"] = list(ch_map.values())
        update_library_and_search(book_key, book_data, lib, search)
        write_json(book_path, book_data)
        touched_books.add(book_key)

    for p in plates:
        book_meta = next((b for b in lib.get("books", []) if b.get("key") == p["book_key"]), None)
        if not book_meta:
            continue
        existing = book_meta.get("plates", [])
        if not any(x.get("src") == p["src"] for x in existing):
            existing.insert(0, {
                "src": p["src"],
                "caption": p["caption"],
                "alt": p.get("alt") or p["caption"],
                "book": p["book_key"],
                "bookTitle": book_meta.get("short") or book_meta.get("title"),
            })
            book_meta["plates"] = existing

    write_json(LIBRARY_PATH, lib)
    write_json(SEARCH_PATH, search)
    print(f"Synced {len(rows)} live chapter(s) across {sorted(touched_books)} and {len(plates)} live plate(s).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Incremental content updater for Land of Myths.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_ch = sub.add_parser("chapter", help="Add or update a single chapter from .md, .txt, or .docx")
    p_ch.add_argument("--book", required=True, help="Book key (e.g. chronicles, atth, killerpetals, alettertogod, childofthemoon)")
    p_ch.add_argument("--num", type=int, required=True, help="Chapter number")
    p_ch.add_argument("--title", required=True, help="Chapter title")
    p_ch.add_argument("--file", required=True, help="Path to .md, .txt, or .docx chapter file")
    p_ch.add_argument("--illustration", default="", help="Optional header illustration image path or URL")
    p_ch.add_argument("--advance", action="store_true", help="Mark as advance/early-access chapter")
    p_ch.set_defaults(func=cmd_chapter)

    p_pl = sub.add_parser("plate", help="Add an illustration plate to Art Atelier (library.json)")
    p_pl.add_argument("--book", required=True, help="Book key")
    p_pl.add_argument("--file", required=True, help="Path to image file")
    p_pl.add_argument("--caption", required=True, help="Caption for Art Atelier")
    p_pl.set_defaults(func=cmd_plate)

    p_sync = sub.add_parser("sync-supabase", help="Snapshot live Supabase chapters & plates into static JSON")
    p_sync.set_defaults(func=cmd_sync_supabase)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
