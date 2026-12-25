import unittest
from rugshield import PaperDEX, Token, Config, NETWORKS

def tok(**kw):
    d = dict(symbol="DEMO", address="Mint1"); d.update(kw); return Token(**d)

class TestRugShield(unittest.TestCase):
    def test_networks(self): self.assertEqual(set(NETWORKS), {"solana","bsc","base","ton"})
    def test_quote_stub(self):
        q = PaperDEX().quote(tok(), "buy", 5); self.assertTrue(q["paper"]); self.assertGreater(q["effective_price"], 0.001)
    def test_buy_paper(self):
        d = PaperDEX(); p = d.instant_buy(tok(), 5); self.assertIn(p.id, d.positions); self.assertAlmostEqual(d.cash, 95)
    def test_rug_gate_rejects(self):
        with self.assertRaises(ValueError): PaperDEX().instant_buy(tok(liquidity_usd=10), 5)
    def test_authority_rejects(self):
        with self.assertRaises(ValueError): PaperDEX().instant_buy(tok(mint_authority_revoked=False), 5)
    def test_not_sellable_rejects(self):
        with self.assertRaises(ValueError): PaperDEX().instant_buy(tok(sellable=False), 5)
    def test_position_cap(self):
        with self.assertRaises(ValueError): PaperDEX().instant_buy(tok(), 99)
    def test_kill_switch(self):
        d = PaperDEX(Config(kill_switch=True))
        with self.assertRaises(ValueError): d.instant_buy(tok(), 5)
    def test_sell_partial_and_full(self):
        d = PaperDEX(); p = d.instant_buy(tok(), 5)
        d.instant_sell(p.id, 0.002, 50); self.assertIn(p.id, d.positions)
        out = d.instant_sell(p.id, 0.002, 100); self.assertNotIn(p.id, d.positions); self.assertIn("pnl_usd", out)
    def test_orders_open_cancel(self):
        d = PaperDEX(); o = d.add_order("limit_buy", "DEMO", "base", 0.0008, amount_usd=5)
        self.assertEqual(len(d.open_orders()), 1); d.cancel_order(o.id); self.assertEqual(len(d.open_orders()), 0)
    def test_bad_order(self):
        with self.assertRaises(ValueError): PaperDEX().add_order("nope", "DEMO", "solana", 1)
    def test_alerts_drop(self):
        d = PaperDEX(); p = d.instant_buy(tok(), 5)
        fired = d.check_alerts("DEMO", p.entry_price * 0.85)
        self.assertTrue(any(a["kind"] == "price_drop" for a in fired))
    def test_refresh_snapshot(self):
        d = PaperDEX(); d.instant_buy(tok(), 5); d.add_order("take_profit", "DEMO", "solana", 0.0015, sell_pct=40)
        s = d.refresh({"Mint1": 0.0015})
        self.assertEqual(len(s["trading"]), 1); self.assertEqual(len(s["open_orders"]), 1); self.assertGreater(s["trading"][0]["pnl_pct"], 0)
    def test_daily_trade_cap(self):
        d = PaperDEX(Config(max_trades_per_day=1, max_open_positions=5)); d.instant_buy(tok(), 5)
        with self.assertRaises(ValueError): d.instant_buy(tok(address="Mint2"), 5)
    def test_journal(self):
        d = PaperDEX(); d.instant_buy(tok(), 5); self.assertEqual(d.journal[0]["action"], "BUY_PAPER")

if __name__ == "__main__":
    unittest.main()
