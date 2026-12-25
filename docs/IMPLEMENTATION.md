# RugShield implementation status

## Implemented + tested (36 tests)
- Legacy paper engine preserved (`rugshield/`).
- Shared schemas: 5 networks incl Ethereum, TokenId(chain,address), Money int base units/Decimal, Tx/CrossChain states.
- Config/policy/logging with secret redaction; paper default, mainnet signing OFF default.
- Wallet crypto vectors: Keccak, EVM address, ed25519 RFC8032, BIP39 codec, BIP32/SLIP-0010, authenticated encryption tamper test.
- Persistent burner wallet: create, encrypted persistence, backup selected-word gate, import phrase/private-key/encrypted-backup/watch-only, duplicate protection, wrong-phrase rejection, restored address verification (Solana/EVM).
- Telegram Mini App initData HMAC+freshness, sessions expiry/revocation, account-wallet association, returning user load.
- SQLite persistence: users/sessions/wallets/accounts/settings/positions/orders/ledger/alerts/idempotency/jobs/tx/approvals/cross-chain/audit. Postgres migration SQL provided.
- Paper portfolio persisted, ledger, alerts, Trading/Open Orders refresh, idempotent buy/jobs, worker.
- Risk engine hard veto + Wallet Intelligence concentration/PnL/fees.
- Quote comparison net-of-fees/gas, expiry/policy filtering, split comparison.
- Adapters: Jupiter quote/swap-build/RPC simulate/status/balance; EVM 0x quote/build + RPC allowance/gas/nonce/balance/receipt/simulate (BSC/ETH/Base); TON STON.fi quote attempt.
- Isolated signer authorization: backup gate, policy caps, approval bound to params hash, replay protection, kill switch cancels orders.
- Tx lifecycle + cross-chain state machines, no blind retry ambiguous.
- API core handler + FastAPI factory; Telegram terminal core dashboard/commands/token card/kill, secret-in-chat rejection.
- Docker/compose/pyproject/.env.example pinned production deps.

## Honest blockers / incomplete
- TON wallet contract address derivation + tx build/sign: needs TON SDK wallet-version implementation. Currently explicit blocker status, address null, never faked.
- BIP39 production wordlist requires installing pinned `mnemonic` (tests inject wordlist). Docker installs it.
- Live provider calls not verified in this environment (no API keys/RPC/funds): Jupiter/0x/STON.fi code paths raise AdapterUnavailable on failure, never fake.
- Actual transaction signing/submission not enabled: signer authorizes and releases seed to isolated service only when manual/policy_auto + mainnet flag + KEK + backup + approval; chain-specific signing/submission must be audited before enabling.
- aiogram/FastAPI/SQLAlchemy/Redis production runtime requires installing pinned deps (Dockerfile does); core logic stdlib-tested.
- Cross-chain provider integration not connected: state machine/recovery implemented, provider adapter must be configured/tested before enabling.
- Postgres runtime uses migration SQL; local/dev persistence is SQLite Store with same table concepts.

## Run
```bash
python3 -m unittest discover -s tests -v
python3 -m rugshield demo examples/sample-token.json --amount 5
docker compose up --build   # requires .env from .env.example
```
