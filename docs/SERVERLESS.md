# RugShield on Telegram Serverless (paper only)

Official docs: https://core.telegram.org/bots/serverless
Structure per docs: `tgcloud/{handlers,endpoints,tasks,lib,schema.js}`, project-root
`tgcloud.jsonc` + `package.json`, Mini App build output in `dist/` (source `miniapp/`).
Paper mode only: no private keys, seeds, signing, or live trades anywhere in this code.
Market data: verified public DexScreener API (read-only, no key).

## Deploy steps (needs Ben + BotFather)
1. Create/open the RugShield bot in @BotFather → Serverless → turn ON.
   (Check the Serverless entry exists for the account; rollout may be gated.)
2. BotFather → bot → Serverless → CLI Access → Access token. This is a separate
   CLI token (`app<id>:<secret>`), not the bot API token. Never commit/share it.
3. In this repo root: `npm install` (installs pinned @tgcloud/cli), then
   `npx tgcloud login` and paste the CLI token when prompted (stored in `.tgcloud/`, git-ignored).
4. `npm run build` then `npx tgcloud push` — deploys bot modules + Mini App,
   prints the Mini App URL `https://app<app_id>.tgcloud.ai/`.
5. `npx tgcloud migrate` — review + confirm creating SQLite tables.
6. In @BotFather set the bot's Mini App / menu button URL to the printed tgcloud.ai URL.
7. Test: /start, paste a token address, paper buy/sell, /trading, /orders, /refresh, /kill.
   Optional pre-deploy check: `npx tgcloud run handlers/message '{chat:{id:1},from:{id:1},text:"/start"}'`

## Local tests
`npm run test:serverless` (pure paper logic, node:test, no SDK needed).

## Limits / blockers
- No npm packages/filesystem at runtime; only `sdk` + project modules (per docs).
- Alerts/limit fills run on a 5-minute schedule task, not real-time.
- Live trading / burner wallet signing must stay OUTSIDE Serverless in an isolated signer service.
- Pricing/quotas for Serverless not published in docs; verify in BotFather before scaling.
