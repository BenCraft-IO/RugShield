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

## Features (premium terminal)
Design: dark emerald/near-black, neon-green accent, Space Grotesk headings, Inter body,
JetBrains Mono financial data. Original implementation; Padre Trenches / pump.fun / jup.ag
used only as layout inspiration (trenches columns, quick-buy presets, swap card), no copied assets.
Jupiter-inspired original UI: near-black blue-green, slate-teal cards, electric-lime CTA/active only,
top navigation (Swap/Bridge/Trenches/Portfolio/Scanner…), centered rounded swap card with
Market/Limit/DCA segmented control, Selling/Buying panels (token chip left, large amount right),
circular flip, Ultra/Manual settings sheet, Ctrl/Cmd-K command search; mobile bottom nav
(Swap/Trenches/Bridge/Portfolio/More) + token Buy/Sell bottom bar. Padre/pump.fun trenches:
Pulse pills, New/Trending/Soon/Migrated dense ranked rows, paper quick buy $25 / sell 50%.

Sections, all functional with live DexScreener data or labeled Demo/Paper/Preview/Coming Soon:
- **Overview** — paper portfolio/PnL/positions/orders, quick actions, demo Smart Money,
  security alerts, Trenches columns (New / Trending / Gainers).
- **Swap (centered card, default view)** — network selector, token-selector pills (SOL/USDC/USDT,
  BNB, ETH, TON + selected token), flip, amount, estimated/min received, disclosed fee, route,
  slippage; Solana live Jupiter quote read-only (platformFeeBps only if fee account set);
  EVM/TON backend-quote preview. Paper swap recorded, never broadcast.
- **Bridge** — source/destination network+token+amount, flip, route comparison (intent/canonical/
  aggregator preview), fee/ETA/min received, full state list incl. refund/reconciliation.
  Preview/paper only, no fake completion; live needs provider + recovery monitoring + signer audit.
- **Trenches** — New/Trending/Soon/Migrated buckets from live DexScreener, quick paper buy/sell.
- **Portfolio** — allocation bar + % breakdown, holdings, cost basis, realized/unrealized PnL.
- **Trade** — search/paste contract, DexScreener chart embed, stats, buy/sell presets +
  custom amount, slippage, priority-fee preview, route comparison by net output, estimated/min
  received, impact, disclosed fee, paper simulation receipt with confirmation. No broadcast.
- **Security Scanner** — risk category (Low observed / Caution / High / Critical / Unknown),
  evidence table with source + verified-vs-unknown, confidence, scan timestamp. Never "safe".
  Ownership/holders/lock/tax checks labeled Unknown until chain/indexer backend connects.
- **Wallet Intelligence** — manual public-wallet watchlist (validated, persisted); Smart Money /
  whale / early-buyer rows are labeled demo fixtures; discovery/clusters = Preview (indexer needed).
- **My Burner Wallet** — create/import/restore = Coming Soon (isolated audited recovery interface
  only, never seed/private-key entry in web or Telegram chat); watch-only public address save/copy;
  per-network connection status (selector ≠ connected).
- **Portfolio / Orders / Alerts / History** — persistent localStorage paper state (v2, migrates v1),
  allocation, cost basis, realized/unrealized PnL, limit/TP/SL orders, price alerts + notification
  preferences, paper receipts. No fabricated on-chain transactions.
- **Settings** — trading defaults, Telegram auth preview (server-side initData verification),
  protected admin demo gate (fee config/projection/provider health moved out of trader dashboard).
- Accessibility: labels, focus rings, keyboard Escape, contrast, skeletons, empty/error states,
  confirmation dialogs, no mobile horizontal overflow.
- Live mode locked: backend + isolated signer + backup verification + audit required;
  no frontend-only live toggle. EVM 0x / TON quotes need backend proxy (keys never in browser).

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
