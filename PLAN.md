# RugShield plan
Goal: maximize expected profit under hard loss caps. No guarantee; most memecoins fail.
Principles: LLM finds/explains, deterministic code decides, human/policy wallet executes. Filter → vet hard (liquidity, holders, authorities, LP, sellability, impersonation) → small size → staged exits. Trend/narrative is one signal. Fee/slippage/trade caps; paper first; journal + weekly scorecard; strategy tournament in paper; core/satellite sizing; no-trade is a position.
## Phases
1. v0.1 (this): paper engine, quote stub, orders/alerts/refresh, spec, tests.
2. Data adapters: DexScreener/RugCheck/Jupiter/RPC (Solana), Pancake/BSC, Uniswap/Base, STON.fi/TON; cache, stale-data rejection, snapshots.
3. Telegram paper bot: /scan /trending /paper /positions /orders /refresh /kill; workers for alerts/limit/TP/SL/copy signals.
4. Paper arena/replay, calibrated scoring, 30-50+ decisions before live discussion.
5. Human-approved execution: unsigned intent/deep link, confirm card, user signs.
6. Optional capped autonomous: policy wallet, server caps, allowlist, kill switch, KMS/HSM, audit, security review.
Non-goals: pump-and-dump, wash, front-running, self-referral, impersonation coins, leverage default, influencer auto-buy, profit guarantees.
