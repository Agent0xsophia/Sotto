import fs from 'node:fs';
import path from 'node:path';

const src = [
  'import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";',
  '',
  '// Deploys the Sotto contract. One deployment serves many suppliers.',
  'export default buildModule("Sotto", (m) => {',
  '  const sotto = m.contract("Sotto");',
  '  return { sotto };',
  '});',
  '',
].join('\n');
fs.writeFileSync(path.resolve('contracts/ignition/modules/Sotto.ts'), src, 'utf8');
console.log('module rewritten');

const skip = /(node_modules|\.ref|artifacts|[\\/]cache|[\\/]types|\.git|secrets|package-lock)/;
function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (skip.test(p)) continue;
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p);
    else if (/\.(sol|ts|tsx|mjs|js|json|md|css|html|example)$/.test(f)) {
      const b = fs.readFileSync(p);
      if (b.length < 5 || b.toString('utf8').includes('\uFFFD')) console.log('CORRUPT', p, b.length);
    }
  }
}
walk('.');
console.log('scan done');
