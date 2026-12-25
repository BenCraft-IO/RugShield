import unittest,time,hashlib,hmac,json
from decimal import Decimal
from urllib.parse import urlencode
from services.wallet.crypto import keccak256,evm_address,ed25519_pub,MnemonicCodec,encrypt_secret,decrypt_secret,derive,base58_encode
from shared.schemas.core import Money,TokenId,Quote
from engine.quote.compare import select_best_quote,compare_split
from services.risk.risk import assess_token,wallet_intelligence
from services.auth import validate_init_data
WORDS=[f"w{i}" for i in range(2048)]
class CryptoVectors(unittest.TestCase):
 def test_keccak_empty(self): self.assertEqual(keccak256(b"").hex(),"c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470")
 def test_evm_priv1(self): self.assertEqual(evm_address(1),"0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf")
 def test_ed25519_rfc8032(self):
  seed=bytes.fromhex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60")
  self.assertEqual(ed25519_pub(seed).hex(),"d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")
 def test_mnemonic_roundtrip_and_wrong(self):
  c=MnemonicCodec(WORDS); phrase=c.from_entropy(bytes(16))
  self.assertTrue(c.validate(phrase)); self.assertEqual(len(c.to_seed(phrase)),64)
  bad=phrase.split(); bad[-1]="w1" if bad[-1]!="w1" else "w2"
  self.assertFalse(c.validate(" ".join(bad)))
 def test_encrypt_tamper(self):
  blob=encrypt_secret(b"secret-seed","kek-test",aad=b"u1")
  self.assertEqual(decrypt_secret(blob,"kek-test",aad=b"u1"),b"secret-seed")
  blob["ct"]="00"+blob["ct"][2:]
  with self.assertRaises(ValueError): decrypt_secret(blob,"kek-test",aad=b"u1")
 def test_derive_deterministic(self):
  seed=bytes(range(64)); self.assertEqual(derive(seed,"m/44'/60'/0'/0/0"),derive(seed,"m/44'/60'/0'/0/0"))
  self.assertNotEqual(derive(seed,"m/44'/60'/0'/0/0"),derive(seed,"m/44'/60'/0'/0/1"))
class Core(unittest.TestCase):
 def test_money_int_only(self):
  self.assertEqual(Money.from_decimal("1.5",6).base_units,1500000)
  with self.assertRaises(TypeError): Money(1.5,6)
 def test_token_identity(self):
  with self.assertRaises(ValueError): TokenId("bsc","notanaddress")
  self.assertEqual(TokenId("solana","abc").key,"solana:abc")
 def _quote(self,provider,out,fee="0",expires=None):
  q=Quote(provider,TokenId("solana","in"),TokenId("solana","out"),Money(100,6),Money(out,6),Money(out,6),fee_usd=Decimal(fee))
  if expires: q.expires_at=expires
  return q
 def test_best_quote_net_and_expiry(self):
  best=select_best_quote([self._quote("a",200,fee="0.000001"),self._quote("b",190),self._quote("c",999,expires=time.time()-1)],"1")
  self.assertEqual(best.provider,"a")
 def test_risk_veto_unknown(self):
  r=assess_token({"liquidity_usd":100000}); self.assertEqual(r.action,"REJECT")
  ok=assess_token({"liquidity_usd":100000,"holders":1000,"top10_pct":10,"mint_authority_revoked":True,
   "freeze_authority_revoked":True,"lp_locked_or_burned":True,"sellable":True})
  self.assertEqual(ok.action,"ALLOW_WITH_CAPS")
 def test_split(self):
  single=self._quote("a",200); split=[self._quote("b",110),self._quote("c",110)]
  self.assertTrue(compare_split(single,split,"0.000001","1")["use_split"])
 def test_init_data(self):
  token="123:test"; user=json.dumps({"id":42,"first_name":"Ben"})
  pairs={"auth_date":str(int(time.time())),"query_id":"x","user":user}
  check="\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
  secret=hmac.new(b"WebAppData",token.encode(),hashlib.sha256).digest()
  pairs["hash"]=hmac.new(secret,check.encode(),hashlib.sha256).hexdigest()
  self.assertEqual(validate_init_data(urlencode(pairs),token)["id"],42)
  pairs["hash"]="0"*64
  with self.assertRaises(PermissionError): validate_init_data(urlencode(pairs),token)
if __name__=="__main__": unittest.main()
