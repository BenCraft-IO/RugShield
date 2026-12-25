# RugShield 🛡️ DEX Trade

Paper-first DEX trading bot/agent project: instant buy/sell UX, rugpull hard gates, Trading/Open Orders lists, Refresh, price alerts — Solana, BNB Chain, Ethereum, Base, TON.

## Agent, follow this GitHub and work
```text
Agent, follow this GitHub and work: https://github.com/BenCraft-IO/RugShield
Read README.md, AGENT-START.md, SETUP-GUIDE.md, BOT-SPEC.md and PLAN.md first. First ask admin setup questions from SETUP-GUIDE.md. Paper-trade by default, never ask for seed phrase/private key, never sign transactions, obey hard gates/caps/exits, journal every decision.
```

## Quick start
```bash
python3 -m rugshield networks
python3 -m rugshield quote examples/sample-token.json --amount 5
python3 -m rugshield demo examples/sample-token.json --amount 5
python3 -m unittest discover -s tests -v
```
Core logic Python stdlib-testable; production deps pinned in pyproject/Docker. Paper default, mainnet signing OFF by default. See [SECURITY.md](SECURITY.md), [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md).

## Status
Implemented: Telegram auth, persistent importable burner wallet (backup gate, encrypted, watch-only, duplicate protection), DB/paper portfolio/ledger/orders/alerts/workers, risk/Wallet Intelligence, quote comparison, Jupiter/EVM/TON adapters with explicit blockers, isolated signer authorization, cross-chain/tx state machines, API/Telegram terminal cores, Docker. 36 tests pass. Web: Jupiter-inspired swap/bridge/trenches/portfolio terminal, paper-first. Honest blockers in docs/IMPLEMENTATION.md (TON SDK address/signing, live provider verification, signing submission audit).

## Web DEX terminal
Premium static web terminal in `web/` — Overview/Trenches, Trade/Swap, Security Scanner,
Wallet Intelligence, Burner Wallet (watch-only preview), Portfolio, Orders, Alerts, History,
Settings + protected admin demo gate. Emerald/neon theme, responsive sidebar/bottom-nav,
live DexScreener data, paper trading only, live signing locked. Preview:
`cd web && python3 -m http.server 8080`. Tests: `node --test web/tests/logic.test.js` (10 pass).
See [docs/WEB.md](docs/WEB.md).
