<div align="center">

<img src="docs/icon.png" width="96" height="96" alt="Trousseau Icon" style="border-radius: 22px;" />

# Trousseau

**A private, self-hosted wardrobe manager, daily outfit planner, and laundry tracker — with a companion Android app.**

[![Docker](https://img.shields.io/badge/Docker-GHCR-2496ED?logo=docker&logoColor=white)](https://github.com/theophilustex/Trousseau/pkgs/container/trousseau)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](LICENSE)

</div>

---

## Screenshots

| Today's Outfit (Light) | Wardrobe & Cost-Per-Wear |
| :---: | :---: |
| ![Today's Outfit](docs/screenshots/web-today.png) | ![Wardrobe Inventory](docs/screenshots/web-wardrobe.png) |

| Dark Mode | Mobile View |
| :---: | :---: |
| ![Dark Mode](docs/screenshots/web-dark.png) | <img src="docs/screenshots/mobile-today.png" width="240" alt="Mobile View" /> |

---

## Highlights

- **Daily Weather-Aware Outfits** — Ranks clean outfits by local weather (via Open-Meteo, no API key), rotation variety, and 14-day "Don't Repeat" event rules. Supports multiple outfits per day for multi-event schedules.
- **Automatic Laundry Tracking** — Tracks wears per garment and moves items to the Laundry Bin automatically when they hit their wear limit.
- **Wardrobe & Cost-Per-Wear Economics** — Catalog clothes with local AI background removal, track closet value, cost-per-wear, and declutter candidates.
- **Style Calendar & Smart Packing** — Log outfits with event tags and mirror selfies, and generate minimal travel capsules with dirty-laundry warnings.
- **Companion Android App** — Add clothes with your phone camera, browse Wardrobe/Outfits/Laundry, pull down to sync, and cache upcoming days offline for travel.
- **100% Private & Portable** — Local SQLite database, zero telemetry, and 1-click full `.zip` backup & restore.

---

## Quick Start (Docker)

```bash
mkdir trousseau && cd trousseau
curl -O https://raw.githubusercontent.com/theophilustex/Trousseau/main/docker-compose.yml
docker compose up -d
```

Open **`http://localhost:4000`** in your browser. All data and photos stay in `./data`.

For Android, download **`trousseau.apk`** from the [Releases](https://github.com/theophilustex/Trousseau/releases) page and point it at your server URL.

<details>
<summary><strong>Alternative: Single <code>docker run</code> command</strong></summary>

```bash
docker run -d \
  --name trousseau \
  -p 4000:4000 \
  -v $(pwd)/data:/app/data \
  -e JWT_SECRET=change_me_to_a_random_secure_secret \
  --restart unless-stopped \
  ghcr.io/theophilustex/trousseau:latest
```

</details>

<details>
<summary><strong>Local Development & Testing</strong></summary>

**Prerequisites:** Node.js 20+ and `pnpm` (`corepack enable`).

```bash
pnpm install
pnpm --filter @trousseau/shared run build
pnpm dev
```

- Web: `http://localhost:3000`
- API: `http://localhost:4000`
- Tests: `pnpm --filter @trousseau/server run test`

</details>

<details>
<summary><strong>Building the Android APK Locally</strong></summary>

```bash
cd apps/mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

Output: `apps/mobile/android/app/build/outputs/apk/release/trousseau.apk`

</details>

---

## License

MIT
