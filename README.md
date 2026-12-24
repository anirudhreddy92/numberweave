# Numberweave

Eight math games for learning: Crossword, Knot the Number, Speed Sprint, Sum Pyramid, Make Ten,
Pattern Path, Cage Grid and Fraction Match, plus five learning games: Fact Trainer, Close Enough,
Round It, Sense Check and Trick Lab. Each has endless stages that adjust to the player, a daily puzzle and practice at four levels.

## Run

```
npm start        # http://localhost:5173 (needs Python)
npm test         # checks 2,000 generated puzzles
```

No dependencies and no build step. To put it on a phone, upload the folder to any static
HTTPS host, open the address, and tap "Install app" (on iPhone: Share, then "Add to Home Screen").
It then works offline. Regenerate the icons with `python make_icons.py`.

## Files

- `generator.js` — levels and puzzle generation (change `LEVELS` to tune difficulty)
- `target.js`, `target-play.js` — Knot the Number: puzzles, solver and screen
- `puzzles.js`, `minigames.js` — the six smaller games: generators and screens
- `tables.js` — number tables and the step-by-step breakdown in the info window
- `learn.js`, `learn-games.js` — fact memory, tricks and the estimating games
- `app.js` — screens, play, drag and drop, hints, undo
- `progress.js` — adaptive stages, stars, streak, badges, saved data
- `fx.js` — sounds, vibration, confetti
- `styles.css`, `index.html` — look and layout
- `sw.js`, `manifest.json`, `icon.svg` — install and offline support
