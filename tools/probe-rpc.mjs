const RPCS = [
  'https://bsc-testnet-rpc.publicnode.com',
  'https://bsc-testnet.drpc.org',
  'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
  'https://bsc-testnet.public.blastapi.io',
];
const ADDR = '0x529d7447f2881666A854A896982db1Cc8F816Ac4';
for (const RPC of RPCS) {
  let id = 0;
  const rpc = async (method, params) => {
    const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    return j.result;
  };
  try {
    const head = BigInt(await rpc('eth_blockNumber', []));
    const code = async (n) => (await rpc('eth_getCode', [ADDR, '0x' + n.toString(16)])).length > 2;
    if (!(await code(head))) { console.log(RPC, 'no code at head', head.toString()); continue; }
    // find a lower bound that errors or has no code: walk back in powers of two
    let lo = head, step = 50_000n;
    for (;;) {
      const n = head - step;
      try {
        if (await code(n)) { lo = n; step *= 2n; continue; }
        break;
      } catch { break; }
    }
    let a = lo, b = head;
    // binary search first code block between a (no code or error) and b (code)
    let bottom = head - step;
    while (bottom + 1n < b) {
      const mid = (bottom + b) / 2n;
      try {
        if (await code(mid)) b = mid; else bottom = mid;
      } catch { b = mid; } // pruned region -> treat as boundary
    }
    const blk = await rpc('eth_getBlockByNumber', ['0x' + b.toString(16), false]);
    console.log(RPC, 'deploy block', b.toString(), new Date(Number(blk.timestamp) * 1000).toISOString());
  } catch (e) {
    console.log(RPC, 'ERR', String(e.message).slice(0, 80));
  }
}
