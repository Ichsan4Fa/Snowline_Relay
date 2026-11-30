# Snowline Relay

A calm survival puzzle game that runs in the browser. You run a radio relay station on a snowy ridge for five nights. Fill in words lost to static, decide how sure you are when you pass messages on, and keep the stove, food and body heat going.

Published version: https://claude.ai/artifact/XCfQpU6sjxGqX6HUdYL6pQ (private until you share it)

## Files

- `src/content.js`: the story. Nights, messages, static gaps, day jobs and the shift report.
- `src/engine-core.js`: game state, gauges, codebook, log, the snow window and sound.
- `src/engine-ui.js`: the screens and the flow of a night and a day.
- `src/style.css` and `src/markup.html`: the look and the page structure.
- `build.sh`: joins everything into `snowline-relay.html`.
- `tools/serve.js`: a small local server for previewing the page.

## Build and play

```sh
sh build.sh
node tools/serve.js
```

Then open http://localhost:8765.

## Adding to the story

Each message is one entry in `SCRIPT` in `src/content.js`. A static gap is written `{a}` in the text, with its answer, the options, and what comes through at signal R2 and R3 (`~` marks a burst of static). Rebuild after editing.

Messages can also limit how often the sender can repeat a word: `repeatLimit` (number of repeats), `repeatNote` (shown before asking) and `repeatDone` (shown when no repeats are left).

The tuning dial lives in `src/engine-band.js`. Hidden signals are in `SECRETS` in `src/content.js`, one per night, each with its frequency in kHz. A message with `kind: "tune"` makes the player find a frequency before the next call plays.

Progress saves to the browser's local storage after every step (`src/engine-save.js`). Bump `SAVE_VERSION` if a change to the story would make old saves invalid.

Each shift rolls a seed (`S.seed`) that picks variants from `VARIANTS` in `src/content.js`: where the crate drops, what Bo leaves on the ice, the colour of the cache stake, and the dial positions of Wren and the hidden signals. Index 0 of every list is the original story. Answer options are shown in a different order each shift.
