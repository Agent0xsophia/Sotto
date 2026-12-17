// Generates testnet-only Ethereum/BSC wallets with Node built-ins (no dependencies).
// Output goes to secrets/wallets.testnet.json. Never commit that file.
import { createECDH, createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { join } from "node:path";

const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

const keccak256 = (buf) => createHash("KECCAK-256").update(buf).digest();

function toChecksumAddress(addrHex) {
  const lower = addrHex.toLowerCase();
  const hash = keccak256(Buffer.from(lower)).toString("hex");
  let out = "0x";
  for (let i = 0; i < lower.length; i++) {
    out += parseInt(hash[i], 16) >= 8 ? lower[i].toUpperCase() : lower[i];
  }
  return out;
}

function makeWallet() {
  let pk;
  do {
    pk = randomBytes(32);
  } while (BigInt("0x" + pk.toString("hex")) === 0n || BigInt("0x" + pk.toString("hex")) >= SECP256K1_N);
  const ecdh = createECDH("secp256k1");
  ecdh.setPrivateKey(pk);
  const pub = ecdh.getPublicKey(null, "uncompressed"); // 65 bytes, 0x04 prefix
  const addr = keccak256(pub.subarray(1)).subarray(12);
  return {
    privateKey: "0x" + pk.toString("hex"),
    address: toChecksumAddress(addr.toString("hex")),
  };
}

const roles = [
  { id: "supplier", label: "Supplier / finance manager (creates programs, pays rebates)" },
  { id: "buyer-a", label: "Buyer A (submits encrypted volume)" },
  { id: "buyer-b", label: "Buyer B (submits encrypted volume)" },
  { id: "buyer-c", label: "Buyer C (submits encrypted volume)" },
  { id: "auditor", label: "Auditor (receives time-limited read grant)" },
];

const root = join(process.cwd(), "secrets");
const file = join(root, "wallets.testnet.json");
if (existsSync(file)) {
  console.error("secrets/wallets.testnet.json already exists. Refusing to overwrite. Delete it first if you really want new wallets.");
  process.exit(1);
}
mkdirSync(root, { recursive: true });
const wallets = roles.map((r) => ({ ...r, ...makeWallet(), network: "BSC testnet (chain 97)", createdAt: new Date().toISOString() }));
writeFileSync(file, JSON.stringify({ warning: "TESTNET ONLY. These keys hold no value. Never use on mainnet. Never commit.", wallets }, null, 2), { mode: 0o600 });
try { chmodSync(file, 0o600); } catch {}

console.log("Created " + wallets.length + " testnet wallets in secrets/wallets.testnet.json\n");
console.log("role\taddress");
for (const w of wallets) console.log(w.id + "\t" + w.address);
