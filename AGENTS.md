# AGENTS.md — Scholar's Dungeon (Rougue2 / Google AI Studio Workspace)

Read this first. Chat with the user in **Chinese**; the app UI is **pure English**.

## Current Phase (3.0 Active UI Iteration)

- **Version**: **`v1.1.3`** (2026-12-16).
- **Primary Goals & Handoff**:
  - Architecture & 3.0 Lyubishev Ledger design: see [`docs/PLAN.md`](./docs/PLAN.md)
  - Active 4-part UI polish checklist (**Item 1 Done in `v1.1.3`; proceed one item at a time on Items 2–4: Top Header Bar -> Explore -> Ledger**): see [`docs/PLAN-3.0-HANDOFF.md`](./docs/PLAN-3.0-HANDOFF.md)
  - Legacy `v1.0.0` economy & migration notes (Talents/Quests removed, `1 focus min = 1 coin`): see [`docs/CHANGELOG-1.0.0.md`](./docs/CHANGELOG-1.0.0.md)
- **Workflow Rule**: Work **one problem area at a time** as directed by the user (`Item 2` Top Header Bar next, then `Item 3` Explore, then `Item 4` Ledger). Do not re-introduce retired systems (`TalentsView`, `QuestManager`, session multipliers).

## Multi-Agent & Repo Hygiene

- Commit directly to `main` on `Rougue2`. Keep unrelated local notes untouched (never commit untracked `.canvas` / personal `.md` notes or `.obsidian*`). Never force-push.
- Every push runs CI (`.github/workflows/ci.yml`: `typecheck` / `lint` / `test` / `build`). Keep all checks green.
- `api/` serverless rules: max 12 `.ts` route files, shared helpers under `api/_shared/`, and explicit `.js` extensions on relative imports (`"type": "module"`). Any change to `api/sync` or `api/teams` must match `server.ts` dev shim behavior.

## Update Flow (Every Code Change)

- Always bump version across **`package.json`** (`"version"`) and **`src/version.ts`** (`APP_VERSION`, `LAST_UPDATE_DATE`, `LAST_UPDATE_TIME`, plus prepend one entry to `RELEASE_HISTORY`).
- `public/version.json` is auto-generated during `pnpm build` (`scripts/generate-version.ts`). Never edit it manually alone.
- Run `npm run typecheck`, `npm run lint` (0 errors), `npm test` (or targeted `tsx --test` when testing offline), and `npm run build` to verify changes.

## Hard UI Rules (Must Not Violate)

- **Pure English UI**: Every label, button, tooltip, and placeholder in `src/` must be English.
- **All 6 Themes (Dark: `indigo`/`night`/`forest`/`ocean`; Light: `daylight`/`warm`/`candy`)**:
  - `src/index.css` inverts `--color-slate-*` and remaps `--color-indigo-*` in `warm`/`candy`, and forces `#ffffff !important` on solid `.bg-*-500/600` buttons.
  - Never use bare pale `text-*-200/300` on tinted/light backgrounds. Keep Gold `<Coins>` icons consistent bright gold (`text-amber-500`, adjusted to `#d97706` in `warm`) rather than muddy brown `#b45309`.
- **No Native `<select>` or `<input type="date">`**: Always reuse `<PopoverPortal>`, `<DatePicker>`, `<DateTime24Picker>`, `<TagBadge>`, and `<DurationText>`.
- **Full-Screen Modals**: Always render via `createPortal(..., document.body)`.
- **Touch Usability**: Critical row/card actions must be visible/tappable without hover-only hiding.
- **Italic Clipping**: Add `pr-1` (or similar padding) on italic bold headings/metrics.
- **Red-Dot Badges**: Bottom-right (`-bottom-0.5 -right-0.5`), never top-right.

## Web Push Troubleshooting (in order)

1. Test in a new tab or installed PWA (iframes block push) -> 2. permission "Allowed" -> 3. SW console `Application > Service Workers > Inspect` -> 4. OS focus-assist -> 5. Dev settings "Test Local Notification (Direct)" -> 6. VAPID keys changed? Then "Clear Server Sub" + "Reset Service Worker".
