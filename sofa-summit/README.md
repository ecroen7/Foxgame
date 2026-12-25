# Sofa Summit

Snap toy track together across a giant living room, then launch little cars from the top of a book tower.

**Play:** open `sofa-summit/index.html` in a browser. There is nothing to build or install. It works from a double-click, and on phones when served from any static host.

## How it fits together

| File | What it does |
| --- | --- |
| `track.js` | Pieces, layout, physics, forecast, share codes and starter tracks. No drawing, so it runs in Node too. |
| `scene.js` | The Three.js room, track, cars, cameras and particles. |
| `game.js` | Building, launching, racing, goals and saving. |
| `sound.js` | All sound, made live with Web Audio. |
| `vendor/` | Three.js r159 (MIT), the last line of releases with a plain script build. |

To add a piece, give it an entry in `PIECES` in `track.js` and an icon in `ICON` in `game.js`. The only rule is that a piece starts and ends level, so it fits after any other. Add new pieces to the end of `PIECES`: share codes store a piece's position in that list.

Tracks, goals and records are kept in the browser's local storage.

## Tests

```
node --test sofa-summit/test/*.test.js
```
