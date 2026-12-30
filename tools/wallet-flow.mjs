// Archived deployment #4 fixture. V2 uses contracts/scripts/e2e-testnet.mjs.
if(process.env.RUN_LEGACY_SOTTO!=="yes")throw new Error("Archived #4 script disabled. Use the V2 suite.");
// Real-browser end-to-end test of the Sotto web app against BNB Smart Chain testnet.
// Drives headless Chrome on the deployed site (or a local URL) with an injected
// EIP-1193 wallet shim that signs and sends with the test wallets in secrets/.
// Usage: node tools/wallet-flow.mjs [url]   (default: the Vercel deployment)
// Writes docs/wallet-flow.md and a JSON log with every transaction hash.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "contracts", "package.json"));
const puppeteer = require(join(process.env.APPDATA, "npm", "node_modules", "puppeteer-core"));
const { privateKeyToAccount } = require("viem/accounts");
const { createWalletClient, http, createPublicClient } = require("viem");
const { bscTestnet } = require("viem/chains");

const URL_ = process.argv[2] ?? "https://sotto-web-eight.vercel.app";
const RPC = "https://bsc-testnet-rpc.publicnode.com";
const SOTTO = "0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb";
const DEADLINE_DAYS = "0.003"; // about 4.3 minutes
const VOLUME = "2000000"; // $2,000,000 -> tier 2 (4%) -> rebate $80,000.00

const wallets = JSON.parse(readFileSync(join(root, "secrets", "wallets.testnet.json"), "utf8"));
const list = Array.isArray(wallets) ? wallets : wallets.wallets;
const pick = (re) => {
  const w = list.find((x) => re.test(x.label ?? x.name ?? ""));
  return privateKeyToAccount(w.privateKey);
};
const supplier = pick(/Supplier/);
const buyerA = pick(/Buyer A/);
const accounts = new Map([[supplier.address.toLowerCase(), supplier], [buyerA.address.toLowerCase(), buyerA]]);

const pub = createPublicClient({ chain: bscTestnet, transport: http(RPC) });
const walletClients = new Map([...accounts.values()].map((a) => [a.address.toLowerCase(), createWalletClient({ account: a, chain: bscTestnet, transport: http(RPC) })]));

const log = { startedAt: new Date().toISOString(), url: URL_, steps: [], txs: [], errors: [] };
const say = (m) => { console.log(m); };
const step = (name, data = {}) => { log.steps.push({ name, at: new Date().toISOString(), ...data }); say(`[${new Date().toISOString().slice(11, 19)}] ${name}`); };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const userDataDir = join(tmpdir(), `sotto-wallet-flow-${Date.now()}`);

let current = supplier.address;
let bridgeAccount = supplier.address;

const shim = (RPC, SOTTO, SUPPLIER) => {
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
        case "wallet_switchEthereumChain": return null;
        case "wallet_addEthereumChain": return null;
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
  void SOTTO;
};

async function clickText(page, text, sel = "button,a,[role=button]") {
  const ok = await page.evaluate((t, s) => {
    const el = [...document.querySelectorAll(s)].find((e) => (e.textContent || "").trim().includes(t) && e.offsetParent !== null);
    if (!el) return false;
    el.scrollIntoView({ block: "center" });
    el.click();
    return true;
  }, text, sel);
  if (!ok) {
    const info = await page.evaluate(() => ({ body: document.body.innerText.slice(0, 300), eth: typeof window.ethereum, bridge: typeof window.__sottoBridge }));
    throw new Error(`button not found: ${text} | page: ${JSON.stringify(info)} | errors: ${log.errors.slice(-5).join(" || ")}`);
  }
}
async function waitText(page, text, timeout = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const html = await page.content();
    if (html.includes(text)) return true;
    await sleep(1000);
  }
  throw new Error(`timed out waiting for text: ${text}`);
}
async function setInput(page, index, value) {
  const ok = await page.evaluate((i, v) => {
    const el = document.querySelectorAll("input")[i];
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }, index, value);
  if (!ok) throw new Error(`input ${index} not found`);
}
async function setTextarea(page, value) {
  await page.evaluate((v) => {
    const el = document.querySelector("textarea");
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}
async function switchAccount(page, addr) {
  await page.evaluate((a) => window.__sottoSetAccount(a), addr);
}
const errText = async (page) => {
  const t = await page.evaluate(() => [...document.querySelectorAll("[role=alert], .text-\\[var\\(--danger\\)\\]")].map((e) => e.textContent.trim()).join(" | "));
  return t;
};
const BAL_RE = /^[\d,]+\.\d{2} cUSD$/;
async function readBalance(page) {
  await waitText(page, "Decrypt my balance", 20000);
  await clickText(page, "Decrypt my balance");
  await page.waitForFunction((src) => [...document.querySelectorAll("span")].some((s) => new RegExp(src).test(s.textContent.trim())), { timeout: 90000, polling: 1000 }, BAL_RE.source);
  return page.evaluate((src) => [...document.querySelectorAll("span")].map((s) => s.textContent.trim()).find((t) => new RegExp(src).test(t)), BAL_RE.source);
}
const toCents = (s) => Math.round(parseFloat(s.replace(/[^\d.]/g, "")) * 100);
const fmt = (c) => (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " cUSD";

const setupBridge = async (page) => {
  page.on("pageerror", (e) => { log.errors.push("pageerror: " + e.message); });
  page.on("console", (m) => { if (m.type() === "error") log.errors.push("console: " + m.text().slice(0, 300)); });
  await page.evaluateOnNewDocument(shim, RPC, SOTTO, supplier.address);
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
        const wc = walletClients.get(acc.address.toLowerCase());
        const hash = await wc.sendTransaction({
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
  // 1. Connect as supplier
  await page.goto(URL_, { waitUntil: "networkidle2" });
  await waitText(page, "Create a program", 20000);
  step("wallet detected as supplier (eth_accounts on load)", { address: supplier.address });

  // 2. Create programme (3 default tiers, short deadline, Buyer A added)
  await page.goto(URL_ + "/create", { waitUntil: "networkidle2" });
  await setInput(page, 6, DEADLINE_DAYS);
  await setTextarea(page, buyerA.address);
  step("form filled", { deadlineDays: DEADLINE_DAYS, buyer: buyerA.address });
  await clickText(page, "Encrypt tiers and create programme");
  await waitText(page, "Encrypting tiers", 30000).catch(() => {});
  step("browser encryption started (Zama SDK)");
  await page.waitForFunction(() => /\/programs\/\d+$/.test(location.pathname), { timeout: 240000, polling: 500 });
  const id = Number(page.url().match(/programs\/(\d+)$/)[1]);
  log.programId = id;
  step("programme created", { id });
  await sleep(3000);

  const prog = await pub.readContract({ address: SOTTO, abi: [{ name: "getProgram", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "address" }, { type: "uint64" }, { type: "uint8" }, { type: "bool" }, { type: "bool" }, { type: "uint64" }, { type: "uint256" }, { type: "bytes32" }] }], functionName: "getProgram", args: [BigInt(id)] });
  const deadline = Number(prog[1]);
  log.deadline = deadline;
  step("on-chain state after create", { supplier: prog[0], deadline, tierCount: Number(prog[2]), buyerCount: Number(prog[6]) });

  // 3. Buyer A submits sealed volume
  await switchAccount(page, buyerA.address);
  await page.goto(`${URL_}/programs/${id}`, { waitUntil: "networkidle2" });
  await waitText(page, "Your buyer panel", 20000);
  await setInput(page, 0, VOLUME);
  await clickText(page, "Seal and submit");
  await waitText(page, "Your volume is sealed", 180000);
  step("buyer submitted sealed volume", { volume: VOLUME });
  await page.reload({ waitUntil: "networkidle2" });
  await waitText(page, "Decrypt mine", 60000);
  await clickText(page, "Decrypt mine");
  await page.waitForFunction(() => /80,000/.test(document.body.innerText) || /(Request rejected|Not enough|Sotto:|Signature)/.test(document.body.innerText), { timeout: 120000, polling: 1000 }).catch(() => {});
  const seen = await page.evaluate(() => document.body.innerText);
  if (!/80,000/.test(seen)) {
    throw new Error("rebate not decrypted | visible: " + seen.slice(0, 600) + " | errors: " + log.errors.slice(-5).join(" || "));
  }
  log.buyerRebate = "$80,000";
  step("buyer decrypted own rebate", { rebate: "$80,000" });
  const balBefore = await readBalance(page);
  log.buyerBalanceBefore = balBefore;
  step("buyer decrypted cUSD balance before payout", { balance: balBefore });

  // 4. Wait for deadline, close, reveal, pay
  const waitS = deadline + 8 - Math.floor(Date.now() / 1000);
  if (waitS > 0) { step(`waiting ${waitS}s for the deadline`); await sleep(waitS * 1000); }
  // A long idle tab can be discarded by headless Chrome; start phase 4 with a fresh tab.
  await page.close().catch(() => {});
  page = await makePage();
  await page.goto(`${URL_}/programs/${id}`, { waitUntil: "networkidle2" });
  await switchAccount(page, supplier.address);
  await waitText(page, "Close and seal total", 20000);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Close and seal total") && !b.disabled), { timeout: 60000, polling: 1000 });
  await clickText(page, "Close and seal total");
  await waitText(page, "Programme closed", 120000);
  step("supplier closed programme");
  await clickText(page, "Reveal total");
  await waitText(page, "$80,000", 120000);
  step("total revealed publicly", { total: "$80,000" });
  await clickText(page, "Pay rebate");
  await page.waitForFunction(() => [...document.querySelectorAll("span")].some((s) => s.textContent.trim() === "paid"), { timeout: 120000, polling: 1000 });
  step("supplier paid the rebate");
  const p2 = await pub.readContract({ address: SOTTO, abi: [{ name: "getProgram", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "address" }, { type: "uint64" }, { type: "uint8" }, { type: "bool" }, { type: "bool" }, { type: "uint64" }, { type: "uint256" }, { type: "bytes32" }] }], functionName: "getProgram", args: [BigInt(id)] });
  log.revealedTotal = Number(p2[5]);
  step("on-chain revealed total", { cents: Number(p2[5]), revealed: p2[4], finalized: p2[3] });

  // 5. Buyer decrypts cUSD balance
  await page.goto(`${URL_}/programs/${id}`, { waitUntil: "networkidle2" });
  await switchAccount(page, buyerA.address);
  const bal = await readBalance(page);
  log.buyerBalance = bal;
  step("buyer decrypted cUSD balance after payout", { balance: bal, before: balBefore });

  // 6. Export report CSV through the API
  const csv = await (await fetch(`https://sotto-api-ten.vercel.app/api/programmes/${id}/report.csv`)).text();
  log.csvLines = csv.trim().split("\n").length;
  step("API report.csv for the new programme", { lines: log.csvLines });

  // cUSD is confidential (ERC-7984): the balance is only readable by the buyer's own decrypt.
  // The balance is cumulative across programmes, so the payout must add exactly 80,000.00 cUSD.
  const delta = toCents(bal) - toCents(balBefore);
  log.buyerBalanceDelta = fmt(delta);
  const ok = delta === 8000000 && Number(p2[5]) === 8000000 && log.errors.length === 0;
  log.passed = ok;
  say(ok ? "PASS" : "FAIL (see docs/wallet-flow.md)");
} catch (e) {
  log.error = String(e.message ?? e);
  log.passed = false;
  say("ERROR: " + log.error);
  if (log.errors.length) say("page errors:\n" + log.errors.join("\n"));
} finally {
  await browser.close();
}
log.finishedAt = new Date().toISOString();
writeFileSync(join(root, "docs", "wallet-flow-run.json"), JSON.stringify(log, null, 2));
const rows = log.txs.map((t) => `| \`${t.hash}\` | ${t.from} | \`${t.fn ?? ""}\` | [BscScan](https://testnet.bscscan.com/tx/${t.hash}) |`).join("\n");
writeFileSync(
  join(root, "docs", "wallet-flow.md"),
  `# Browser wallet flow on the deployed site\n\nRun ${log.startedAt} against ${log.url}. Headless Chrome, injected EIP-1193 wallet signing with the testnet test wallets (no MetaMask).\n\nResult: **${log.passed ? "PASS" : "FAIL"}**${log.error ? ` (${log.error})` : ""}\n\nProgramme #${log.programId ?? "?"}, revealed total ${log.revealedTotal !== undefined ? "$" + (log.revealedTotal / 100).toLocaleString("en-US") : "?"}. Buyer cUSD balance before payout ${log.buyerBalanceBefore ?? "?"}, after ${log.buyerBalance ?? "?"} (change ${log.buyerBalanceDelta ?? "?"}). cUSD is confidential (ERC-7984), so the balance was decrypted by the buyer’s own wallet in the browser, not read with a plain balanceOf.\n\n## Transactions sent by the page\n\n| Hash | From | Selector | Explorer |\n|---|---|---|---|\n${rows}\n\n## Steps\n\n${log.steps.map((s) => `- ${s.at} ${s.name} ${JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => !["name", "at"].includes(k))))}`).join("\n")}\n${log.errors.length ? `\n## Page errors\n\n${log.errors.map((e) => "- " + e).join("\n")}\n` : ""}`,
);
process.exit(log.passed ? 0 : 1);
