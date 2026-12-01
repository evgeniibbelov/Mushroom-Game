# Understory (Game_Mashrooms)

First-person 3D mushroom-foraging game: Three.js, TypeScript, Rapier, Vite, Vitest, Playwright.

## Commands
- `npm run dev` serves at http://localhost:5173/
- `npm run typecheck`, `npm test` (Vitest, `src/*.test.ts`), `npm run test:e2e` (Playwright, `tests/game.spec.ts`), `npm run build`
- `npm run package` builds the shareable release in `releases/`

## Conventions
- Real-world realism is the visual goal. Prefer geometry and textures that resemble real objects.
- Assets live in `public/assets`; any new third-party asset needs an entry in `ASSET_CREDITS.md` and `public/assets/sources.json`.
- Keep Russian and English names for mushrooms and animals.
- Do not break existing unit or e2e tests; add or update tests for new behaviour.
- Do not run `npm run package` or touch `releases/` unless the orchestrator asks.

## Shared files
`src/main.ts`, `src/style.css`, `src/ui.ts` and `src/models.ts` are touched by several workstreams. Make small, targeted edits there and never reformat or reorder them.
