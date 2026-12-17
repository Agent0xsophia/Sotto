// One-off: make every identifier, file and doc say "Sotto" only.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const skip = /(node_modules|\.ref|artifacts|[\\/]cache|[\\/]types|\.git|secrets|package-lock)/;

// file renames (git mv so history follows)
const moves = [
  ['contracts/contracts/Sotto.sol', 'contracts/contracts/Sotto.sol'],
  ['contracts/test/Sotto.ts', 'contracts/test/Sotto.test.ts'],
  ['contracts/ignition/modules/Sotto.ts', 'contracts/ignition/modules/Sotto.ts'],
];
for (const [a, b] of moves) {
  if (fs.existsSync(path.join(root, a))) {
    execSync(`git -c safe.directory=C:/Users/user/Downloads/Sotto mv "${a}" "${b}"`, { cwd: root });
    console.log('mv', a, '->', b);
  }
}

const repl = [
  [/\bSottoRebateEngine\b/g, 'Sotto'],
  [/Sotto - confidential volume rebates/g, 'Sotto - confidential volume rebates'],
  [/\bsoto-contracts\b/g, 'sotto-contracts'],
  [/Sotto contracts - confidential volume rebates/g, 'Sotto contracts - confidential volume rebates'],
  [/Rebate ?Rail(?:[/ ]?[Pp]roduct|[/ ]?[Ll]anding)?/g, 'Sotto'],
  [/Sotto/g, 'Sotto'],
  [/Sotto/g, 'Sotto'],
  [/\bSoto\b/g, 'Sotto'],
];

function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (skip.test(p + (f === 'cache' || f === 'types' ? '\\' : ''))) continue;
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p);
    else if (/\.(sol|ts|tsx|mjs|js|json|md|css|html|example|ya?ml)$|\.env\.example$/.test(f)) {
      let t = fs.readFileSync(p, 'utf8');
      const before = t;
      for (const [re, to] of repl) t = t.replace(re, to);
      if (t !== before) { fs.writeFileSync(p, t, 'utf8'); console.log('edit', path.relative(root, p)); }
    }
  }
}
walk(root);
