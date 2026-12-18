// Binary search the first block where the Sotto contract has code (its deploy block).
const RPC = 'https://bsc-testnet-rpc.publicnode.com';
const ADDR = process.argv[2] ?? '0x8E5133F15f7D6f20619890790499c9ec40a8Df1A';
let id = 0;
const rpc = async (method, params) => {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
};
const has = async (n) => (await rpc('eth_getCode', [ADDR, '0x' + n.toString(16)])).length > 2;
let lo = 0n;
let hi = BigInt(await rpc('eth_blockNumber', []));
if (!(await has(hi))) { console.log('no code at head?'); process.exit(1); }
while (lo + 1n < hi) {
  const mid = (lo + hi) / 2n;
  if (await has(mid)) hi = mid; else lo = mid;
}
const blk = await rpc('eth_getBlockByNumber', ['0x' + hi.toString(16), false]);
console.log(JSON.stringify({ deployBlock: hi.toString(), timestamp: Number(blk.timestamp), time: new Date(Number(blk.timestamp) * 1000).toISOString() }));
