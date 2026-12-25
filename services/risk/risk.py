"""RugShield security engine + Wallet Intelligence (internal service, not marketplace)."""
from dataclasses import dataclass,field
from decimal import Decimal
@dataclass
class RiskAssessment:
 category:str; action:str; indicators:list=field(default_factory=list); evidence:dict=field(default_factory=dict)
 confidence:Decimal=Decimal("0"); freshness:str="unknown"
def assess_token(t):
 """t: dict with evidence fields; unknown critical fields = hard veto, score never overrides."""
 ind=[]; ev={}
 def req(name,bad,label):
  ev[name]=t.get(name)
  if t.get(name) is None: ind.append(f"unknown:{name}")
  elif bad(t[name]): ind.append(label)
 req("liquidity_usd",lambda v:Decimal(str(v))<5000,"low_liquidity")
 req("holders",lambda v:int(v)<100,"few_holders")
 req("top10_pct",lambda v:Decimal(str(v))>40,"holder_concentration")
 req("mint_authority_revoked",lambda v:not v,"mint_authority")
 req("freeze_authority_revoked",lambda v:not v,"freeze_authority")
 req("lp_locked_or_burned",lambda v:not v,"lp_not_locked_or_burned")
 req("sellable",lambda v:not v,"not_sellable")
 if t.get("impersonation"): ind.append("impersonation")
 if t.get("honeypot"): ind.append("honeypot")
 if t.get("transfer_restricted"): ind.append("transfer_restricted")
 known=sum(1 for v in ev.values() if v is not None)
 conf=Decimal(known)/Decimal(max(len(ev),1))
 if ind: return RiskAssessment("high","REJECT",ind,ev,conf,t.get("checked_at","unknown"))
 return RiskAssessment("lower","ALLOW_WITH_CAPS",[],ev,conf,t.get("checked_at","unknown"))
def wallet_intelligence(positions,ledger,prices):
 """Concentration, exposure, realized/unrealized, fee drag. Prices: {chain:address: Decimal}."""
 total=Decimal("0"); rows=[]
 for p in positions:
  price=Decimal(str(prices.get(f"{p['chain_id']}:{p['address']}","0")))
  qty=Decimal(p["qty_base"])/(Decimal(10)**p["decimals"]); value=qty*price; total+=value
  rows.append({"chain_id":p["chain_id"],"address":p["address"],"value_usd":str(value),
               "cost_usd":p["cost_usd"],"unrealized_usd":str(value-Decimal(p["cost_usd"]))})
 fees=sum(Decimal(str(e["fee_usd"])) for e in ledger); realized=sum(Decimal(str(e["pnl_usd"])) for e in ledger)
 max_conc=max((Decimal(r["value_usd"])/total for r in rows),default=Decimal("0")) if total else Decimal("0")
 return {"total_value_usd":str(total),"positions":rows,"realized_pnl_usd":str(realized),
         "fees_usd":str(fees),"max_concentration":str(max_conc),
         "warnings":["high_concentration"] if max_conc>Decimal("0.5") else []}
