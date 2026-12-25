# Admin setup guide
When an admin prompts the agent to work, agent MUST ask in one short message, wait for answers, save local config (never secrets):
1. Mode? Paper / Suggest / Human-approved live (default Paper)
2. Budget USD? Max per trade USD/%?
3. Max daily loss? Max trades/day? Max open positions?
4. Networks? Solana / BSC / Base / TON-GRAM (default Solana)
5. Risk style? Safe / Balanced / Degen (gates stay hard)
6. Min liquidity/holders, max top-10 %? Coin age/mcap range?
7. Exits? Default stop -35%, TP +50/+150/+400%, trailing -30%, 24h max
8. Alerts? Price drop -10/-20/-35%, price up, liquidity drop; where/how often?
9. Slippage/priority fee/MEV settings? Confirm trades on/off?
10. Kill-switch owner + stop word?
Never ask seed phrase, private key, password, OTP. "default" = config.example.json, $100 paper. Agent replies setup summary + caps before scanning.
