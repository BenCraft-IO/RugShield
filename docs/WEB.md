# RugShield Web DEX Terminal

Static, deployable web terminal in `web/` — no build step, no secrets in browser code.
Original design (BullX / Pump.fun / Neo style layout inspiration only, no copied assets/branding).
Telegram bot + Mini App remain; web is the extra surface for discovery and fee revenue.

## Run / deploy
```bash
cd web && python3 -m http.server 8080   # local preview
node --test web/tests/logic.test.js     # pure-logic tests (from repo root)
```
Deploy the `web/` folder to any static host (GitHub Pages, Cloudflare Pages, Netlify, Vercel static).
Set public values in `web/config.js` before deploy — public addresses/URLs only, never keys.

## Features (now)
- Trending / New / Gainers discovery + search / paste-contract, via verified DexScreener public API
  (`token-boosts/top`, `token-profiles/latest`, `tokens/v1`, `token-pairs/v1`, `latest/dex/search`).
- Multi-chain filter: Solana, BNB Chain, Ethereum, Base, TON.
- Token detail: price, liquidity, volume, mcap/FDV, pair age, txns, socials/website,
  DexScreener chart embed (source labelled), heuristic rug score with checks/warnings.
- Paper buy/sell portfolio (localStorage, $10,000 start), Trading history, Open Orders
  (limit buy, TP, SL), price alerts, watchlist, Refresh + 60s auto-check of orders/alerts.
- Swap quote panel: Jupiter quote for Solana with `platformFeeBps` from config (read-only quote).
  EVM 0x quotes need an API key → backend proxy only (`evmQuoteBackendUrl`), never browser-embedded.
  TON quotes need STON.fi/Omniston backend adapter.
- Wallet connect UI is external-signing placeholder only. No seed/private key entry, ever.
  Live signing disabled until backend + isolated signer audit.

## Fee revenue model (disclosed, no hidden fees)
1. **Swap platform fee** — default 50 bps (0.50%), configurable in `web/config.js`, shown before
   any swap. Solana: Jupiter `platformFeeBps` + platform fee account (public address in config;
   leave empty until created, UI then says "not yet collecting"). EVM/TON: fee taken in the
   backend-built transaction / router fee parameter, same disclosed bps.
2. **Referral** — referrer earns a disclosed share of the platform fee (default 20% of fee),
   tracked server-side once accounts exist; never paid from user principal beyond the disclosed fee.
3. **Premium** — planned flat subscription (alerts, advanced filters, Wallet Intelligence),
   sold via Telegram Stars in Mini App / payment provider on web. Not yet sold.
4. Fee calculator in the terminal projects revenue from daily volume × bps, minus referral share.
   Example: $50K/day × 0.50% = $250/day ≈ $7,500/30d gross, $6,000 net after 20% referral share.
   Projection only — real revenue depends on real volume; no profit promises to users.

Rules: fee always disclosed pre-swap, no paid token calls/promotion without disclosure,
no wash/self-referral, paper fees are simulated and labelled.

## Blockers before live money
- Jupiter platform fee account creation + current Jupiter API key/rate-limit terms.
- Backend proxy for 0x (EVM) and STON.fi/Omniston (TON) quotes; RPC keys server-side.
- External wallet signing integration (Phantom/Solflare, EVM wallets, TON Connect) + tx simulation,
  approval binding, isolated signer audit, tiny live test.
- Accounts/referral ledger server-side (localStorage paper state is per-browser only).
- Legal/tax review for fee collection and premium sales in operating jurisdictions.
