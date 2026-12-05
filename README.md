# Land of Myths — Workspace Version 2

**The holy land of Sarvagya Sitara** — a redesigned, interactive frontend for the four independent serial novels:

- **Chronicles of a Transmigrator in Parallel Universe** (57 chapters · 76,922 words · 18 lore entries)
- **Against the Heavens** (15 chapters · 29,564 words · 10 lore entries)
- **Killer Petals** (5 chapters · 8,351 words · 16 lore entries)
- **A Letter to God** (in preparation · 2 lore entries)

## What Is New in Version 2

- **Dynamic World Atmosphere**: An interactive HTML5 particle canvas and aurora system that adapts to whichever novel you are exploring (*Chronicles* amber embers, *Against the Heavens* astral threads, *Killer Petals* falling crimson petals, *A Letter to God* monsoon slate). Includes `Full / Calm / Off` motion and `Glass / Solid` panel switches.
- **Next-Gen Chapter Reader**:
  - Four reading surfaces: **Paper**, **Dusk**, **Glass**, and **Night**.
  - **Typography Studio**: Switch typeface (`Serif` / `Sans` / `Mono`), text size (`85%`–`150%`), line spacing, and line width, plus distraction-free **Focus Mode** (`f`).
  - **Inline Lore Peek**: Click any glossary term inside a chapter to open a spoiler-safe floating reference card without leaving your sentence.
  - **Personal Margin Notes**: Jot private chapter notes saved locally in `localStorage`.
  - **Slide-out Contents & Bookmarks Drawer** (`c` to toggle, `b` to bookmark, `j`/`k` or `←`/`→` for chapters).
- **Spoiler-Shielded Lore Codex & Constellation Graph**:
  - Toggle the **Spoiler Shield** slider to mask lore entries first revealed after your current chapter.
  - Switch to **Constellation Graph** to visually trace `[[wikilink]]` connections within each world.
- **Interactive World Atlas**: Pan and zoom the *Eldoris Continent* and *Continent Map — Terrain* plates with clickable kingdom pins.
- **Command Palette (`/` or `Ctrl+K`)**: Instant full-text search across all 77 chapters, 46 lore entries, and quick actions.
- **Reader Accounts & Discussions (Supabase)**: Threaded comments, replies, spoiler tags, likes, and OAuth/email sign-in via `config.js` (see [SUPABASE_SETUP.md](SUPABASE_SETUP.md)).

## Privacy Guarantee

Following `My-Workspace-Novels-/Website/PUBLISHING.md`, this repository contains **zero** `.docx` manuscripts, **zero** private Obsidian vault markdown files, **zero** `workspace/` spoiler pages, and **zero** private keys. Only public chapters, spoiler-filtered lore, and public artwork are shipped.

## Local Preview (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

Then open <http://127.0.0.1:8780>.

## Deploy to GitHub Pages

1. Push this repository (`main` branch) to GitHub.
2. In **Settings → Pages**, select **Deploy from a branch** → `main` / `(root)`.
