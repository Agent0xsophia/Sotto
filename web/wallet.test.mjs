import { test } from "node:test";
import assert from "node:assert/strict";
import { walletSession } from "./src/lib/session.ts";
const addrA = "0x" + "1".repeat(40),
  addrB = "0x" + "2".repeat(40);
const tick = () => new Promise((r) => setImmediate(r));
function setup() {
  const listeners = new Map(),
    store = new Map(),
    calls = [];
  const fixture = {
    chain: "0x61",
    accounts: [addrA],
    calls,
    store,
    emit: (e) => listeners.get(e)?.(),
    start() {
      const session = walletSession(
        {
          on: (e, fn) => listeners.set(e, fn),
          removeListener: (e) => listeners.delete(e),
          async request({ method }) {
            calls.push(method);
            if (fixture.hook) await fixture.hook(method);
            if (method === "eth_chainId") return fixture.chain;
            if (method === "eth_accounts" || method === "eth_requestAccounts") return fixture.accounts;
            if (method === "wallet_switchEthereumChain") fixture.chain = "0x61";
          },
        },
        {
          getItem: (k) => store.get(k),
          setItem: (k, v) => store.set(k, v),
          removeItem: (k) => store.delete(k),
        },
        (s) => (fixture.state = s),
      );
      return session;
    },
  };
  return fixture;
}
test("disconnect survives refresh and wallet events until explicit reconnect", async () => {
  const f = setup(),
    s = f.start();
  await tick();
  assert.deepEqual(f.calls, []);
  await s.connect();
  assert.equal(f.state.address, addrA);
  s.dispose();
  const restored = f.start();
  await tick();
  assert.equal(f.state.address, addrA);
  restored.disconnect();
  f.emit("accountsChanged");
  await tick();
  assert.equal(f.state.address, undefined);
  restored.dispose();
  const fresh = f.start();
  await tick();
  assert.equal(f.state.address, undefined);
  await fresh.connect();
  assert.equal(f.state.address, addrA);
});
test("account change clears old client and disconnect clears permission to restore", async () => {
  const f = setup(),
    s = f.start();
  await s.connect();
  const client = s.guard(addrA);
  f.accounts = [addrB];
  f.emit("accountsChanged");
  assert.equal(f.state.address, undefined);
  await tick();
  assert.equal(f.state.address, addrB);
  await assert.rejects(client.request({ method: "eth_sendTransaction" }), /changed/);
  f.emit("disconnect");
  assert.equal(f.store.size, 0);
  assert.equal(f.state.address, undefined);
});
test("wrong network and missing account cannot sign", async () => {
  const f = setup(),
    s = f.start();
  await s.connect();
  const client = s.guard(addrA);
  f.chain = "0x1";
  await assert.rejects(client.request({ method: "eth_signTypedData_v4" }), /testnet/);
  assert.ok(!f.calls.includes("eth_signTypedData_v4"));
  f.emit("chainChanged");
  await tick();
  assert.equal(f.state.address, undefined);
  f.accounts = [];
  await s.connect();
  assert.match(f.state.error, /Unlock/);
});
test("chain addition follows up with an explicit switch when needed", async () => {
  const f = setup(),
    s = f.start();
  f.chain = "0x38";
  let tries = 0;
  f.hook = (m) => {
    if (m === "wallet_switchEthereumChain" && !tries++) throw { code: 4902 };
  };
  await s.connect();
  assert.equal(tries, 2);
  assert.ok(f.calls.includes("wallet_addEthereumChain"));
  assert.equal(f.state.address, addrA);
});
test("rejection, pending prompts and reconnect", async () => {
  const f = setup(),
    s = f.start();
  for (const code of [4001, -32002]) {
    f.hook = (m) => {
      if (m === "eth_requestAccounts") throw { code };
    };
    await s.connect();
    assert.equal(f.state.connecting, false);
    assert.match(f.state.error, /cancelled|pending/);
  }
  f.hook = null;
  await s.connect();
  assert.equal(f.state.address, addrA);
});
test("late account requests cannot restore a disconnected session", async () => {
  const f = setup(),
    s = f.start();
  let resume;
  f.hook = (m) => (m === "eth_requestAccounts" ? new Promise((r) => (resume = r)) : null);
  const pending = s.connect();
  await tick();
  await s.connect();
  s.disconnect();
  resume();
  await pending;
  assert.equal(f.store.size, 0);
  assert.equal(f.state.address, undefined);
  assert.equal(f.calls.filter((m) => m === "eth_requestAccounts").length, 1);
});

import { trialHistory, pendingTrial } from "./src/lib/trial.ts";
test("playground resumes only the same account and contract", () => {
  const db = new Map(),
    store = () => ({ setItem: (k, v) => db.set(k, v), getItem: (k) => db.get(k) });
  const a = trialHistory("demo", addrA, store),
    tx = "0x" + "a".repeat(64);
  a.save({ Acceptance: tx, pending: tx, earned: "sensitive" });
  assert.deepEqual(trialHistory("demo", addrA, store).read(), { Acceptance: tx, pending: tx });
  assert.deepEqual(trialHistory("demo", addrB, store).read(), {});
  assert.deepEqual(trialHistory("other", addrA, store).read(), {});
  assert.ok(![...db.values()][0].includes("sensitive"));
  assert.equal(pendingTrial(a.read(), true, false), undefined);
  const second = "0x" + "b".repeat(64);
  a.save({ Acceptance: tx, Claim: second, pending: second });
  assert.equal(pendingTrial(a.read(), true, false), second);
  assert.equal(pendingTrial(a.read(), true, true), undefined);
});
test("damaged or unavailable storage cannot create a pending transaction", () => {
  for (const raw of ["bad", "null", '{"Claim":"x","pending":"x"}', '{"pending":"0xabc"}']) {
    assert.deepEqual(trialHistory("demo", addrA, () => ({ getItem: () => raw })).read(), {});
  }
  const blocked = trialHistory("demo", addrA, () => {
    throw Error("blocked");
  });
  assert.deepEqual(blocked.read(), {});
  assert.deepEqual(blocked.save({}), {});
});
