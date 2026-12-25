# RugShield 🛡️ DEX Trade

Paper-first DEX trading bot/agent project: instant buy/sell UX, rugpull hard gates, Trading/Open Orders lists, Refresh, price alerts — Solana, BSC, Base, TON/GRAM.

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
Python 3.10+, stdlib only. **No signing code, no private keys, ever.** See [SECURITY.md](SECURITY.md), [DISCLAIMER.md](DISCLAIMER.md).

## Status
v0.1 skeleton: paper DEX engine (quote stub, instant paper buy/sell, positions, limit/DCA/TP/SL orders, alerts, refresh snapshot), bot spec, admin setup guide. Live data adapters + Telegram bot are next (see PLAN.md).
