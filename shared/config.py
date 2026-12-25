import os
from dataclasses import dataclass,field
@dataclass
class Settings:
 mode:str="paper"; mainnet_signing:bool=False; database_url:str="sqlite:///rugshield.db"; redis_url:str="redis://localhost:6379/0"
 telegram_bot_token:str=""; telegram_admin_ids:tuple=(); kek:str=""; session_secret:str=""
 rpc_urls:dict=field(default_factory=dict); provider_keys:dict=field(default_factory=dict)
 @classmethod
 def from_env(cls,env=None):
  e=os.environ if env is None else env
  mode=e.get("RUGSHIELD_MODE","paper").lower()
  if mode not in ("paper","manual","policy_auto"): raise ValueError("bad_mode")
  signing=e.get("RUGSHIELD_MAINNET_SIGNING","false").lower()=="true"
  if signing and mode=="paper": raise ValueError("signing_requires_manual_or_policy")
  admins=tuple(int(x) for x in e.get("TELEGRAM_ADMIN_IDS","").split(",") if x.strip())
  rpc={n:e.get(f"{n.upper()}_RPC_URL","") for n in ("solana","bsc","ethereum","base","ton")}
  keys={n:e.get(f"{n.upper()}_API_KEY","") for n in ("jupiter","zerox","stonfi","omniston","dedust","crosschain")}
  return cls(mode,signing,e.get("DATABASE_URL","sqlite:///rugshield.db"),e.get("REDIS_URL","redis://localhost:6379/0"),e.get("TELEGRAM_BOT_TOKEN",""),admins,e.get("RUGSHIELD_KEK",""),e.get("SESSION_SECRET",""),rpc,keys)
 def require_live(self):
  if self.mode=="paper" or not self.mainnet_signing: raise PermissionError("mainnet_signing_disabled")
  if not self.kek: raise PermissionError("kek_missing")
