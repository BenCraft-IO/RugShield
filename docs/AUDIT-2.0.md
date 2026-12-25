# RugShield 2.0 Phase 0 audit (2026-12-25)

## Current architecture
Single Python stdlib package `rugshield/` (engine 166 lines, CLI 24), tests 48 lines/15 tests passing, docs/spec/config/example. No Telegram bot, API, DB, Redis, adapters, wallet/signer, Docker, migrations, TypeScript.

## Existing functionality
Paper only: networks solana/bsc/base/ton registry, deterministic quote stub, rug gates, caps/kill switch, instant paper buy/sell, positions, limit/DCA/TP/SL/trailing order records, alerts, refresh snapshot, journal, CLI quote/demo.

## Gaps vs 2.0 spec
- Ethereum network missing; GRAM/TON present.
- Float money math violates spec: migrate to integer base units + Decimal valuations.
- Quote stub is fake data: keep only labeled paper/simulation, never production.
- No provider adapters (Jupiter/0x/STON.fi/Omniston), RPC, simulation, signing, confirmation, cross-chain.
- No persistence/idempotency/nonce/workers; in-memory only, restart loses state/duplicates risk.
- Token identity partly symbol-keyed in alerts/refresh: migrate CHAIN_ID+ADDRESS everywhere.
- No auth/access control, approvals bound to tx params, encrypted wallet, isolated signer.
- Tests: unit paper only; no integration/security/simulation/provider tests.

## Security assessment
Good: no keys/signing/secrets, paper default, hard gates/caps, kill switch. Risk if extended naively: float accounting, symbol identity, stub quotes, in-memory orders. Mainnet signing stays OFF until Phase 5/7 gates.

## Migration plan (preserve working paper engine)
Phase 1 foundation beside existing package: monorepo dirs apps/telegram+api, engine/, adapters/, services/, workers/, database/, shared/, tests/, infrastructure/, docs/; config/.env.example, Docker compose (Postgres/Redis), shared schemas (Decimal/int amounts, chain+address identity), DB models+migrations, paper trading persisted, Telegram dashboard skeleton, health checks. Keep `rugshield/` as legacy paper core, wrap/migrate logic with tests, no destructive rewrite.
Phase 2 Solana/Jupiter, 3 EVM BSC/ETH/Base, 4 TON, 5 risk/signer/approvals, 6 advanced/cross-chain, 7 production.

## Phase 1 checklist
- [ ] Structure + pyproject pinned deps (aiogram, FastAPI, SQLAlchemy/Alembic, Redis, pytest)
- [ ] Config validation, structured logging, .env.example, docker-compose
- [ ] Shared schemas: Network, TokenId(chain,address), Money(int base units), Quote, Order, Tx states
- [ ] Postgres models/migrations + Redis queue/worker skeleton, idempotency keys
- [ ] Paper portfolio persisted, ledger, positions/orders/alerts/refresh
- [ ] Telegram /start dashboard + commands paper mode, admin allowlist
- [ ] API health/paper endpoints
- [ ] Unit/integration/security/simulation tests, CI-ready test command
- [ ] Docs + honest limitations report + commit hash

Status: awaiting admin approval before Phase 1 destructive/structural changes.
