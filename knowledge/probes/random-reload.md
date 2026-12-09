# Live probe: native `random()` on an itch page (M14)

Kit added 2026-12-09. It settles the last open part of §11 row 11 of the main file: does a guarded `random()` rule re-roll on every load of a **real** itch page, and does it do so in Firefox too? Local probes say yes in Chrome 156 (support-62). Firefox 161 ships `random()` (support-65), but nobody has run it there. The owner runs this on the **draft** project, because only the owner can see it. It takes about 5 minutes per browser.

## Payload

Append this to the draft project's Custom CSS (Edit theme → Custom CSS), after whatever is there. It is 186 characters and changes nothing a visitor could see: the box is a 1 px line under the description.

```css
#wrapper .formatted_description::after{content:"";display:block;height:1px;width:40px}
@supports (width:random(1px,2px)){#wrapper .formatted_description::after{width:random(40px,400px)}}
```

## Steps

1. **Save the payload.** Edit theme → Custom CSS, paste the two lines at the end, Save, close the editor.
2. **Chromium (Brave or Chrome 156+).** Open the draft's page. Open DevTools → Console and run:

   ```js
   getComputedStyle(document.querySelector('#wrapper .formatted_description'), '::after').width
   ```

   Write down the value. Reload (Ctrl+R), run it again, write it down. Do it a third time.
3. **Firefox 161 or later** (`about:support` → Version). Log in, open the same draft page and repeat step 2 in Firefox's console.
4. **Clean up.** Remove the two lines from the Custom CSS and save.

## What the answers mean

| What you see | Meaning |
|---|---|
| Three different widths between `40px` and `400px` | `random()` works on itch and re-rolls on every load in that browser. Upgrade row 11 to `[verified <date> · live-r01]` (Chromium) / `live-r02` (Firefox) |
| `40px` every time | The `@supports` test failed: the browser lacks `random()`, or itch changed the text. Check `document.querySelector('style#custom_css, style#game_theme')` |
| The same width other than `40px`, every time | `random()` applies but is cached across loads (not per load). Record the browser and version |

Record the browser versions and the three values per browser in `knowledge/evidence/live-probes/results-<date>-random.md`. That file holds only numbers, not the page.
