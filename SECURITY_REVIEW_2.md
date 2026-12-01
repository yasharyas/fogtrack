# Fogtrack security review 2 (1 Dec 2026)

Commit fd5f866 (HEAD = origin/main). Read-only; code reviewed first, SECURITY_REVIEW.md after.
Result: 0 critical, 0 high, 5 medium, 8 low. No XSS or code-injection path found.
Grades: Medium = plausible at a booth or in CI with real effect; Low = needs devtools, rare conditions, or hardening.

## Medium

**M1. The e2e run leaves a test build in `dist/`, which the booth preview command then serves.**
playwright.config.ts (webServer block) runs `vite build` with `VITE_TEST=1` into the same `dist/` that `npm run preview` serves. In that build `?seed` and `?fast` work (src/game/main.ts:11-15) and write to the real board. Observed: today's dist/assets/main-*.js contains `new URLSearchParams(location.search)`. The live Pages bundle contains an empty string instead, so the public site is not affected.
Fix: use `--outDir dist-test` for build and preview in the Playwright config (and ignore it); run `npm run build` on booth morning; better, never store scores when TEST and the seed is not the daily one, except in a separate store key.

**M2. Failed score writes are reported as success.**
`save()` swallows errors (src/shared/store.ts:32-34) but `addScore` still returns true (:36-42), so "Not saved" (src/game/main.ts:243) cannot appear for quota or blocked storage. `removeLast` (:56-61) and `clearScores` (:63-65) do the same, so the operator sees "Removed" or "All scores cleared" (src/board/main.ts:158,160) although nothing changed.
Fix: return success from all three and show the failure.

**M3. Operator actions have no authentication, undo or fixed target.**
Anyone with a keyboard on the board can press Ctrl+Shift+O (src/board/main.ts:172-174) and clear everything with two clicks on the same button (:131-137); a double click does both. No backup is taken. "Remove last" resolves its target at confirm time (store.ts:57-58), so a score that lands between arm and confirm is the one deleted; the label does not name it. The key handler ignores `ev.repeat`. README's "each with a confirm step" is wrong for Export.
Fix: capture the id on arm, show initials and score, remove by id; ignore clicks for about 600 ms after arming; copy scores to a backup key before clear, with Undo; add an `ev.repeat` guard; no visitor keyboard on the board. A client-side PIN is only a deterrent.

**M4. CI gives dependency code the Pages deployment token.**
One job holds `pages: write` and `id-token: write` (.github/workflows/pages.yml) while running `npm ci`, tests and build, so a compromised dev dependency can mint an OIDC token. Actions use mutable tags (@v4/@v5/@v3); `checkout` persists credentials.
Fix: build job with `contents: read` only, separate deploy job with write permissions; pin actions to full commit SHAs; `persist-credentials: false`; `npm ci --ignore-scripts`; restrict the github-pages environment to main.

**M5. Font is downloaded at build with no integrity check.**
scripts/fetch-font.mjs takes whatever URL the CSS returns on cdn.fontshare.com, with no `res.ok`, size, magic or hash check and no timeout, and ships it to visitors. An error page can be saved as woff2; an existing file is then kept forever. A hung host stalls the build. Other failures silently deploy without the font.
Fix: require `res.ok`, `AbortSignal.timeout(15000)`, and a pinned SHA-256 (local copy now: e739aff9b4d02c264341d6d4872edcda28e79373aeda936f659566a1cd3eb47f; confirm it is the genuine file first). Verify an existing file too.

## Low

**L1. Kiosk escape remains at page level.** src/game/main.ts:289 only blocks ctrl/meta/alt combos. F1, F3, F5, F6, F11, F12 pass; F5 loses the run. board.html has no hardening at all, and CSV export starts a download there. Ctrl+W/N/T, Alt+F4, Win and Ctrl+Alt+Del cannot be blocked reliably by a page. The history re-push (285-286) is not a guarantee: Chrome may skip entries added without user activation. Pinch is allowed outside the canvas (game.css:12 `touch-action: manipulation`). README recommends only `--kiosk`.
Fix: Windows Assigned Access and no visitor keyboard, a dedicated Chrome profile with `--kiosk --disable-pinch --overscroll-history-navigation=0`, URL and download policies; share one hardening function with the board; block F-keys; `touch-action: none`.

**L2. Daily seed is fixed at page load.** src/game/main.ts:15 is constant while the board recomputes it (src/board/main.ts:7-10). A kiosk left on overnight stores yesterday's seed, so new scores miss Today. Fix: compute in `start()`.

**L3. Corrupt storage is silently destroyed on the next write.** loadScores returns an empty or filtered list (store.ts:21-30) and addScore/removeLast overwrite the original. At STORE_CAP the oldest entries go, including all-time leaders (:41). Read-modify-write is not atomic across tabs. Fix: copy unparsable raw text to a side key; evict lowest; use `navigator.locks`.

**L4. Forged but well-formed entries pass.** `at` is accepted from 2020 to 2100, and total, track, read, seed and at are not cross-checked (store.ts:4,8-19). Anyone with devtools can write a score of 8000. Any other project page under yasharyas.github.io shares this localStorage and channel. Fix: `at <= now + 1 day`, seed matches the date of `at`; serve the booth from localhost or a dedicated domain. It cannot be made cheat-proof client-side, and anyone can practise today's rounds on the public site first.

**L5. Channel flood.** `hot` (src/board/main.ts:18,23-27) is uncapped, each valid score message triggers a full parse and sort, and `Math.min(...hot.values())` (:72) can exceed the argument limit at very large sizes. Same-origin only. Fix: cap hot at about 50, coalesce renders, mark only ids present in storage.

**L6. CSP and framing.** Both metas are strict (index.html:5, board.html:5; no unsafe-inline or unsafe-eval). A meta tag cannot carry `frame-ancestors`, and the live response shows no framing header, so the pages can be framed; low impact (no accounts). Optional: `require-trusted-types-for 'script'`, `connect-src 'none'` (breaks dev HMR unless production only).

**L7. Local path with truncated Windows username in public files and history.** QA_PERSONA.md:2 and QA_PERSONA_2.md:3 contain `C:/Users/YASHAR~1/AppData/...` with session ids; introduced in 1eda86f and a828a59. The name is already public via the author field. Fix: edit at HEAD; a history rewrite is probably not worth it.

**L8. Release hygiene.** `window.__fog` is in production (src/game/main.ts:319): exposes state and seed only. README says `npm install` rather than `npm ci`. Playwright `reuseExistingServer: true` can test a stale build. Offensive three-letter initials are not filtered, and "remove last" reaches only the newest entry, so an older rude one needs repeated removals, devtools or a full clear. Fix: gate by TEST, use `npm ci`, small blocklist, remove-by-row.

## Checked and fine
- Untrusted data: JSON.parse in try, array check, strict per-entry schema, NaN/Infinity rejected, dedupe; channel messages type and range checked (board/main.ts:90-96). Rendering is textContent or CSSOM with bounded numbers. No innerHTML, eval, fetch, window.open or window postMessage handlers in src.
- URL input: read only when TEST (game/main.ts:11-12); confirmed disabled in the live bundle.
- CSV: initials are `[A-Z]{3}`, the rest are numbers or ISO dates, so no formula or delimiter injection; blob URL revoked.
- Supply chain: no runtime dependencies; every lockfile package has integrity and a registry.npmjs.org URL; only fsevents (optional, macOS) has an install script; no pull_request trigger, no secrets used. `npm audit`: 0.
- Secrets: pattern search over all six commits found none. No .env. Satoshi is not in history. Commit author is the intended public address.

## Status of findings in SECURITY_REVIEW.md
| Old | Status | Evidence |
|---|---|---|
| H1 no operator clear | Fixed; residual M3 | src/board/main.ts:107-175; store.ts:56-65 |
| H2 ?seed writes scores | Partly fixed: off in production, "Not saved" shown for invalid entries; test build lands in dist (M1), write failures still look successful (M2) | game/main.ts:11-15, 238-244; store.ts:32-42 |
| M1 kiosk escape | Partly fixed: game only; board, F-keys and launch flags open (new L1) | game/main.ts:281-289 |
| M2 stuck "Now playing" | Fixed | board/main.ts:75-80; game/main.ts:287 |
| M3 CSP gaps | Partly fixed: base-uri, form-action, object-src added, CSS linked; frame-ancestors open | index.html:5,8; board.html:5,8 |
| M4 dev dependency vulns | Fixed: npm audit 0 | package.json:13-18 |
| L1 fonts missing | Fixed, in a way that creates M5 | public/fonts; scripts/fetch-font.mjs |
| L2 loose validation | Partly fixed: dedupe and ranges; bound still 2100, no cross-check | store.ts:4-27 |
| L3 render cost | Partly fixed: one parse, one timer; hot not capped | board/main.ts:18,59-73 |
| L4 ?fast | Fixed in production; test-build residue is M1 | game/main.ts:11-13 |
| L5 selection/drag | Fixed on game; board not covered | index.html:10,12; game.css:12; game/main.ts:282 |

## Not verified
- No browser was run: kiosk, back-button, flood and quota behaviour come from code reading.
- No build was run. dist/ was rebuilt by the running tests and inspected only as a test build; live HTML, headers and main bundle were fetched with read-only requests.
- GitHub settings (branch protection, environment rules, Actions permissions, secret scanning) and workflow logs: no access (gh not installed).
- Whether the Satoshi hash is the publisher's genuine file, and font licence compliance.
- Secret search was pattern-based; images and GIF were checked for metadata strings only, not viewed. Demo video and ignored folders (media-work, test-results) not reviewed.
- npm audit reflects today's advisories only.
