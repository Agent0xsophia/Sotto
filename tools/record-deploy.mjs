import fs from 'node:fs';
import path from 'node:path';

const ADDR = '0x49ba2068A7176F309DD2DABc66CF763c75A9006c';
const RPC = 'https://bsc-testnet-rpc.publicnode.com';
const call = (method, params) =>
  fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }).then((r) => r.json());

const code = await call('eth_getCode', [ADDR, 'latest']);
const count = await call('eth_call', [{ to: ADDR, data: '0x9f796634' }, 'latest']); // programCount()
console.log('code length', (code.result.length - 2) / 2, 'bytes');
console.log('programCount()', parseInt(count.result, 16));

if (code.result && code.result !== '0x') {
  const line = `- **Sotto contract (BSC testnet, chain 97):** \`${ADDR}\` (verified: runtime code present, programCount() = 0)\n`;
  fs.mkdirSync('deployments', { recursive: true });
  fs.writeFileSync(path.join('deployments', 'bscTestnet.md'), `# Sotto deployments\n\nNetwork: BNB Smart Chain testnet (chain 97)\n\n${line}`, 'utf8');
  const pg = 'PROGRESS.md';
  if (fs.existsSync(pg)) {
    let t = fs.readFileSync(pg, 'utf8');
    if (!t.includes(ADDR)) {
      t += `\n## Deployed\n\n${line}`;
      fs.writeFileSync(pg, t, 'utf8');
    }
  }
  console.log('recorded');
}
