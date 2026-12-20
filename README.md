# The Boss's Secret Letters — رسائل المدير السرية

An icebreaker game for the **BrainerX open doors on 20.12.2026** (our 1st anniversary in Constantine).
Each visitor scans a QR code, opens a sealed envelope from **The Boss** (our white cat), gets a secret mission and types the answers in the spaces under the letter.

This is a **visitor-only** app: there is no admin desk, no password and no dashboard.

- Runs on the organizer's laptop over the local Wi-Fi. **No internet needed** (no CDNs, no external fonts or images).
- No database: everything is saved in `data.json` (atomic writes, one change at a time, so no two visitors ever get the same mission in a cycle).
- Arabic (default, RTL) and English (LTR) on every screen, remembered per phone.

## 1. Install (once, with internet)

You need **Node.js 18 or newer** (https://nodejs.org, "LTS"). Check with `node -v`.

```bash
cd boss-letters
npm install
```

## 2. Start

```bash
npm start
```

The terminal prints the addresses, for example `Visitors: http://192.168.1.20:3000`. Optional variables: `PORT` (default `3000`), `HOST` (default `0.0.0.0`), `DATA_FILE` (default `./data.json`). Stop with `Ctrl + C` (data is saved after every action).

## 3. QR code

```bash
npm run qr                      # detects the IP, port 3000
npm run qr -- 192.168.1.20      # force an IP
```

Visitors must be on the **same Wi-Fi** as the laptop (turn off router "client isolation"; on Windows allow Node.js on **Private** networks).

## 4. How the game works (visitor)

1. Welcome: The Boss, the 3 rules, full name.
2. The server gives a random mission that nobody has had in this cycle. When all missions are used, a new cycle starts; never the same mission twice in a row.
3. The phone remembers the visitor, so refreshing gives the **same** letter.
4. Sealed envelope → tap → the letter slides out (typed like a letter).
5. The letter hides itself (button, after 45 s, or when the phone is locked) behind "Show my mission again".
6. **Answer spaces:** under the letter there is one space per answer the mission asks for (drafts survive a refresh).
7. "I finished my mission" (tap twice to confirm) sends the answers. The visitor then sees a thank-you card with their answers.
8. "Swap my mission": once per visitor, before sending answers. The new letter arrives right away.

## 5. Editing missions

Missions live **only** in `missions.json`:

```json
{ "id": 51, "text_ar": "…", "text_en": "…", "proofCount": 3 }
```

- `proofCount` (1–10) = how many answer spaces the visitor gets.
- Keep `id`s unique. Run `npm run check` to validate, then restart.

## 6. Reading the answers

Visitors' names, missions and answers are stored in `data.json`. Copy it to a USB stick during the event. To start fresh, stop the server and delete `data.json` (or replace it with the empty file from this repo).

## 7. Files

```
boss-letters/
├── server.js            Express server + visitor API
├── missions.json        50 missions (Arabic + English)
├── data.json            live game data
├── scripts/qr.js        prints the QR code
├── scripts/check.js     validates missions.json and data.json
└── public/
    ├── index.html       the visitor app
    ├── css/style.css
    ├── img/             The Boss's photos
    └── js/ i18n.js · common.js · core.js · visitor.js
```

API: `POST /api/register`, `GET /api/me`, `POST /api/complete`, `POST /api/swap` (the phone is identified by the `X-Visitor-Id` header).
