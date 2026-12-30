// Archived deployment #4 fixture. V2 uses contracts/scripts/e2e-testnet.mjs.
if(process.env.RUN_LEGACY_SOTTO!=="yes")throw new Error("Archived #4 script disabled. Use the V2 suite.");
// Runs the Sotto Attack lab in a real browser against the deployed site and the live BSC testnet contract.
// Usage: node tools/attack.mjs [url]   (default: https://sottolabs.vercel.app)
// Creates a fresh attack programme (Buyer B never submits, Buyer C submits a real sealed volume), then drives every
// Attack lab check through the UI and records the contract's own revert reason. Writes docs/attack.md and .json.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "contracts", "package.json"));
const puppeteer = require(join(process.env.APPDATA, "npm", "node_modules", "puppeteer-core"));
const { privateKeyToAccount } = require("viem/accounts");
const { createWalletClient, createPublicClient, http } = require("viem");
const { bscTestnet } = require("viem/chains");

const URL_ = process.argv[2] ?? "https://sottolabs.vercel.app";
const RPC = "https://bsc-testnet-rpc.publicnode.com";
const SOTTO = "0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb";
const DEADLINE_DAYS = "0.0035"; // about 302 s, enough for two in-browser encryptions (about 70 s each)
const ATTACK_VOLUME = "500000"; // $500,000, encrypted in Buyer C's browser

const wallets = JSON.parse(readFileSync(join(root, "secrets", "wallets.testnet.json"), "utf8"));
const list = Array.isArray(wallets) ? wallets : wallets.wallets;
const pick = (re) => privateKeyToAccount(list.find((x) => re.test(x.label ?? x.name ?? "")).privateKey);
const supplier = pick(/Supplier/);
const buyerB = pick(/Buyer B/);
const buyerC = pick(/Buyer C/);
const accounts = new Map([
  [supplier.address.toLowerCase(), supplier],
  [buyerB.address.toLowerCase(), buyerB],
  [buyerC.address.toLowerCase(), buyerC],
]);

const pub = createPublicClient({ chain: bscTestnet, transport: http(RPC) });
const sup = createWalletClient({ account: supplier, chain: bscTestnet, transport: http(RPC) });

const ABI = [
  { name: "finalize", type: "function", stateMutability: "nonpayable", inputs: [{ name: "programId", type: "uint256" }], outputs: [] },
  { name: "getProgram", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "address" }, { type: "uint64" }, { type: "uint8" }, { type: "bool" }, { type: "bool" }, { type: "uint64" }, { type: "uint256" }, { type: "bytes32" }] },
];
const EXPECT = {
  forge: "A registered buyer (Buyer B, who has not submitted) sends a random ciphertext handle with a made-up input proof.",
  late: "The same buyer tries to submit after the deadline.",
  grant: "The supplier tries to grant an auditor access to Buyer C’s rebate.",
  payout: "A stranger tries to trigger the cUSD payout for Buyer C.",
  tamper: "The genuine total and decryption proof from the Zama key management service are reused with a total 100 cents higher.",
  reveal: "Anyone tries to overwrite the already revealed total.",
  steal: "The supplier’s wallet (not entitled) asks the Zama relayer to decrypt Buyer C’s rebate.",
};

const log = { startedAt: new Date().toISOString(), url: URL_, checks: [], txs: [], errors: [] };
const say = (m) => console.log(m);
const step = (name, data = {}) => { log.steps = [...(log.steps ?? []), { name, at: new Date().toISOString(), ...data }]; say(`[${new Date().toISOString().slice(11, 19)}] ${name}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const userDataDir = join(tmpdir(), `sotto-attack-lab-${Date.now()}`);
let bridgeAccount = supplier.address;

const shim = (RPC, SUPPLIER) => {
  const saved = (() => { try { return localStorage.getItem("__sotto_shim_addr"); } catch { return null; } })();
  const state = { address: saved || SUPPLIER, listeners: {} };
  const emit = (ev, arg) => (state.listeners[ev] || []).forEach((cb) => cb(arg));
  const rpc = async (method, params) => {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params: params ?? [] }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message || "rpc error"); e.code = j.error.code; throw e; }
    return j.result;
  };
  const bridge = async (name, params) => {
    const out = JSON.parse(await window.__sottoBridge(JSON.stringify({ name, params })));
    if (out.error) throw Object.assign(new Error(out.error.message || out.error), { code: out.error.code });
    return out.result;
  };
  const provider = {
    isSottoTestWallet: true,
    get selectedAddress() { return state.address; },
    on(ev, cb) { (state.listeners[ev] ||= []).push(cb); },
    addListener(ev, cb) { provider.on(ev, cb); },
    removeListener(ev, cb) { state.listeners[ev] = (state.listeners[ev] || []).filter((x) => x !== cb); },
    off(ev, cb) { provider.removeListener(ev, cb); },
    async request({ method, params }) {
      switch (method) {
        case "eth_chainId": return "0x61";
        case "net_version": return "97";
        case "eth_requestAccounts": case "eth_accounts": return [state.address];
        case "wallet_switchEthereumChain": case "wallet_addEthereumChain": return null;
        case "personal_sign": case "eth_signTypedData_v4": case "eth_signTypedData": return bridge(method, params);
        case "eth_sendTransaction": {
          const h = await bridge("eth_sendTransaction", params);
          (window.__sottoTxs ||= []).push({ hash: h, at: Date.now() });
          return h;
        }
        default: return rpc(method, params);
      }
    },
  };
  window.__sottoSetAccount = (addr) => {
    state.address = addr;
    try { localStorage.setItem("__sotto_shim_addr", addr); } catch {}
    emit("accountsChanged", [addr]);
  };
  Object.defineProperty(window, "ethereum", { value: provider, writable: true, configurable: true });
};

const setupBridge = async (page) => {
  page.on("pageerror", (e) => { log.errors.push("pageerror: " + e.message); });
  page.on("console", (m) => { if (m.type() === "error") log.errors.push("console: " + m.text().slice(0, 300)); });
  await page.evaluateOnNewDocument(shim, RPC, supplier.address);
  await page.exposeFunction("__sottoBridge", async (payload) => {
    const { name, params } = JSON.parse(payload);
    try {
      const addrOf = (a) => accounts.get(String(a || bridgeAccount).toLowerCase());
      if (name === "personal_sign") {
        const acc = addrOf(params[1]);
        return JSON.stringify({ result: await acc.signMessage({ message: { raw: params[0] } }) });
      }
      if (name === "eth_signTypedData_v4" || name === "eth_signTypedData") {
        const acc = addrOf(params[0]);
        const td = typeof params[1] === "string" ? JSON.parse(params[1]) : params[1];
        const types = { ...td.types };
        delete types.EIP712Domain;
        return JSON.stringify({ result: await acc.signTypedData({ domain: td.domain, types, primaryType: td.primaryType, message: td.message }) });
      }
      if (name === "eth_sendTransaction") {
        const tx = params[0];
        const acc = accounts.get(String(tx.from).toLowerCase());
        if (!acc) throw new Error("unknown account " + tx.from);
        const hash = await createWalletClient({ account: acc, chain: bscTestnet, transport: http(RPC) }).sendTransaction({
          to: tx.to, data: tx.data, value: tx.value ? BigInt(tx.value) : 0n,
          gas: tx.gas ? BigInt(tx.gas) : undefined, maxFeePerGas: tx.maxFeePerGas ? BigInt(tx.maxFeePerGas) : undefined,
          maxPriorityFeePerGas: tx.maxPriorityFeePerGas ? BigInt(tx.maxPriorityFeePerGas) : undefined,
          nonce: tx.nonce ? Number(BigInt(tx.nonce)) : undefined,
        });
        log.txs.push({ from: acc.address, hash, to: tx.to, fn: tx.data?.slice(0, 10), at: new Date().toISOString() });
        say(`  tx ${hash} from ${acc.address.slice(0, 8)} (${tx.data?.slice(0, 10)})`);
        return JSON.stringify({ result: hash });
      }
      throw new Error("unsupported bridge method " + name);
    } catch (e) {
      return JSON.stringify({ error: { message: String(e.shortMessage || e.message), code: 4001 } });
    }
  });
};

async function clickText(page, text, sel = "button,a,[role=button]") {
  const ok = await page.evaluate((t, s) => {
    const el = [...document.querySelectorAll(s)].find((e) => (e.textContent || "").trim().includes(t) && e.offsetParent !== null);
    if (!el) return false;
    el.scrollIntoView({ block: "center" });
    el.click();
    return true;
  }, text, sel);
  if (!ok) throw new Error(`button not found: ${text} | errors: ${log.errors.slice(-5).join(" || ")}`);
}
async function waitText(page, text, timeout = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if ((await page.content()).includes(text)) return true;
    await sleep(1000);
  }
  throw new Error(`timed out waiting for text: ${text}`);
}
async function setInput(page, index, value) {
  const ok = await page.evaluate((i, v) => {
    const el = document.querySelectorAll("input")[i];
    if (!el) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }, index, value);
  if (!ok) throw new Error(`input ${index} not found`);
}
async function setTextarea(page, value) {
  await page.evaluate((v) => {
    const el = document.querySelector("textarea");
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}
const switchAccount = (page, addr) => page.evaluate((a) => window.__sottoSetAccount(a), addr);

const prog = async (id) => pub.readContract({ address: SOTTO, abi: ABI, functionName: "getProgram", args: [BigInt(id)] });

async function openLab(page, id) {
  await page.goto(`${URL_}/attack?programme=${id}`, { waitUntil: "networkidle2" });
  await waitText(page, "Buyer under attack", 30000);
  const shown = await page.evaluate(() => {
    const dt = [...document.querySelectorAll("dt")].find((d) => d.textContent.trim() === "Programme");
    return dt?.nextElementSibling?.textContent.trim();
  });
  if (shown !== "#" + id) throw new Error("Attack lab target is " + shown + ", expected #" + id);
  await sleep(2500);
}

/** Clicks Run in the panel whose title contains `title` and reads the verdict line. */
async function runCheck(page, key, title) {
  const found = await page.evaluate((t) => {
    const h = [...document.querySelectorAll("h2,h3")].find((x) => x.textContent.trim().includes(t));
    if (!h) return "no panel";
    let el = h;
    while (el && !el.querySelector("button")) el = el.parentElement;
    const b = [...el.querySelectorAll("button")].find((x) => x.textContent.trim().includes("Run") || x.textContent.trim().includes("Try to decrypt"));
    if (!b) return "no button";
    if (b.disabled) return "disabled";
    b.click();
    return "ok";
  }, title);
  if (found !== "ok") {
    log.checks.push({ id: key, title, state: "not available (" + found + ")", expected: EXPECT[key] });
    step(`check not available: ${title} (${found})`);
    return;
  }
  const verdict = await page.waitForFunction((t) => {
    const h = [...document.querySelectorAll("h2,h3")].find((x) => x.textContent.trim().includes(t));
    let el = h;
    while (el && !el.querySelector("button")) el = el.parentElement;
    const m = el && el.innerText.match(/(Blocked|Not blocked|Error|Leak):\s*([^\n]+)/);
    return m ? { state: m[1], detail: m[2] } : null;
  }, { timeout: 180000, polling: 1000 }, title);
  const r = await verdict.jsonValue();
  log.checks.push({ id: key, title, state: r.state, detail: r.detail, expected: EXPECT[key], at: new Date().toISOString() });
  step(`${title}: ${r.state} (${r.detail})`);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  userDataDir,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1280,900"],
  protocolTimeout: 300000,
});
let page;
const makePage = async () => {
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 900 });
  await setupBridge(p);
  return p;
};
try {
  page = await makePage();
  await page.goto(URL_, { waitUntil: "networkidle2" });
  await waitText(page, "Create a program", 20000);
  step("wallet detected as supplier", { address: supplier.address });

  // Attack target: a fresh programme with two buyers. Buyer C submits a real sealed volume; Buyer B never submits.
  await page.goto(URL_ + "/create", { waitUntil: "networkidle2" });
  await setInput(page, 6, DEADLINE_DAYS);
  await setTextarea(page, `${buyerB.address}\n${buyerC.address}`);
  await clickText(page, "Encrypt tiers and create programme");
  await page.waitForFunction(() => /\/programs\/\d+$/.test(location.pathname), { timeout: 240000, polling: 500 });
  const id = Number(page.url().match(/programs\/(\d+)$/)[1]);
  log.programId = id;
  step("attack programme created", { id, buyers: [buyerB.address, buyerC.address] });

  await switchAccount(page, buyerC.address);
  await page.goto(`${URL_}/programs/${id}`, { waitUntil: "networkidle2" });
  await waitText(page, "Your buyer panel", 20000);
  await setInput(page, 0, ATTACK_VOLUME);
  await clickText(page, "Seal and submit");
  await waitText(page, "Your volume is sealed", 180000);
  step("buyer C submitted a real sealed volume", { volume: ATTACK_VOLUME });

  const deadline = Number((await prog(id))[1]);
  log.deadline = deadline;
  await switchAccount(page, supplier.address);

  // Phase 1: open programme.
  await openLab(page, id);
  await runCheck(page, "forge", "Submit a forged encrypted volume");
  await runCheck(page, "grant", "Supplier opens a buyer");
  await runCheck(page, "payout", "Pay a rebate from a wallet that is not the supplier");

  // Phase 2: after the deadline. A fresh tab, because a long idle tab can be discarded by headless Chrome.
  const waitS = deadline + 10 - Math.floor(Date.now() / 1000);
  if (waitS > 0) { step(`waiting ${waitS}s for the deadline`); await sleep(waitS * 1000); }
  await page.close().catch(() => {});
  page = await makePage();
  await page.goto(URL_, { waitUntil: "networkidle2" });
  await switchAccount(page, supplier.address);
  await openLab(page, id);
  await runCheck(page, "late", "Submit a volume after the deadline");

  // Phase 3: close (seal the total), then try to inflate it by replaying a genuine proof.
  const fh = await sup.writeContract({ address: SOTTO, abi: ABI, functionName: "finalize", args: [BigInt(id)], chain: bscTestnet });
  log.txs.push({ from: supplier.address, hash: fh, fn: "finalize", at: new Date().toISOString() });
  say(`  tx ${fh} finalize`);
  await pub.waitForTransactionReceipt({ hash: fh });
  step("supplier closed the programme (finalize)", { hash: fh });
  await openLab(page, id);
  await runCheck(page, "tamper", "Inflate the published total with a genuine proof");

  // Phase 4: the honest reveal, then try to overwrite it, then try to decrypt a buyer's rebate.
  await page.goto(`${URL_}/programs/${id}`, { waitUntil: "networkidle2" });
  await waitText(page, "Reveal total", 30000);
  await clickText(page, "Reveal total");
  await page.waitForFunction(() => /Programme total[\s\S]{0,200}?\$[\d,]+/.test(document.body.innerText), { timeout: 120000, polling: 1000 });
  const p2 = await prog(id);
  log.revealedTotal = Number(p2[5]);
  step("total revealed publicly", { cents: Number(p2[5]) });
  await openLab(page, id);
  await runCheck(page, "reveal", "Overwrite an already revealed total");
  await runCheck(page, "steal", "Decrypt another buyer");
} catch (e) {
  log.error = String(e.message ?? e);
  say("ERROR: " + log.error);
  try { log.pageText = (await page.evaluate(() => document.body.innerText)).slice(0, 1500); say("page text:\n" + log.pageText); } catch {}
  if (log.errors.length) say("page errors:\n" + log.errors.join("\n"));
} finally {
  await browser.close();
}

const ran = log.checks.filter((c) => ["Blocked", "Not blocked", "Error", "Leak"].includes(c.state));
const allBlocked = ran.length === 7 && ran.every((c) => c.state === "Blocked") && log.errors.length === 0;
log.passed = allBlocked;
log.finishedAt = new Date().toISOString();
writeFileSync(join(root, "docs", "attack-lab-run.json"), JSON.stringify(log, null, 2));
const rows = log.checks.map((c) => `| ${c.title} | ${c.expected} | ${c.state} | \`${c.detail ?? ""}\` |`).join("\n");
const txRows = log.txs.map((t) => `| \`${t.hash}\` | ${t.from} | \`${t.fn}\` | [BscScan](https://testnet.bscscan.com/tx/${t.hash}) |`).join("\n");
writeFileSync(
  join(root, "docs", "attack-lab.md"),
  `# Attack lab against the live contract

Run ${log.startedAt} against ${log.url}. Headless Chrome with an injected EIP-1193 wallet signing with the testnet test wallets (no MetaMask). Each write is an on-chain dry run (\`eth_call\`) from the real attacker address; nothing is sent and no gas is spent. The contract's own revert reason is shown.

Attack programme #${log.programId ?? "?"} (Buyer B never submits, Buyer C submits a real sealed $500,000 volume). Revealed total ${log.revealedTotal !== undefined ? "$" + (log.revealedTotal / 100).toLocaleString("en-US") : "?"}.

Result: **${log.passed ? "PASS: 7 of 7 blocked" : "FAIL"}**${log.error ? ` (${log.error})` : ""}

| Attack | What the attacker does | Verdict | Contract response |
|---|---|---|---|
${rows}

## Transactions sent to set up the target

| Hash | From | Selector | Explorer |
|---|---|---|---|
${txRows}

## Steps

${(log.steps ?? []).map((s) => `- ${s.at} ${s.name} ${JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => !["name", "at"].includes(k))))}`).join("\n")}
${log.errors.length ? `\n## Page errors\n\n${log.errors.map((e) => "- " + e).join("\n")}\n` : ""}`,
);
say(log.passed ? "PASS" : "FAIL (see docs/attack.md)");
process.exit(log.passed ? 0 : 1);
