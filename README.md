# Swiss Grid

A hardware theme for LastWave Desktop (`apiVersion: 1`), built around studio gear and Swiss print layout. It has molded off-white and gunmetal panels, dark OLED displays, mechanical keycaps, and a grid that moves with the song. Two variants ship with it: Editorial Paper (light) and Zürich Night (dark).

![Swiss Grid home in dark mode](previews/47-home-dark.jpg)
![Swiss Grid home in light mode](previews/51-home-light.jpg)

## What the theme does

- The chassis uses stone and gunmetal plates, with 3D keycaps on the deck buttons, queue rows, title bar buttons and mini player.
- Search, the hero badge, player timecodes and Now Playing lyrics sit in dark OLED windows with JetBrains Mono readouts.
- Speaker grilles and a 1px grid cover the shell, with condensed edge labels such as `OP-SWISS // 025`.
- The background samples colors from the current cover art and crossfades between tracks. Three color washes move on the beat at the song tempo, the grid drifts and kicks, and a light band sweeps across the shell. Strong beats add a soft glow pulse. The motion slows down if frames drop.
- Album colors drive the active nav tab, buttons, action keys, fader fills, knobs, VU meter, spectrum bars and OLED highlights. A contrast check runs on each update so text stays readable.
- The OP-Swiss deck opens at `/app/swiss-grid`. It has a speaker grille, clickable `VOL` and `JOG +15S` encoders, an OLED spectrum display, an 8-key well and the queue programme.
- The player bar gets a native volume fader with tick marks and a ribbed cap. Shuffle and repeat use lever switches with ball knobs and moving labels. Mechanical click sounds play on keys, levers and fader detents.
- On a track change, the grid tightens and releases, the cover snaps into its frame, and the OLED runs a short scanline refresh.
- Shelf covers and home cards tilt in 3D toward the pointer, with a gloss light that follows it.
- The track-change sequence, tilt cards and other motion are skipped when reduced motion or Performance Mode is on.

## More screenshots

![OP-Swiss deck in dark mode](previews/49-deck-dark.jpg)
![Statistics page in dark mode](previews/48-stats-dark.jpg)
![OP-Swiss deck in light mode](previews/52-deck-light.jpg)
![OP-Swiss deck in dark mode with blue album accent](previews/50-deck-dark-blue.jpg)

## Variants

- Editorial Paper: light paper tones with signal red.
- Zürich Night: near-black panels with a brighter red.

Pick either variant in the Store page or in the plugin settings.

## Install

From the Store, install Swiss Grid and set it as the active theme. Keep one theme active at a time.

To test a local copy, open LastWave Desktop, go to Settings → Plugins → Install Local Plugin, select this folder, then click Install & Activate. Install again after you edit a file.

## Files

- `manifest.json`: plugin metadata, previews and variants
- `theme.css`: theme styles
- `theme.js`: deck page, faders, lever switches, background and tilt behavior
- `previews/`: screenshots used by the Store
