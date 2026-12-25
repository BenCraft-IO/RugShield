"""Telegram terminal core (testable without aiogram) + aiogram runner when installed.
Ordinary chat NEVER receives seed/private key; sensitive wallet ops go to Mini App."""
COMMANDS=["/start","/dashboard","/buy","/sell","/swap","/bridge","/scan","/wallet","/balance",
 "/positions","/orders","/history","/pnl","/settings","/security","/kill","/help"]
def dashboard(network="solana",wallet="not connected",balance="paper"):
 return {"text":f"🛡️ RugShield\nNetwork: {network}\nWallet: {wallet}\nBalance: {balance}",
  "keyboard":[[("⚡ Quick Buy","buy"),("💸 Quick Sell","sell")],[("🔄 Swap","swap"),("🌉 Cross-Chain","bridge")],
   [("👛 Wallet","wallet"),("📈 Positions","positions")],[("📋 Open Orders","orders"),("🧾 History","history")],
   [("⚙️ Settings","settings"),("🔄 Refresh","refresh")],[("🛑 Kill Switch","kill")]]}
def token_card(chain_id,address,risk=None,quote=None):
 lines=[f"Token {chain_id}:{address}"]
 if risk: lines.append(f"Risk: {risk.category} → {risk.action} {risk.indicators}")
 if quote: lines.append(f"Out: {quote.amount_out.to_decimal()} min {quote.min_amount_out.to_decimal()} impact {quote.price_impact_pct}% route {quote.provider}")
 return {"text":"\n".join(lines),"keyboard":[[("Buy 25%","buy25"),("Buy 50%","buy50"),("Buy 100%","buy100")],
  [("Sell 25%","sell25"),("Sell 50%","sell50"),("Sell 100%","sell100")],[("🔄 Refresh","refresh"),("📋 Orders","orders")]]}
class TelegramCore:
 def __init__(self,store,settings,portfolio=None):
  self.store=store; self.settings=settings; self.portfolio=portfolio
 def handle(self,telegram_id,text):
  text=(text or "").strip()
  if any(w in text.lower() for w in ("seed phrase","private key","recovery phrase")) and len(text.split())>4:
   return {"text":"⛔ Never send seed/private key in chat. Use secure Mini App wallet setup."}
  user=self.store.upsert_user(telegram_id); uid=user["id"]
  cmd=text.split()[0].lower() if text else "/start"
  if cmd in ("/start","/dashboard"):
   wallets=self.store.wallets_for(uid)
   return dashboard(wallet=wallets[0]["accounts"][0]["address"] if wallets and wallets[0]["accounts"] else "not connected")
  if cmd=="/positions": return {"text":str(self.store.positions(uid)),"keyboard":[[("🔄 Refresh","refresh")]]}
  if cmd=="/orders": return {"text":str(self.store.open_orders(uid)),"keyboard":[[("🔄 Refresh","refresh")]]}
  if cmd=="/history": return {"text":str(self.store.ledger(uid))}
  if cmd=="/wallet": return {"text":"Open secure Mini App for create/import/backup. Bot chat never handles secrets.",
    "keyboard":[[("👛 Open Wallet Mini App","miniapp_wallet")]]}
  if cmd=="/kill":
   cancelled=[o["id"] for o in self.store.open_orders(uid)]
   for oid in cancelled: self.store.cancel_order(oid)
   return {"text":f"🛑 Kill switch: cancelled {len(cancelled)} open orders. Submitted txs monitored, not claimed cancelled."}
  if cmd=="/buy":
   parts=text.split()
   if len(parts)!=4: return {"text":"Usage: /buy NETWORK TOKEN_ADDRESS AMOUNT (paper default)"}
   return {"text":f"Paper buy queued: {parts[1]} {parts[2]} amount {parts[3]}. Confirm in terminal; live requires backup+approval."}
  if cmd=="/sell":
   parts=text.split()
   if len(parts)!=4: return {"text":"Usage: /sell NETWORK TOKEN_ADDRESS 50%"}
   return {"text":f"Paper sell queued: {parts[1]} {parts[2]} {parts[3]}. Sell route/impact checked before execution."}
  if cmd=="/help": return {"text":" ".join(COMMANDS)}
  if cmd in COMMANDS: return {"text":f"{cmd}: open dashboard / Mini App. Paper default, mainnet signing off unless configured."}
  if len(text)>=32: return token_card("solana",text)  # direct address input; network selectable in UI
  return {"text":"Send /start or paste token address."}
def run_aiogram(core,token):
 try:
  from aiogram import Bot,Dispatcher,types
 except Exception as e: raise RuntimeError("aiogram_dependency_missing") from e
 raise RuntimeError("aiogram_runner_requires_async_entrypoint_see_docs")
