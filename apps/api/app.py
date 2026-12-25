"""API core handler (stdlib-testable) + FastAPI app when installed.
Auth: Bearer session from Telegram Mini App login. Secrets never in responses."""
import json
from services.auth import AuthService
class Api:
 def __init__(self,store,settings,wallet_service=None,portfolio=None):
  self.store=store; self.settings=settings; self.auth=AuthService(store,settings.telegram_bot_token)
  self.wallets=wallet_service; self.portfolio=portfolio
 def handle(self,method,path,headers=None,body=None):
  headers=headers or {}; body=body or {}
  try:
   if path=="/health": return 200,{"ok":True,"mode":self.settings.mode,"mainnet_signing":self.settings.mainnet_signing}
   if path=="/auth/telegram" and method=="POST": return 200,self.auth.login(body.get("init_data",""))
   uid=self.auth.require(headers.get("authorization","").removeprefix("Bearer ").strip())
   if path=="/me": return 200,{"user_id":uid,"wallets":self.store.wallets_for(uid),"settings":self.store.get_settings(uid)}
   if path=="/logout" and method=="POST":
    self.auth.logout(headers.get("authorization","").removeprefix("Bearer ").strip()); return 200,{"ok":True}
   if path=="/positions": return 200,{"positions":self.store.positions(uid)}
   if path=="/orders": return 200,{"open_orders":self.store.open_orders(uid)}
   if path=="/history": return 200,{"ledger":self.store.ledger(uid)}
   if path=="/paper/buy" and method=="POST":
    return 200,self.portfolio.buy(uid,body["chain_id"],body["address"],body["amount_usd"],body["price_usd"],
      body.get("decimals",6),body.get("idempotency_key"))
   if path=="/kill" and method=="POST":
    cancelled=[o["id"] for o in self.store.open_orders(uid)]
    for oid in cancelled: self.store.cancel_order(oid)
    return 200,{"kill_switch":True,"cancelled_orders":cancelled}
   return 404,{"error":"not_found"}
  except PermissionError as e: return 403,{"error":str(e)}
  except (ValueError,KeyError) as e: return 400,{"error":str(e)}
def create_fastapi_app(api):
 try:
  from fastapi import FastAPI,Request
 except Exception as e: raise RuntimeError("fastapi_dependency_missing") from e
 app=FastAPI(title="RugShield")
 @app.api_route("/{path:path}",methods=["GET","POST"])
 async def catch_all(path:str,request:Request):
  body=await request.json() if request.method=="POST" else {}
  status,payload=api.handle(request.method,"/"+path,dict(request.headers),body)
  from fastapi.responses import JSONResponse; return JSONResponse(payload,status_code=status)
 return app
