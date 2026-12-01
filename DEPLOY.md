# Deploy to Amvera

1. Create an Amvera project (type "Приложение"), copy its git URL from the "Репозиторий" tab.
2. `cd deploy/amvera && git init -b master && git remote add origin <URL>`
3. `scripts/deploy-amvera.sh` (builds, copies `dist`, commits, pushes to `master`).
4. Open the `*.amvera.tech` URL; test from Russian mobile + home networks.

Auth: Amvera username/password, or add an SSH key at cloud.amvera.ru/profile/ssh-keys.
