import { fetch } from 'sdk';
import { pickPair, scanFromPair } from './paper.js';
// Verified public DexScreener API, no key. Read-only market data.
export async function scanToken(query){
  const res = await fetch('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(query));
  if(!res.ok) throw new Error('DexScreener unavailable ('+res.status+')');
  const data = await res.json();
  const scan = scanFromPair(pickPair(data.pairs||[]));
  if(!scan) throw new Error('No supported pair found (Solana/BSC/Ethereum/Base/TON)');
  return scan;
}
