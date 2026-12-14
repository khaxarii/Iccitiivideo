# Video Iccitii Telegram Mini App

A starter project with:
- Telegram Mini App authentication using server-side `initData` validation.
- Public video gallery.
- Uploads by signed-in Telegram users; new uploads appear immediately.
- Admin-only delete controls.
- Admin Telegram ID configured as `2095737635`.

## Important security notes
- The BotFather token shown in the screenshot must be revoked. Create a replacement token and keep it only in `.env`.
- Never paste your bot token into chat, frontend JavaScript, or a public repository.
- This starter stores videos on the server's local disk. For production, use private object storage, backups, malware scanning, rate limits, and moderation/reporting.
- Upload only content you own or have permission to distribute. Do not use this app to collect Telegram OTPs, passwords, or other users' login credentials.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Put your NEW BotFather token in `BOT_TOKEN`.
4. Keep `ADMIN_IDS=2095737635`.
5. Run `npm install` then `npm start`.
6. Deploy behind HTTPS. Telegram Mini Apps require HTTPS.
7. In BotFather, configure the bot's menu button / Mini App URL to your deployed HTTPS URL.

The local server alone does not create a public URL. You must deploy it to a host that supports Node.js and persistent storage, or adapt it to object storage before production.
