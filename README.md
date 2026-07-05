# Stellar Forge

A browser idle/incremental game about growing a star system from a lone protostar into a supernova-cycling forge. Built with vanilla ES modules, a canvas renderer, and a zero-dependency Node server for accounts and cloud saves.

## Run it

Requires Node 18+.

```bash
npm start
```

Then open http://localhost:3000.

(No `npm install` needed — there are no dependencies.)

## How it plays

- **The star (active):** click it (or press Space) to fire a stellar pulse — an instant stardust burst plus a short *resonance* boost to all production.
- **Collectors (idle):** orbital bodies produce stardust and plasma around the clock, visible as orbiting planets feeding motes into the star. Offline/hidden-tab time is credited at reduced efficiency.
- **Comets (active → permanent):** comets streak across the system; click them for big bursts. Career catch-counts unlock permanent milestones that survive everything.
- **Research (horizontal):** plasma funds three independent branches — production, active play, idle/offline — in whatever order you choose.
- **Constellations (active → permanent):** a memory-trace minigame. Watch stars flash, repeat the pattern, earn Starlight, and spend it on upgrades that persist through prestige.
- **Supernova (prestige/vertical):** collapse the run into Nova Cores for a permanent global multiplier.

Systems introduce themselves one at a time as you reach them, each with a short intro.

## Saving

- **Local:** autosaves to localStorage every 20 seconds (plus on tab close). Manual save, export, and import live in the Options tab.
- **Export/Import:** portable `SF1:`-prefixed base64 strings.
- **Cloud:** create an account in the Options tab; progress syncs to the server every minute while signed in, with manual save/load buttons too. Server data lives in `server/db.json`.

## Architecture

```
public/
  js/core/       state, save manager, fixed-step game loop, event bus, formatting
  js/data/       all balance/content definitions (data-driven)
  js/systems/    pure game logic, DOM-free (testable in Node)
  js/render/     canvas renderer (reads systems, draws everything)
  js/ui/         HUD, tabbed side panels, modals, toasts
  js/net/        API client for accounts/cloud saves
server/          zero-dependency HTTP server: static files + account/save API
tests/           Node test suites for game logic and the server API
```

Systems communicate through the event bus; content (collectors, upgrades, research, milestones, unlock gates) is defined declaratively in `gameData.js`, so adding content rarely touches logic.

## Tests

```bash
npm test          # game-logic suite + server API end-to-end test
npm run test:browser  # loads the real game in headless Chrome/Edge, clicks the star, checks for errors
npm run screenshot    # captures a mid-game screenshot (server must be running)
```

The logic suite covers the economy, purchases, prestige, comets, constellations, saves, hostile-import handling, and offline progress. The browser tests need Node 21+ (for its WebSocket client) and an installed Chrome or Edge.
