# Vannael RCH — Reze engine integration

- The website brand and existing auth/database/quota/redeem/admin flows remain Vannael RCH.
- The reaction request now uses the same Reze MD endpoint and fallback credential as the migrated Vannael4u bot.
- Provider requests are made server-side only. The credential is not sent to the browser.
- One or multiple emoji reactions are accepted, matching the bot's emoji extraction behavior.
- The shop UI, checkout flow, shop API route, and shop admin panel were removed.
- Existing database tables from older deployments are not dropped; no user/account/reaction/redeem data is deleted.

Validation performed:
- `node --check` passed for all JavaScript files.
- HTML structure parsed; no duplicate element IDs.
- ZIP integrity checked after packaging.

External provider availability and live WhatsApp delivery still require deployment-time testing.
