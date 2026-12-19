# The Boss's Secret Letters — رسائل الباس السرية

An icebreaker game for the **BrainerX open doors on 20.12.2026** (our 1st anniversary in Constantine).
Each visitor scans a QR code, opens a sealed envelope from **The Boss** (our white cat) and gets a secret mission.
Organizers follow every visitor and mission live from the admin desk.

- Runs on the organizer's laptop over the local Wi-Fi. **No internet needed** (no CDNs, no external fonts or images).
- No database: everything is saved in `data.json` (atomic writes, one change at a time, so no two visitors ever get the same mission in a cycle).
- Arabic (default, RTL) and English (LTR) on every screen, remembered per phone.

---

## 1. Install (once, with internet)

You need **Node.js 18 or newer** (https://nodejs.org, "LTS"). Check with `node -v`.

```bash
cd boss-letters
npm install
```

After this the folder works fully offline. Copy the whole folder (including `node_modules`) to the event laptop if needed.

## 2. Set the admin password

The admin desk uses the `ADMIN_PASSWORD` environment variable. If you don't set it, the password is `change-me-brainerx` (the server prints a warning).

**macOS / Linux**
```bash
ADMIN_PASSWORD="your-strong-password" npm start
```

**Windows (PowerShell)**
```powershell
$env:ADMIN_PASSWORD="your-strong-password"; npm start
```

**Windows (Command Prompt)**
```cmd
set ADMIN_PASSWORD=your-strong-password && npm start
```

Optional variables: `PORT` (default `3000`), `HOST` (default `0.0.0.0`), `DATA_FILE` (default `./data.json`).

## 3. Start the server

```bash
npm start
```

The terminal prints the addresses, for example:

```
🐾  The Boss's Secret Letters is running
    This laptop:  http://localhost:3000
    Visitors:     http://192.168.1.20:3000      Admin: http://192.168.1.20:3000/admin
```

- Visitors: `http://<LOCAL_IP>:3000`
- Admin desk: `http://<LOCAL_IP>:3000/admin`

Stop with `Ctrl + C` (data is saved after every action, so stopping is always safe).

## 4. Find the laptop's local IP

The server and `npm run qr` print it for you. To check by hand:

- **Windows:** `ipconfig` → "Wireless LAN adapter Wi-Fi" → **IPv4 Address** (e.g. `192.168.1.20`)
- **macOS:** `ipconfig getifaddr en0` (or System Settings → Wi-Fi → Details → IP address)
- **Linux:** `hostname -I`

Use the address of the Wi-Fi adapter that the visitors' phones will join (usually `192.168.x.x` or `10.x.x.x`).

## 5. QR code for visitors

```bash
npm run qr                      # detects the IP, port 3000
npm run qr -- 192.168.1.20      # force an IP
npm run qr -- 192.168.1.20 8080 # force IP and port
```

It prints a scannable QR code in the terminal (package `qrcode-terminal`, works offline). For printed posters, take a screenshot of it, or type the printed URL into any QR generator before the event.

**Important:** visitors must be on the **same Wi-Fi** as the laptop. Some routers have "client/AP isolation" or "guest network" mode that blocks phones from reaching the laptop: turn it off, or use a router/hotspot you control. On Windows, the first `npm start` may show a firewall prompt: allow Node.js on **Private** networks, and make sure the Wi-Fi is set to "Private".

## 6. How the game works

**Visitor (`/`)**
1. Welcome: The Boss, the 3 rules, full name (max 60 characters) and an optional "I prefer a quiet mission".
2. The server assigns a random mission that nobody has had in this cycle (quiet visitors get only quiet missions). When all missions are used, a new cycle starts; the same mission is never given twice in a row.
3. The phone keeps a visitor ID, so refreshing or coming back gives the **same** letter. Names are not unique keys.
4. Sealed envelope → tap → the flap opens and the letter slides out: mission (typed like a letter), difficulty stamp (Quiet / Social / Bold), proof requirement, and "Don't tell anyone!".
5. The letter hides itself again (button, after 45 s, or when the phone is locked) behind "Show my mission again".
6. Proof: `answers` → N answer fields (drafts survive a refresh); `judge` → find a volunteer; `photo` → show the photo to a referee (photos are never uploaded).
7. "I finished my mission" (tap twice to confirm) → status *Says finished*, can't be sent twice.
8. "Swap my mission": once per visitor, needs an admin's approval.

**Admin (`/admin`)**
- Stat cards, live table (refreshes every 5 s; unchanged data costs a few bytes), search by name or #, filters by status, difficulty or swap requests.
- Row actions: Verify ⭐, Reject 😾, Caught 👀 (optional "guessed by" name), Approve / Deny swap.
- Winners: **Best Secret Agent** (verified and never caught, earliest first) and **Best Detective** (most "guessed by" entries, names matched case-insensitively).
- Export CSV (UTF-8 with BOM, opens correctly in Excel with Arabic).
- Reset event: type `RESET`. A backup `data.backup-<date>.json` is written first.

Statuses: 🐾 Letter received · ✉️ Says finished · ⭐ The Boss is pleased · 😾 The Boss is not pleased · 👀 Caught.

## 7. Editing missions

Missions live **only** in `missions.json` (no editor in the UI). Each entry:

```json
{ "id": 51, "text_ar": "…", "text_en": "…", "proofCount": 3, "proofType": "answers" }
```

- `proofType`: `answers` | `judge` | `photo`
- `proofCount`: 1–10 (number of answer fields for `answers`)
- Keep `id`s unique and never reuse an id for a different mission during the event.

Run `npm run check` to validate, then restart the server (and reload the admin page). The server refuses to start with an invalid `missions.json` and says what is wrong.

## 8. The Boss's photos

The Boss is our real cat, cut out from a photo of him: `public/img/boss-front.webp`, `boss-tilt.webp`, `boss-side.webp` (chest-up, white sticker outline, transparent background) and `boss-stamp.webp` (his face on the envelope stamp). The SVG party hat is drawn on top in code. The app picks the pose by mood: front for welcome and "go on", head tilt for the sealed envelope, the reveal and "caught", side glance while checking a letter, a rejection or a swap.

To use other photos, replace those files with the same names (transparent WebP, about 230×300 px, head near the top so the hat sits right). They are served by the laptop, so it all still works offline.

## 9. Data, backups and safety

- Stored per visitor: name, mission, status, typed answers, timestamps (plus the swap and "guessed by" fields). Nothing else; no photos.
- `data.json` is written atomically (temp file → rename), so a crash or power cut never leaves a half-written file.
- If `data.json` is unreadable at start, it is copied to `data.corrupt-<date>.json` and the game starts clean instead of crashing.
- Admin sessions are kept in memory: after a server restart, admins log in again.
- Registration is rate-limited (10 per minute per device/IP), login to 8 per minute.

## 10. Files

```
boss-letters/
├── server.js            Express server + API
├── missions.json        50 missions (Arabic + English)
├── data.json            live game data (created/updated automatically)
├── package.json
├── scripts/qr.js        prints the QR code for http://<LOCAL_IP>:3000
├── scripts/check.js     validates missions.json and data.json
└── public/
    ├── index.html       visitor app
    ├── admin.html       admin desk
    ├── css/style.css    theme (system fonts, inline SVG/CSS graphics)
    ├── img/             The Boss's photos (front, tilt, side poses + envelope stamp), cut out from our own picture
    └── js/
        ├── i18n.js      all UI text, Arabic + English (incl. The Boss's lines)
        ├── common.js    language, API helper, The Boss's photo + party hat, SVG drawings (seal, stamps, paws, bunting, confetti)
        ├── core.js      game rules (shared, no I/O)
        ├── visitor.js
        └── admin.js
```

API: `POST /api/register`, `GET /api/me`, `POST /api/complete`, `POST /api/swap`, `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/visitors`, `POST /api/admin/status`, `POST /api/admin/swap`, `GET /api/admin/export.csv`, `POST /api/admin/reset`. Visitor calls identify the phone with the `X-Visitor-Id` header.

## 11. Pre-event checklist

- [ ] `npm install` done, and `npm start` works **with Wi-Fi internet turned off**.
- [ ] `ADMIN_PASSWORD` set to something only the organizers know.
- [ ] Laptop sleep / auto-lock **disabled**; laptop **plugged in and charging** the whole day.
- [ ] Router: same Wi-Fi for everyone, client isolation off; Windows firewall allows Node.js on Private networks.
- [ ] Test with **5–10 phones** (Android + iPhone) on the event Wi-Fi: register, open envelope, refresh, finish, swap, and approve from `/admin`.
- [ ] Try both languages on a phone and on the admin desk.
- [ ] QR code printed (and the plain URL written under it).
- [ ] Volunteers/referees know the admin URL and password and the status buttons.
- [ ] Do a full test round, export the CSV, open it in Excel (Arabic must show correctly), then **Reset event** before doors open.
- [ ] During the event, copy `data.json` to a USB stick every hour or so; export the CSV at the end.
