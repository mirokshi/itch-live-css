# Run 5: jam fields

Added 2026-12-09. This run puts the existing kit to work on a jam. It settles the three jam rows still open in §11 of the main file:

| §11 row | Question | Settled by |
|---|---|---|
| 1 | The jam CSS cap (20,410 characters are known to save) and its unit | Step 4, `probe-cap.md` part C |
| 2 | What the sanitizer keeps in a jam description | Step 2, `probe-description.html` |
| 3 | Whether jams also delete `</style>` and trim leading whitespace from the CSS | Step 3, `probe.css` (c42–c44, and the two leading empty lines) |

It needs a jam **you host**. Use one that isn't public yet if itch lets you; otherwise keep each step short, as on the profile (Run 2). The run takes about 15 minutes. Back up the jam's description (HTML mode) and Custom CSS before you start.

## Steps

1. **Back up.** Jam → Edit jam: copy the description in HTML mode to a local file. Edit theme → Custom CSS: copy it to another file. Write down the theme settings.
2. **Description (row 2).** In Edit jam, paste the whole of `probe-description.html` into the description in HTML mode and save. Open the jam's overview page, then run `check.js` in the console (see Run 1, step 4). Its report says `type: "jam"` and reads `.jam_content`. Save the JSON as `results-<date>-jam.json`.
3. **CSS (row 3).** In Edit theme → Custom CSS, paste the whole of `probe.css`, keeping its two leading empty lines, and save. Reload the overview and run `check.js` again. Expect c03–c08 (`@import`) to be stored but never applied: jam CSS sits inside `style#jam_theme`, after itch's generated rules [verified · crawljam-02]. Read `css.leadingBeforeStartMarker` and the c42–c44 rows. Save the second JSON.
4. **Cap (row 1).** Follow `probe-cap.md` part C: `capCss(20480)`, then `capCss(20481)`, bisecting as in A1, then the unit tests A2a/A2b. Record each attempt in the cap table of `results-template.md`.
5. **Restore** the description and the CSS from your backups, and check the overview logged out (private window).

## Recording

Copy `results-template.md` to `../evidence/live-probes/results-<date>-jam.md` and fill it in. Put the JSON reports next to it (never `saveRaw()` output). Then retag the jam claims, for jams only, as `[verified <date> · live-j<id>]`. Edit both the main file and the sections, and rebuild `llms-full.txt`. If the cap turns out different from 20,410, change `LIMITS.jam` in `engine/src/rules.js` (`rules.test.js` checks it against R7).
