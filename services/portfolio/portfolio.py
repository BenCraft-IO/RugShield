"""Persisted paper portfolio + ledger. Paper fills labeled simulated with assumptions."""
from decimal import Decimal
from shared.schemas.core import Order,TokenId,Money
class PaperPortfolio:
 def __init__(self,store,fee_pct=Decimal("1"),slippage_pct=Decimal("2")):
  self.store=store; self.fee_pct=fee_pct; self.slippage_pct=slippage_pct
 def buy(self,user_id,chain_id,address,amount_usd,price_usd,decimals=6,idempotency_key=None):
  def _do():
   amt=Decimal(str(amount_usd)); price=Decimal(str(price_usd))
   if amt<=0 or price<=0: raise ValueError("bad_amount_or_price")
   fee=amt*self.fee_pct/100; net=amt-fee; eff=price*(1+self.slippage_pct/100)
   qty=int((net/eff)*(Decimal(10)**decimals))
   pid=self.store.add_position(user_id,chain_id,address,qty,decimals,str(amt),str(eff))
   self.store.add_ledger(user_id,"BUY_PAPER",chain_id,address,qty,str(fee),"0",pid)
   for thr in ("-10","-20","-35","50"): self.store.add_alert(user_id,chain_id,address,"price",thr,str(eff))
   return {"paper":True,"position_id":pid,"qty_base":qty,"fee_usd":str(fee),"effective_price":str(eff)}
  return self.store.idempotent(idempotency_key,_do) if idempotency_key else _do()
 def sell(self,user_id,position_id,price_usd,sell_pct="100"):
  pos=[p for p in self.store.positions(user_id) if p["id"]==position_id]
  if not pos: raise ValueError("position_not_found")
  p=pos[0]; pct=Decimal(str(sell_pct))
  if not (0<pct<=100): raise ValueError("bad_sell_pct")
  qty=int(Decimal(p["qty_base"])*pct/100); price=Decimal(str(price_usd))*(1-self.slippage_pct/100)
  gross=Decimal(qty)/(Decimal(10)**p["decimals"])*price; fee=gross*self.fee_pct/100; proceeds=gross-fee
  cost=Decimal(p["cost_usd"])*pct/100; pnl=proceeds-cost
  if pct>=100: self.store.close_position(position_id)
  self.store.add_ledger(user_id,"SELL_PAPER",p["chain_id"],p["address"],qty,str(fee),str(pnl),position_id)
  return {"paper":True,"proceeds_usd":str(proceeds),"pnl_usd":str(pnl),"fee_usd":str(fee)}
 def add_order(self,user_id,chain_id,address,kind,trigger_price,amount_base=None,sell_pct=None,idempotency_key=None):
  o=Order(user_id,TokenId(chain_id,address),kind,Decimal(str(trigger_price)),
          Money(amount_base,6) if amount_base else None,Decimal(str(sell_pct)) if sell_pct else None)
  if idempotency_key: o.idempotency_key=idempotency_key
  return self.store.add_order(o)
 def refresh(self,user_id,prices):
  rows=[]
  for p in self.store.positions(user_id):
   price=Decimal(str(prices.get(f"{p['chain_id']}:{p['address']}",p["entry_price"])))
   qty=Decimal(p["qty_base"])/(Decimal(10)**p["decimals"]); value=qty*price
   rows.append({**p,"price":str(price),"value_usd":str(value),
     "pnl_pct":str((price/Decimal(p["entry_price"])-1)*100)})
  return {"paper":True,"trading":rows,"open_orders":self.store.open_orders(user_id)}
