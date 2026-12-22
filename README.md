# Bengaluru Bike Runner

Local prototype. Not published or deployed.

## Pinned versions (2026-12-22)
- @mapplsworld/immersive 0.2.0
- @mapplsworld/sdk 2.1.0
- @mapplsworld/maps-gl 1.7.1 (fallback map only, not used yet)
- vite 8.4.5

## Run
1. Copy `.env.example` to `.env.local` and add your publishable Mappls key. The key is read from that file only.
2. `npm run dev`, then open http://localhost:5173
3. Pick From, To and time of day, then Start game.

Keep the MAPPLS mark (bottom-left) uncovered. It is a key term.

## Art and sound sources
- 3D models in `public/`: supplied by the project owner as CC0; source pages are not recorded here.
- Sounds: synthesised with Web Audio (`src/sound.js`). No samples.
- Maps by © MAPPLS. Not affiliated with or endorsed by Mappls.

## Frame rate
- Open http://localhost:5173/?bench to start a ride and measure it.
- 2026-12-23: 58 to 60 FPS on a GTX 1650 (Chrome), 36 to 45 FPS on Intel UHD 630.
