import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const art = JSON.parse(fs.readFileSync(`${root}/contracts/artifacts/contracts/Sotto.sol/Sotto.json`, "utf8"));
const keep = new Set([
  "createProgram",
  "addBuyer",
  "acceptRecord",
  "certify",
  "fund",
  "recordOf",
  "policy",
  "asset",
  "grantAuditor",
  "revokeAuditor",
  "finalize",
  "revealTotal",
  "getProgram",
  "getBuyer",
  "getBuyers",
  "isGrantActive",
  "programCount",
  "MAX_TIERS",
  "MAX_VOLUME",
  "auditorGrants",
  "payRebate",
]);
const abi = art.abi.filter((x) => x.type === "event" || keep.has(x.name));
fs.mkdirSync(`${root}/api/src`, { recursive: true });
fs.writeFileSync(
  `${root}/api/src/abi.ts`,
  `// Generated from contracts/artifacts (Sotto.sol) by tools/gen-abi.mjs. Do not edit by hand.\nexport const sottoAbi = ${JSON.stringify(abi, null, 2)} as const;\nexport const SOTTO_ADDRESS = '0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb' as const;\n`,
  "utf8",
);
console.log("abi entries", abi.length, [...new Set(abi.map((x) => x.type + ":" + (x.name ?? "")))].join(" "));
