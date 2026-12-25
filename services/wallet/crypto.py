"""Pure-python derivation primitives. Prefer audited libs in production (pinned in pyproject);
these exist so core tests run stdlib-only. Never log secrets."""
import hashlib,hmac,unicodedata
# Keccak-256 (not SHA3)
_RC=[0x1,0x8082,0x800000000000808a,0x8000000080008000,0x808b,0x80000001,0x8000000080008081,0x8000000000008009,0x8a,0x88,0x80008009,0x8000000a,0x8000808b,0x800000000000008b,0x8000000000008089,0x8000000000008003,0x8000000000008002,0x8000000000000080,0x800a,0x800000008000000a,0x8000000080008081,0x8000000000008080,0x80000001,0x8000000080008008]
_R=[[0,36,3,41,18],[1,44,10,45,2],[62,6,43,15,61],[28,55,25,21,56],[27,20,39,8,14]]
_M=(1<<64)-1
def _rol(x,n): return ((x<<n)|(x>>(64-n)))&_M if n else x
def keccak256(data=b""):
 rate=136; s=[0]*25; padded=bytearray(data); padded.append(1)
 while len(padded)%rate!=rate-1: padded.append(0)
 padded.append(0x80)
 for off in range(0,len(padded),rate):
  for i in range(rate//8): s[i]^=int.from_bytes(padded[off+i*8:off+i*8+8],"little")
  for rc in _RC:
   c=[s[x]^s[x+5]^s[x+10]^s[x+15]^s[x+20] for x in range(5)]; d=[c[(x-1)%5]^_rol(c[(x+1)%5],1) for x in range(5)]
   for x in range(5):
    for y in range(5): s[x+5*y]^=d[x]
   b=[0]*25
   for x in range(5):
    for y in range(5): b[y+5*((2*x+3*y)%5)]=_rol(s[x+5*y],_R[x][y])
   for x in range(5):
    for y in range(5): s[x+5*y]=b[x+5*y]^((~b[(x+1)%5+5*y])&b[(x+2)%5+5*y])&_M
   s[0]^=rc
 return b"".join(s[i].to_bytes(8,"little") for i in range(4))
# secp256k1
_P=0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f
_N=0xfffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141
_G=(0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798,0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8)
def _add(a,b):
 if a is None: return b
 if b is None: return a
 x1,y1=a;x2,y2=b
 if x1==x2 and (y1+y2)%_P==0: return None
 m=((3*x1*x1)*pow(2*y1,-1,_P) if a==b else (y2-y1)*pow(x2-x1,-1,_P))%_P
 x=(m*m-x1-x2)%_P; return x,(m*(x1-x)-y1)%_P
def secp_pub(priv:int):
 if not 1<=priv<_N: raise ValueError("bad_private_key")
 r=None;k=priv;g=_G
 while k:
  if k&1:r=_add(r,g)
  g=_add(g,g);k>>=1
 return r
def evm_address(priv:int):
 x,y=secp_pub(priv); raw=x.to_bytes(32,"big")+y.to_bytes(32,"big"); addr=keccak256(raw)[-20:].hex()
 h=keccak256(addr.encode()).hex()
 return "0x"+"".join(c.upper() if int(h[i],16)>=8 else c for i,c in enumerate(addr))
def validate_evm_address(a):
 return isinstance(a,str) and len(a)==42 and a.startswith("0x") and all(c in "0123456789abcdefABCDEF" for c in a[2:])
# ed25519 public key
_Q=2**255-19; _L=2**252+27742317777372353535851937790883648493; _D=(-121665*pow(121666,-1,_Q))%_Q; _I=pow(2,(_Q-1)//4,_Q)
def _ed_add(P,Q):
 x1,y1=P;x2,y2=Q; t=_D*x1*x2*y1*y2%_Q
 return ((x1*y2+x2*y1)*pow(1+t,-1,_Q)%_Q,(y1*y2+x1*x2)*pow(1-t,-1,_Q)%_Q)
def _ed_mul(P,e):
 Q=(0,1)
 while e:
  if e&1:Q=_ed_add(Q,P)
  P=_ed_add(P,P);e>>=1
 return Q
_BY=4*pow(5,-1,_Q)%_Q; _BX=(pow((_BY*_BY-1)*pow(_D*_BY*_BY+1,-1,_Q)%_Q,(_Q+3)//8,_Q))
if (_BX*_BX-(_BY*_BY-1)*pow(_D*_BY*_BY+1,-1,_Q))%_Q: _BX=_BX*_I%_Q
if _BX&1:_BX=_Q-_BX
_B=(_BX,_BY)
def ed25519_pub(seed32:bytes):
 h=hashlib.sha512(seed32).digest(); a=int.from_bytes(h[:32],"little"); a&= (1<<254)-8; a|=(1<<254)
 x,y=_ed_mul(_B,a); return y.to_bytes(32,"little")[:31]+bytes([(y>>248)&0x7f|((x&1)<<7)])
_B58="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
def base58_encode(b):
 n=int.from_bytes(b,"big"); s=""
 while n:s=_B58[n%58]+s;n//=58
 return "1"*(len(b)-len(b.lstrip(b"\0")))+(s or "")
def base58_decode(s):
 n=0
 for c in s:
  if c not in _B58: raise ValueError("bad_base58")
  n=n*58+_B58.index(c)
 pad=len(s)-len(s.lstrip("1")); return b"\0"*pad+n.to_bytes((n.bit_length()+7)//8,"big") if n else b"\0"*pad
# BIP32 / SLIP-0010
def _master(seed,curve):
 key=b"Bitcoin seed" if curve=="secp256k1" else b"ed25519 seed"
 i=hmac.new(key,seed,hashlib.sha512).digest(); return i[:32],i[32:]
def derive(seed,path,curve="secp256k1"):
 k,c=_master(seed,curve)
 parts=[p for p in path.split("/") if p and p!="m"]
 for p in parts:
  hard=p.endswith("'") or p.endswith("h"); idx=int(p.rstrip("'h"))+(0x80000000 if hard else 0)
  if curve=="ed25519":
   if not hard: raise ValueError("ed25519_hardened_only")
   data=b"\0"+k+idx.to_bytes(4,"big")
  elif hard: data=b"\0"+k+idx.to_bytes(4,"big")
  else:
   x,y=secp_pub(int.from_bytes(k,"big")); data=bytes([2|(y&1)])+x.to_bytes(32,"big")+idx.to_bytes(4,"big")
  i=hmac.new(c,data,hashlib.sha512).digest()
  if curve=="ed25519": k=i[:32]
  else:
   k=((int.from_bytes(i[:32],"big")+int.from_bytes(k,"big"))%_N).to_bytes(32,"big")
  c=i[32:]
 return k
class MnemonicCodec:
 """Uses pinned `mnemonic` lib when installed; wordlist injection is for tests only."""
 def __init__(self,wordlist=None): self.wordlist=wordlist
 def _words(self):
  if self.wordlist:
   if len(self.wordlist)!=2048: raise ValueError("wordlist_must_be_2048")
   return self.wordlist
  try:
   from mnemonic import Mnemonic; return Mnemonic("english").wordlist
  except Exception: raise RuntimeError("mnemonic_dependency_missing: install pinned mnemonic package")
 def from_entropy(self,entropy:bytes):
  if len(entropy) not in (16,20,24,28,32): raise ValueError("bad_entropy")
  words=self._words(); cs=len(entropy)*8//32; bits=int.from_bytes(entropy,"big")<<cs | (hashlib.sha256(entropy).digest()[0]>>(8-cs))
  n=(len(entropy)*8+cs)//11; return " ".join(words[(bits>>((n-1-i)*11))&0x7ff] for i in range(n))
 def validate(self,phrase):
  words=self._words(); parts=unicodedata.normalize("NFKD",phrase).strip().lower().split()
  if len(parts) not in (12,15,18,21,24) or any(p not in words for p in parts): return False
  bits=0
  for p in parts: bits=(bits<<11)|words.index(p)
  cs=len(parts)//3; ent_bits=len(parts)*11-cs; ent=(bits>>cs).to_bytes(ent_bits//8,"big")
  return (bits&((1<<cs)-1))==(hashlib.sha256(ent).digest()[0]>>(8-cs))
 def to_seed(self,phrase,passphrase=""):
  if not self.validate(phrase): raise ValueError("invalid_recovery_phrase")
  return hashlib.pbkdf2_hmac("sha512",unicodedata.normalize("NFKD",phrase).encode(),("mnemonic"+unicodedata.normalize("NFKD",passphrase)).encode(),2048,64)
# Authenticated encryption: scrypt KEK + HMAC-CTR keystream + HMAC tag (encrypt-then-MAC).
# Production should prefer audited AES-GCM/ChaCha via cryptography lib; format is versioned.
def encrypt_secret(plaintext:bytes,kek:str,aad=b""):
 if not kek: raise PermissionError("kek_missing")
 import os,secrets
 salt=os.urandom(16); nonce=os.urandom(16)
 key=hashlib.scrypt(kek.encode(),salt=salt,n=16384,r=8,p=1,dklen=64)
 stream=b""; ctr=0
 while len(stream)<len(plaintext):
  stream+=hmac.new(key[:32],nonce+ctr.to_bytes(4,"big"),hashlib.sha256).digest();ctr+=1
 ct=bytes(a^b for a,b in zip(plaintext,stream)); tag=hmac.new(key[32:],aad+salt+nonce+ct,hashlib.sha256).digest()
 return {"v":1,"alg":"scrypt-hmac-ctr-etm","salt":salt.hex(),"nonce":nonce.hex(),"ct":ct.hex(),"tag":tag.hex()}
def decrypt_secret(blob,kek:str,aad=b""):
 salt=bytes.fromhex(blob["salt"]);nonce=bytes.fromhex(blob["nonce"]);ct=bytes.fromhex(blob["ct"])
 key=hashlib.scrypt(kek.encode(),salt=salt,n=16384,r=8,p=1,dklen=64)
 tag=hmac.new(key[32:],aad+salt+nonce+ct,hashlib.sha256).digest()
 if not hmac.compare_digest(tag,bytes.fromhex(blob["tag"])): raise ValueError("decrypt_failed")
 stream=b"";ctr=0
 while len(stream)<len(ct):
  stream+=hmac.new(key[:32],nonce+ctr.to_bytes(4,"big"),hashlib.sha256).digest();ctr+=1
 return bytes(a^b for a,b in zip(ct,stream))
