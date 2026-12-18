import fs from 'node:fs';
import path from 'node:path';
const root = 'C:/Users/user/Downloads/Rebaterail';
const OLD = '0x529d7447f2881666A854A896982db1Cc8F816Ac4';
const NEW = '0x8E5133F15f7D6f20619890790499c9ec40a8Df1A';
const hits = [];
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (/node_modules|dist|\.git|artifacts|cache|\.ref|ignition\/deployments/.test(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx?|mjs|md|json|example)$|\.env/.test(e.name) && !p.includes('swap-address2')) {
      const t = fs.readFileSync(p, 'utf8');
      if (t.includes(OLD)) { hits.push(p.replace(root, '')); fs.writeFileSync(p, t.split(OLD).join(NEW), 'utf8'); }
    }
  }
}
walk(root);
// chain.ts: new ABI entries, getBuyer returns 6 values, token address
const c = `${root}/web/src/lib/chain.ts`;
let t = fs.readFileSync(c, 'utf8');
t = t.replace('"function getBuyer(uint256 programId, address buyer) view returns (bool joined, bool computed, bytes32 volumeHandle, bytes32 rebateHandle)"',
  '"function getBuyer(uint256 programId, address buyer) view returns (bool joined, bool computed, bytes32 volumeHandle, bytes32 rebateHandle, bool paid, address paidToken)"')
 .replace('  "function finalize(uint256 programId)",', '  "function payRebate(uint256 programId, address buyer, address token)",\n  "function finalize(uint256 programId)",')
 .replace('  "event AuditorRevoked(uint256 programId, address buyer, address auditor)",', '  "event AuditorRevoked(uint256 programId, address buyer, address auditor)",\n  "event RebatePaid(uint256 indexed programId, address indexed buyer, address indexed token, bytes32 rebateHandle)",')
 .replace('export const FHE_CHAIN = fheBsc;', `/** Testnet confidential stablecoin (ConfidentialUSDMock), balances and transfers encrypted. */
export const CUSD_ADDRESS = (import.meta.env.VITE_CUSD_ADDRESS ??
  "0xC4FEDD9305327B88B706270046462E1154aAA590") as \`0x\${string}\`;

export const cusdAbi = parseAbi([
  "function mint(address to, externalEuint64 amount, bytes inputProof)",
  "function confidentialTransfer(address to, externalEuint64 amount, bytes inputProof)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function lastPayer(address account) view returns (address)",
]);

export const FHE_CHAIN = fheBsc;`);
fs.writeFileSync(c, t, 'utf8');
// generic writer for the token
t = fs.readFileSync(c, 'utf8');
if (!t.includes('export async function writeTo(')) {
  t += `
/** Same as write(), for any contract. */
export async function writeTo(
  client: { writeContract: (...a: any[]) => Promise<\`0x\${string}\`> },
  address: \`0x\${string}\`,
  abi: readonly unknown[],
  params: { functionName: string; args: readonly unknown[] },
): Promise<\`0x\${string}\`> {
  return client.writeContract({ address, abi, ...params });
}
`;
  fs.writeFileSync(c, t, 'utf8');
}
console.log(hits.join('\n'));
