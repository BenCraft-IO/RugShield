# Verified public APIs

Only verified/official or widely documented public endpoints. Respect rate limits; production should use own RPC/API keys.

- DexScreener: https://api.dexscreener.com (no key; pairs/search/token endpoints, rate limited)
- Jupiter: https://quote-api.jup.ag/v6 (quote/swap; check current Jupiter docs/rate limits, API key may be required for production)
- Solana RPC: https://api.mainnet-beta.solana.com
- BSC RPC: https://bsc-dataseed.bnbchain.org
- Base RPC: https://mainnet.base.org
- Ethereum: no official public RPC; use own provider key. PublicNode is third-party, not official.
- TON Center: https://toncenter.com/api/v2/jsonRPC (API key recommended)
- 0x: https://api.0x.org (API key required)
- STON.fi: https://api.ston.fi (verify current docs before live)

Paper mode uses simulated balances/fills and may read live prices; no real transaction is signed or sent.
