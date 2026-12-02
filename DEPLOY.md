# Deploy

## Layero (primary): https://understory.layero.app/

Static site, Free plan. One-time login: `npx layero@latest login` (emailed code or Yandex ID).

Redeploy: `scripts/deploy-layero.sh` (runs `npm run build`, then uploads `dist/` with `--prebuilt`; Layero does not build).

Notes:
- `public/_headers` sets `Cache-Control: no-cache` on `index.html`, `sw.js`, `registerSW.js` and the manifest so updates reach users.
- Free plan limits: 15 GB traffic and 300k requests per month, 100 builds per month. Free sites send `X-Robots-Tag: noindex` and show a "Made on Layero" badge. Usage: app.layero.ru, "Потребление".
- A first visit downloads about 45 MB (service worker precaches all models); repeat visits are served from cache.

## Amvera (fallback)

1. Create an Amvera project (type "Приложение"), copy its git URL from the "Репозиторий" tab.
2. `cd deploy/amvera && git init -b master && git remote add origin <URL>`
3. `scripts/deploy-amvera.sh` (builds, copies `dist`, commits, pushes to `master`).
4. Open the `*.amvera.tech` URL; test from Russian mobile + home networks.

Auth: Amvera username/password, or add an SSH key at cloud.amvera.ru/profile/ssh-keys.
