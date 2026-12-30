// Use the pinned viem dependency in contracts. Never reuse these credentials elsewhere.
import { mkdirSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const { generatePrivateKey, privateKeyToAccount } = createRequire(
  new URL("../contracts/package.json", import.meta.url),
)("viem/accounts");
function makeWallet() {
  const privateKey = generatePrivateKey();
  return { privateKey, address: privateKeyToAccount(privateKey).address };
}
const roles = [
  { id: "supplier", label: "Supplier / finance manager (creates programs, pays rebates)" },
  { id: "issuer", label: "Sales issuer" },
  { id: "buyer-a", label: "Buyer A (accepts sales record)" },
  { id: "buyer-b", label: "Buyer B (accepts sales record)" },
  { id: "buyer-c", label: "Buyer C (accepts sales record)" },
  { id: "auditor", label: "Auditor (permanent disclosure)" },
];

const root = join(process.cwd(), "secrets");
const file = join(root, "wallets.testnet.json");
if (existsSync(file)) {
  console.error(
    "secrets/wallets.testnet.json already exists. Refusing to overwrite. Delete it first if you really want new wallets.",
  );
  process.exit(1);
}
mkdirSync(root, { recursive: true });
const wallets = roles.map((r) => ({
  ...r,
  ...makeWallet(),
  network: "BSC testnet (chain 97)",
  createdAt: new Date().toISOString(),
}));
writeFileSync(
  file,
  JSON.stringify(
    { warning: "TESTNET ONLY. These keys hold no value. Never use on mainnet. Never commit.", wallets },
    null,
    2,
  ),
  { mode: 0o600, flag: "wx" },
);
try {
  chmodSync(file, 0o600);
} catch {}

console.log("Created " + wallets.length + " testnet wallets in secrets/wallets.testnet.json\n");
console.log("role\taddress");
for (const w of wallets) console.log(w.id + "\t" + w.address);
