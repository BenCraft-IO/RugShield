"""Persistent importable multi-chain burner wallet.
Secrets only enter/leave through secure Mini App flow in apps; this service never logs them,
stores only authenticated-encrypted blobs, and gates live trading on backup confirmation.
TON: ed25519 derivation is done, but contract address needs TON SDK wallet version -> status blocker, never faked."""
import os,secrets,json
from .crypto import MnemonicCodec,derive,evm_address,validate_evm_address,ed25519_pub,base58_encode,base58_decode,encrypt_secret,decrypt_secret
PATHS={"solana":"m/44'/501'/{i}'/0'","bsc":"m/44'/60'/0'/0/{i}","ethereum":"m/44'/60'/0'/0/{i}","base":"m/44'/60'/0'/0/{i}","ton":"m/44'/607'/{i}'"}
def accounts_from_seed(seed,account_index=0):
 accts=[]
 sol=derive(seed,PATHS["solana"].format(i=account_index),"ed25519")
 accts.append({"network":"solana","address":base58_encode(ed25519_pub(sol)),"derivation_path":PATHS["solana"].format(i=account_index),"account_index":account_index})
 evm_priv=int.from_bytes(derive(seed,PATHS["bsc"].format(i=account_index),"secp256k1"),"big")
 addr=evm_address(evm_priv)
 for net in ("bsc","ethereum","base"):
  accts.append({"network":net,"address":addr,"derivation_path":PATHS[net].format(i=account_index),"account_index":account_index})
 ton=derive(seed,PATHS["ton"].format(i=account_index),"ed25519")
 accts.append({"network":"ton","address":None,"derivation_path":PATHS["ton"].format(i=account_index),
   "account_index":account_index,"status":"blocker_ton_sdk_address_derivation","pubkey_hex":ed25519_pub(ton).hex()})
 return accts
class WalletService:
 def __init__(self,store,kek,codec=None):
  if not kek: raise PermissionError("kek_missing")
  self.store=store; self.kek=kek; self.codec=codec or MnemonicCodec()
 def _save(self,user_id,kind,secret_obj,accounts,watch_only=False):
  blob=None if watch_only else encrypt_secret(json.dumps(secret_obj).encode(),self.kek,aad=user_id.encode())
  public=[{k:v for k,v in a.items() if k!="pubkey_hex"} for a in accounts]
  return self.store.add_wallet(user_id,kind,blob,public,watch_only)
 def create(self,user_id,account_index=0):
  """Returns phrase ONCE to secure Mini App caller. Never send via Telegram bot message."""
  entropy=secrets.token_bytes(16); phrase=self.codec.from_entropy(entropy)
  seed=self.codec.to_seed(phrase); accounts=accounts_from_seed(seed,account_index)
  wid=self._save(user_id,"created",{"seed_hex":seed.hex(),"phrase":phrase},accounts)
  return {"wallet_id":wid,"recovery_phrase":phrase,"accounts":accounts,"backup_confirmed":False,
          "warning":"Losing recovery phrase may permanently prevent recovery. Telegram login cannot recover keys."}
 def confirm_backup(self,user_id,wallet_id,answers):
  """answers: {word_index_0based: word} selected-word check inside secure Mini App."""
  blob=self.store.wallet_blob(wallet_id)
  if not blob: raise PermissionError("wallet_not_signable")
  secret=json.loads(decrypt_secret(blob,self.kek,aad=user_id.encode()))
  words=secret.get("phrase","").split()
  if not words or not answers: raise PermissionError("backup_answers_missing")
  for idx,word in answers.items():
   if int(idx)>=len(words) or words[int(idx)]!=str(word).strip().lower(): raise PermissionError("backup_word_mismatch")
  self.store.set_backup_confirmed(wallet_id); return True
 def confirm_backup_phrase(self,user_id,wallet_id,phrase):
  blob=self.store.wallet_blob(wallet_id)
  if not blob: raise PermissionError("wallet_not_signable")
  secret=json.loads(decrypt_secret(blob,self.kek,aad=user_id.encode()))
  if "seed_hex" not in secret: raise PermissionError("backup_not_applicable")
  if self.codec.to_seed(phrase).hex()!=secret["seed_hex"]: raise PermissionError("backup_phrase_mismatch")
  self.store.set_backup_confirmed(wallet_id); return True
 def import_phrase(self,user_id,phrase,account_index=0,expected_addresses=None):
  seed=self.codec.to_seed(phrase)  # raises on wrong/invalid phrase
  accounts=accounts_from_seed(seed,account_index)
  if expected_addresses:
   got={a["network"]:a["address"] for a in accounts}
   for net,addr in expected_addresses.items():
    if got.get(net)!=addr: raise PermissionError(f"restored_address_mismatch:{net}")
  wid=self._save(user_id,"imported_phrase",{"seed_hex":seed.hex(),"phrase":phrase},accounts)
  return {"wallet_id":wid,"accounts":accounts,"backup_confirmed":False}
 def import_private_key(self,user_id,network,key_hex):
  raw=bytes.fromhex(key_hex.removeprefix("0x"))
  if len(raw)!=32: raise ValueError("private_key_must_be_32_bytes")
  if network in ("bsc","ethereum","base"):
   addr=evm_address(int.from_bytes(raw,"big"))
   accounts=[{"network":n,"address":addr,"derivation_path":"imported_key","account_index":0} for n in ("bsc","ethereum","base")]
  elif network=="solana":
   accounts=[{"network":"solana","address":base58_encode(ed25519_pub(raw)),"derivation_path":"imported_key","account_index":0}]
  elif network=="ton":
   accounts=[{"network":"ton","address":None,"derivation_path":"imported_key","account_index":0,"status":"blocker_ton_sdk_address_derivation"}]
  else: raise ValueError("unknown_network")
  wid=self._save(user_id,"imported_key",{"key_hex":raw.hex(),"network":network},accounts)
  return {"wallet_id":wid,"accounts":accounts}
 def import_watch_only(self,user_id,network,address):
  if network in ("bsc","ethereum","base") and not validate_evm_address(address): raise ValueError("bad_evm_address")
  if network=="solana" and len(base58_decode(address))!=32: raise ValueError("bad_solana_address")
  wid=self._save(user_id,"watch_only",None,[{"network":network,"address":address,"derivation_path":"watch_only","account_index":0}],watch_only=True)
  return {"wallet_id":wid,"watch_only":True}
 def export_backup(self,user_id,wallet_id):
  """Encrypted RugShield backup; still requires KEK/passphrase to restore. Extra auth enforced by signer/API layer."""
  blob=self.store.wallet_blob(wallet_id)
  if not blob: raise PermissionError("nothing_to_export")
  return {"format":"rugshield-encrypted-backup-v1","blob":blob}
 def import_backup(self,user_id,backup):
  if backup.get("format")!="rugshield-encrypted-backup-v1": raise ValueError("bad_backup_format")
  secret=json.loads(decrypt_secret(backup["blob"],self.kek,aad=user_id.encode()))
  if "seed_hex" in secret:
   accounts=accounts_from_seed(bytes.fromhex(secret["seed_hex"]))
   wid=self._save(user_id,"imported_backup",secret,accounts); return {"wallet_id":wid,"accounts":accounts}
  raise ValueError("unsupported_backup_contents")
 def signing_seed(self,user_id,wallet_id):
  w=self.store.wallet(wallet_id)
  if not w or w["user_id"]!=user_id: raise PermissionError("wallet_not_found")
  if w["watch_only"]: raise PermissionError("watch_only_no_signing")
  if not w["backup_confirmed"]: raise PermissionError("backup_not_confirmed")
  secret=json.loads(decrypt_secret(self.store.wallet_blob(wallet_id),self.kek,aad=user_id.encode()))
  return secret
