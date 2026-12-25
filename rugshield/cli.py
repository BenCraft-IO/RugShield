import argparse, json
from .engine import PaperDEX, Token, Config, NETWORKS

def load_token(path):
    d = json.load(open(path)); return Token(**d)

def main(argv=None):
    p = argparse.ArgumentParser(prog="rugshield", description="RugShield paper DEX (no keys, no signing)")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("networks")
    q = sub.add_parser("quote"); q.add_argument("token"); q.add_argument("--side", default="buy"); q.add_argument("--amount", type=float, default=5.0)
    d = sub.add_parser("demo"); d.add_argument("token"); d.add_argument("--amount", type=float, default=5.0); d.add_argument("--exit-price", type=float, default=None)
    a = p.parse_args(argv)
    if a.cmd == "networks": print(json.dumps(NETWORKS, indent=2)); return
    tok = load_token(a.token); dex = PaperDEX()
    if a.cmd == "quote":
        print(json.dumps({"gates_failed": tok.gate_failures(dex.cfg), "quote": dex.quote(tok, a.side, a.amount)}, indent=2))
    elif a.cmd == "demo":
        pos = dex.instant_buy(tok, a.amount)
        snap = dex.refresh({tok.address: a.exit_price or tok.price_usd * 1.5})
        print(json.dumps({"bought": pos.symbol, "position_id": pos.id, "refresh": snap}, indent=2))

if __name__ == "__main__":
    main()
