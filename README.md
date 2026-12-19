# Vannael RCH — Vercel Edition

## Features
- Register/login.
- Standard users: 5 successful reactions per day.
- Admin: unlimited.
- Quota decrements only after API success.
- User history and admin controls.
- Built-in RCH API fallback copied from the same mechanism as the migrated bot; no RCH API key field is required.
- API key remains server-side.
- Animated, responsive minimalist interface.

## Deploy to Vercel
1. Upload this folder to a Git repository and import it into Vercel (or deploy with Vercel CLI).
2. Add a Postgres database integration in Vercel (Neon/Vercel Postgres compatible), then make sure `POSTGRES_URL` is available to the deployment.
3. Add environment variables:
   - `JWT_SECRET` — random secret, minimum 32 characters.
   - `ADMIN_USERNAME` — first admin username.
   - `ADMIN_PASSWORD` — first admin password (8+ chars recommended).
4. Deploy. No `RCH_API_KEY` is required; the server uses the built-in fallback from the bot.
5. Open the deployment URL and register a normal account.

## Local
`npm install`
`npx vercel dev`

## Important
- API endpoint and query format match the migrated bot: GET `/api/whatsapp/reactch?url=...&reaction=...&apikey=...`.
- Built-in provider credential is copied from the supplied bot source. Provider may rotate/revoke it or change service behavior; no code can guarantee the provider remains online.
- A Postgres database is required for persistent users, quota and history on Vercel. Serverless filesystem storage is not persistent.
- Admin is provisioned from ENV during API initialization. Keep `ADMIN_PASSWORD` private.
