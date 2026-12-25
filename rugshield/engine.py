"""RugShield paper DEX engine. Stdlib only. No keys, no signing, no live trades."""
from __future__ import annotations
from dataclasses import dataclass, field, asdict
import time, uuid

NETWORKS = {
    "solana": {"symbol": "SOL", "venues": ["Jupiter", "PumpSwap", "Raydium"], "explorer": "solscan.io"},
    "bsc": {"symbol": "BNB", "venues": ["PancakeSwap"], "explorer": "bscscan.com"},
    "base": {"symbol": "ETH", "venues": ["Uniswap", "Aerodrome"], "explorer": "basescan.org"},
    "ton": {"symbol": "GRAM", "venues": ["STON.fi", "DeDust"], "explorer": "tonviewer.com"},
}

@dataclass
class Config:
    budget_usd: float = 100.0
    max_position_usd: float = 5.0
    max_daily_loss_usd: float = 10.0
    max_trades_per_day: int = 10
    max_open_positions: int = 5
    fee_pct: float = 0.01
    slippage_pct: float = 0.02
    min_liquidity_usd: float = 5000.0
    min_holders: int = 100
    max_top10_pct: float = 40.0
    kill_switch: bool = False

@dataclass
class Token:
    symbol: str; address: str; network: str = "solana"; price_usd: float = 0.001
    liquidity_usd: float = 50000.0; holders: int = 500; top10_pct: float = 20.0
    mint_authority_revoked: bool = True; freeze_authority_revoked: bool = True
    lp_locked_or_burned: bool = True; sellable: bool = True; impersonation: bool = False

    def gate_failures(self, cfg: Config) -> list[str]:
        f = []
        if self.network not in NETWORKS: f.append("unknown_network")
        if self.liquidity_usd < cfg.min_liquidity_usd: f.append("low_liquidity")
        if self.holders < cfg.min_holders: f.append("few_holders")
        if self.top10_pct > cfg.max_top10_pct: f.append("holder_concentration")
        if not self.mint_authority_revoked: f.append("mint_authority")
        if not self.freeze_authority_revoked: f.append("freeze_authority")
        if not self.lp_locked_or_burned: f.append("lp_not_locked_or_burned")
        if not self.sellable: f.append("not_sellable")
        if self.impersonation: f.append("impersonation")
        if self.price_usd <= 0: f.append("bad_price")
        return f

@dataclass
class Position:
    id: str; symbol: str; address: str; network: str; qty: float
    entry_price: float; cost_usd: float; opened_at: float
    stop_pct: float = -35.0; take_profits: tuple = (50.0, 150.0, 400.0)
    def pnl_pct(self, price): return (price / self.entry_price - 1) * 100 if self.entry_price else 0.0
    def value(self, price): return self.qty * price

@dataclass
class Order:
    id: str; kind: str; symbol: str; network: str; trigger_price: float
    amount_usd: float = 0.0; sell_pct: float = 0.0; status: str = "open"; created_at: float = field(default_factory=time.time)

@dataclass
class Alert:
    id: str; symbol: str; kind: str; threshold_pct: float; reference_price: float; fired: bool = False

class PaperDEX:
    """Paper trading book: instant buy/sell, orders, alerts, refresh snapshots."""
    def __init__(self, cfg: Config | None = None):
        self.cfg = cfg or Config()
        self.cash = self.cfg.budget_usd
        self.positions: dict[str, Position] = {}
        self.orders: dict[str, Order] = {}
        self.alerts: list[Alert] = []
        self.journal: list[dict] = []
        self.trades_today = 0
        self.realized_pnl = 0.0
        self.prices: dict[str, float] = {}

    def quote(self, token: Token, side: str, amount_usd: float) -> dict:
        """Deterministic quote stub. Replace with Jupiter/Pancake/Uniswap/STON.fi adapters."""
        impact = min(0.25, amount_usd / max(token.liquidity_usd, 1.0))
        eff = token.price_usd * (1 + impact + self.cfg.slippage_pct) if side == "buy" else token.price_usd * (1 - impact - self.cfg.slippage_pct)
        fee = amount_usd * self.cfg.fee_pct
        return {"side": side, "symbol": token.symbol, "network": token.network,
                "venue": NETWORKS.get(token.network, {}).get("venues", ["?"])[0],
                "price_usd": token.price_usd, "effective_price": max(eff, 0.0),
                "price_impact_pct": round(impact * 100, 4), "fee_usd": round(fee, 6),
                "amount_usd": amount_usd, "paper": True, "ts": time.time()}

    def _check_caps(self, amount):
        if self.cfg.kill_switch: raise ValueError("kill_switch_on")
        if amount <= 0: raise ValueError("bad_amount")
        if amount > self.cfg.max_position_usd: raise ValueError("position_cap")
        if amount > self.cash: raise ValueError("insufficient_paper_cash")
        if self.trades_today >= self.cfg.max_trades_per_day: raise ValueError("daily_trade_cap")
        if self.realized_pnl <= -self.cfg.max_daily_loss_usd: raise ValueError("daily_loss_cap")
        if len(self.positions) >= self.cfg.max_open_positions: raise ValueError("open_position_cap")

    def instant_buy(self, token: Token, amount_usd: float) -> Position:
        fails = token.gate_failures(self.cfg)
        if fails: raise ValueError("rug_gates_failed:" + ",".join(fails))
        self._check_caps(amount_usd)
        q = self.quote(token, "buy", amount_usd)
        net = amount_usd - q["fee_usd"]
        qty = net / q["effective_price"]
        pos = Position(uuid.uuid4().hex[:8], token.symbol, token.address, token.network,
                       qty, q["effective_price"], amount_usd, time.time())
        self.cash -= amount_usd; self.positions[pos.id] = pos; self.trades_today += 1
        self.prices[token.address] = token.price_usd
        for pct in (-10.0, -20.0, -35.0, 50.0):
            self.alerts.append(Alert(uuid.uuid4().hex[:8], token.symbol,
                                     "price_drop" if pct < 0 else "price_up", pct, pos.entry_price))
        self.journal.append({"action": "BUY_PAPER", "symbol": token.symbol, "amount_usd": amount_usd, "quote": q})
        return pos

    def instant_sell(self, position_id: str, price_usd: float, sell_pct: float = 100.0) -> dict:
        if self.cfg.kill_switch: raise ValueError("kill_switch_on")
        pos = self.positions[position_id]
        if not (0 < sell_pct <= 100): raise ValueError("bad_sell_pct")
        qty = pos.qty * sell_pct / 100.0
        gross = qty * price_usd * (1 - self.cfg.slippage_pct)
        fee = gross * self.cfg.fee_pct; proceeds = gross - fee
        cost_part = pos.cost_usd * sell_pct / 100.0
        pnl = proceeds - cost_part
        self.cash += proceeds; self.realized_pnl += pnl; self.trades_today += 1
        if sell_pct >= 100: del self.positions[position_id]
        else: pos.qty -= qty; pos.cost_usd -= cost_part
        out = {"action": "SELL_PAPER", "symbol": pos.symbol, "sell_pct": sell_pct,
               "proceeds_usd": round(proceeds, 6), "pnl_usd": round(pnl, 6), "fee_usd": round(fee, 6)}
        self.journal.append(out); return out

    def add_order(self, kind, symbol, network, trigger_price, amount_usd=0.0, sell_pct=0.0) -> Order:
        if kind not in ("limit_buy", "limit_sell", "dca", "take_profit", "stop_loss", "trailing"): raise ValueError("bad_order_kind")
        if network not in NETWORKS: raise ValueError("unknown_network")
        o = Order(uuid.uuid4().hex[:8], kind, symbol, network, trigger_price, amount_usd, sell_pct)
        self.orders[o.id] = o; return o

    def cancel_order(self, order_id):
        self.orders[order_id].status = "cancelled"; return self.orders[order_id]

    def open_orders(self): return [asdict(o) for o in self.orders.values() if o.status == "open"]

    def check_alerts(self, symbol: str, price_usd: float) -> list[dict]:
        fired = []
        for a in self.alerts:
            if a.fired or a.symbol != symbol: continue
            change = (price_usd / a.reference_price - 1) * 100
            if (a.threshold_pct < 0 and change <= a.threshold_pct) or (a.threshold_pct > 0 and change >= a.threshold_pct):
                a.fired = True
                fired.append({"symbol": symbol, "kind": a.kind, "threshold_pct": a.threshold_pct,
                              "change_pct": round(change, 2), "price_usd": price_usd})
        return fired

    def refresh(self, prices: dict[str, float]) -> dict:
        """Refresh button backend: update prices by address, return Trading snapshot + fired alerts."""
        self.prices.update(prices); fired = []
        rows = []
        for pos in self.positions.values():
            price = self.prices.get(pos.address, pos.entry_price)
            fired += self.check_alerts(pos.symbol, price)
            rows.append({"id": pos.id, "symbol": pos.symbol, "network": pos.network,
                         "entry": pos.entry_price, "price": price, "qty": pos.qty,
                         "value_usd": round(pos.value(price), 6), "pnl_pct": round(pos.pnl_pct(price), 2),
                         "stop_pct": pos.stop_pct, "take_profits": list(pos.take_profits)})
        return {"ts": time.time(), "cash_usd": round(self.cash, 6),
                "realized_pnl_usd": round(self.realized_pnl, 6), "trading": rows,
                "open_orders": self.open_orders(), "alerts_fired": fired, "paper": True}
