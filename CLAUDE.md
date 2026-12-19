# Lift Tracker: notes for Claude

Vanilla JS PWA, no build step. Open `index.html` through any static server.

## Layout
- `js/app.js`: app state, render loop, the `actions` map (`data-a` event delegation) and the `A` object of live getters that the screen modules use. It's over 4,000 lines: read it in ranges or grep it, never whole.
- Screens: `js/screen-{workout,plan,progress,builder}.js`, plus `js/ui-*.js` for sheets and cards.
- Engines: `js/engine.js` (targets, progression), `js/builder.js` (prescription and plan generation), `js/estimate.js` (1RM), `js/fatigue.js`, `js/activities.js` (regular outside activities), `js/sport.js`.
- Data: `js/store.js` (`freshDb`, `SCHEMA_VERSION`, `MIGRATIONS`). Every top-level db key syncs as `root/<key>`.
- Research: `js/science.js` holds the `REFS` that the app cites. The 1RM work is logged in `docs/ESTIMATES.md` and `docs/TUNING.md`.
- Figures: `js/figure*.js` solve the motion. They are drawn as a 3D body with WebGL (`js/figure-gl.js`, `js/body-pose.js`, three.js in `js/vendor/three.js` built by `tools/body/three.sh`), with the SVG manikin in `js/figure.js` as the fallback. One body file per build, built by `tools/body/build.mjs`: `assets/body-male.bin` and `body-female.bin` are Mixamo's X Bot and Y Bot (`bot.mjs`, from FBX files in the git-ignored `tools/body/src/` that may not be committed, so only this computer can rebuild them). `assets/body-sculpt.bin` is the trial sculpted male the cloud passes refine (`build.mjs sculpt`; its rigged mesh is kept in `tools/body/sculpt-src.bin`, made from `base.usdz` and Mixamo's auto-rig of `sculpt-obj.mjs`'s export). The app keeps the SVG figures until the user approves a 3D body (`GL_APP` in `figure-view.js`; `?body3d` in the address shows the 3D ones). Each body's rigged mesh is cached in `tools/body/<which>-src.bin` so builds run without the sources (the Mixamo-derived ones are git-ignored for now). Muscle shapes in `muscles.mjs`; `check.mjs` and `shot.sh` (render page `tools/body/render.html`) for checks. Checks, render pages and the refinement instructions are in `tools/figures/` (`REFINE.md`, `refine-log.md`). Scheduled cloud passes work on the `figure-refine` branch only.
- Server: `cloud/` (Cloudflare Worker and D1). Deploy with `npx --yes wrangler@3 deploy` from `cloud/`, and only when asked.

## Rules
- Bump `VERSION` in `sw.js` on every user-facing change, and add any new module to `SHELL`.
- A data change needs a `SCHEMA_VERSION` bump and a migration in `js/store.js`.
- Commit or push only when asked. Never commit `.claude/`, `WorkoutExport.csv`, `js/test-sample.js` (a local test fixture) or OneDrive conflict copies (`*-LAPTOP-*`).
- UI: professional and native-looking. Sentence case, no emoji or symbol glyphs (use `js/icons.js`), details one tap away, touch targets of 44 px or more, contrast of 4.5:1 or more. Copy is short and plain, with no " · " joining phrases.
- Plan and estimate changes need a published source. Estimate rule changes also need a dated entry in `docs/ESTIMATES.md` and a bump to `METHOD`.
- Plan builder: the main lifts the user picks (`p.mainLift`, `p.secondLift`, per day template) are that day's compound lifts, and the day is built around them (`buildAroundPicks` in `js/builder.js`). Never push a displaced compound later in the day: the movement a pick replaces comes back as an accessory for the same muscles, and with two picks the day's other compound slots become accessories. The builder should aim for a balanced week, not just flag gaps: `balanceVolume` adds sets or accessories where a day has time, swaps out lower-value accessories when none does, and counts the core sets `core.js` adds later. Within one set of a muscle's weekly minimum counts as on target.

## Gotchas
- Most files use CRLF line endings. When a script edits a file, normalize to `\n`, make the edit, then restore `\r\n`; otherwise string matches fail.
- The folder is synced by OneDrive, which can leave conflict copies and half-written files. If styles or code break after an edit, run `git diff` and look for `*-LAPTOP-*` files.
- To check for undefined names, run `node tests/tools/undefs.mjs <file>` on the changed files. The test harness is in `tests/` (git-excluded): `node tests/run.mjs quick`. It rebuilds a browser test from `X-body.mjs` when the body is newer than `X.mjs`. Known failures: `evt` (3 Strava import checks). `v33` and `v28-test` expect an older welcome screen.
- After a UI change, the `overflow` test checks that no text runs off or is cut off by a button at 320 and 390 px.
- Styles: theme tokens live only in `plate.css` (Rubber, Chalk) and `themes.css` (Steel). `styles.css` is layout and reads `var(--token)`; never add colors or `[data-theme]` rules there. Mock-ups must use the plate look (Archivo, Rubber colors), not anything older.
- Copy: the app's name lives in `js/brand.js` (`APP_NAME`). All on-screen text is exported to `docs/copy.csv` by `node tools/copy.mjs export`; the user edits the "New text" column and `node tools/copy.mjs apply` writes it back. Re-export after changing copy in code. Write copy without em dashes, semicolons or " · " between phrases.
- Segmented controls and chip rows come from `js/ui-kit.js` (`seg`, `chips`); don't hand-write new ones. Replacing the plan goes through `stashPlan(db)` in `js/store.js`. All `b-*` builder actions live in `js/screen-builder.js`.
- The browser tests run headless Chrome on isolated profiles. Stop only the test's own Chrome processes, by command line or PID, never Chrome as a whole.
