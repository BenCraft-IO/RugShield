// RugShield web public config — NO secrets here. Edit before deploy.
// Fee account is a PUBLIC address only (never a private key / seed phrase).
window.RUGSHIELD_CONFIG = {
  // Disclosed platform swap fee in basis points (50 = 0.50%). Shown in UI before any swap.
  platformFeeBps: 50,
  // Jupiter platform-fee account (public Solana token account). Leave "" until created;
  // quote panel then labels fee as "not yet collecting".
  jupiterFeeAccount: "",
  // EVM (0x) quotes need an API key — must go through a backend proxy, never in browser code.
  evmQuoteBackendUrl: "", // e.g. "https://api.yourdomain.com/quote/0x"
  referralSharePct: 20,   // share of platform fee paid to referrer (disclosed)
  premiumPriceUsd: 9,     // planned premium tier, not yet sold
};
