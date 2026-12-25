from dataclasses import dataclass,field
from decimal import Decimal
@dataclass
class TradingPolicy:
 mode:str="paper"; max_per_trade_usd:Decimal=Decimal("5"); daily_limit_usd:Decimal=Decimal("10"); max_open_exposure_usd:Decimal=Decimal("25")
 max_slippage_pct:Decimal=Decimal("2"); max_price_impact_pct:Decimal=Decimal("5"); allowed_networks:tuple=("solana","bsc","ethereum","base","ton")
 allowed_providers:tuple=(); kill_switch:bool=False; backup_confirmed:bool=False; auto_enabled:bool=False
 def check(self,network,provider,value_usd,slippage_pct,impact_pct,spent_today_usd=Decimal("0"),open_exposure_usd=Decimal("0")):
  if self.kill_switch: raise PermissionError("kill_switch_on")
  if network not in self.allowed_networks: raise PermissionError("network_not_allowed")
  if self.allowed_providers and provider not in self.allowed_providers: raise PermissionError("provider_not_allowed")
  if Decimal(str(value_usd))>self.max_per_trade_usd: raise PermissionError("per_trade_cap")
  if Decimal(str(spent_today_usd))+Decimal(str(value_usd))>self.daily_limit_usd: raise PermissionError("daily_cap")
  if Decimal(str(open_exposure_usd))+Decimal(str(value_usd))>self.max_open_exposure_usd: raise PermissionError("exposure_cap")
  if Decimal(str(slippage_pct))>self.max_slippage_pct: raise PermissionError("slippage_cap")
  if Decimal(str(impact_pct))>self.max_price_impact_pct: raise PermissionError("impact_cap")
  if self.mode!="paper" and not self.backup_confirmed: raise PermissionError("backup_not_confirmed")
  if self.mode=="policy_auto" and not self.auto_enabled: raise PermissionError("auto_not_enabled")
