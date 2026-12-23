# Vannael RCH — Vercel Edition

Vannael RCH keeps its existing account, database, quota, redeem and admin system while using the same Reze MD React Channel provider flow as the Vannael4u WhatsApp bot.

## Features
- Register and login.
- Standard users: 5 successful reactions per day.
- Admin: unlimited reactions.
- Quota is deducted only after the provider confirms success.
- User reaction history.
- Admin user management and redeem-code management.
- Multiple emoji reactions supported.
- No shop or purchase flow.
- Provider credential stays on the server and is never sent to the browser.

## Deploy to Vercel
1. Upload this folder to a Git repository and import it into Vercel.
2. Connect Neon/Vercel Postgres and ensure `POSTGRES_URL` is available.
3. Set these environment variables:
   - `JWT_SECRET` — random secret, at least 32 characters.
   - `ADMIN_USERNAME` — first admin username.
   - `ADMIN_PASSWORD` — first admin password.
4. Deploy and open the Vercel URL.

## Local
```bash
npm install
npx vercel dev
```

## RCH provider
The website uses the same provider endpoint and server-side fallback credential as the migrated Vannael4u bot:

`https://api.izzxd.my.id/api/whatsapp/reactch`

The external provider must remain online and accept the credential for real reactions to succeed. Local syntax checks cannot guarantee third-party uptime.
