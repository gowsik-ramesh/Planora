# Planora

Cross-platform, offline-first personal & team project management desktop app built with **Electron, React, TypeScript, Tailwind CSS, SQLite, and Supabase**.

---

## Download for macOS

👉 **[Download Planora for Mac (Apple Silicon M1/M2/M3/M4)](https://github.com/gowsik-ramesh/Planora/releases/latest)**

### How to Install
1. Click the download link above and download **`Planora-0.1.0-arm64.dmg`** under **Assets**.
2. Open the `.dmg` file and drag **Planora** into your **Applications** folder.
3. **First launch only:** in **Applications**, **right-click (Control-click)** Planora → click **Open** → click **Open** again *(required once for unsigned apps on macOS)*.

---

## Features
- **Projects & Tasks:** List, Kanban board (drag & drop), Timeline view, subtasks, checklists, attachments, tags, recurring tasks, search/filter/sort.
- **Color Labels:** 12 default colors + custom color picker, drag-reorder, and label filtering.
- **Reminders:** Native desktop notifications with presets (`At due`, `15m`, `1h`, `1d`) + custom time, Snooze / Mark Done actions, and menu bar / system tray background mode.
- **Calendar:** Month, Week, and Day views, drag-to-reschedule, `.ics` export, and optional Google Calendar / Outlook sync.
- **Team & Sync:** Offline-first SQLite storage with Supabase auth & cloud sync, invite links, roles (`Owner`, `Admin`, `Member`, `Viewer`), `@mentions`, and project activity feeds.
- **Sharing & Exports:** Share links with `view`/`edit` access, expiry & revoke controls, plus PDF and CSV export.
- **Themes & Shortcuts:** Light/dark mode and global quick-add (`⌘⇧Space`).

---

## Development

```bash
npm install
npm run dev        # Run in development mode
npm test           # Run unit tests
npm run dist:mac   # Build macOS .dmg installer
npm run dist:win   # Build Windows .exe installer
```
