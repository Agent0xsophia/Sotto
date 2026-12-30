import { test } from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.ts";
import { client, recentGrants } from "./chain.ts";
import { zeroAddress, zeroHash } from "viem";
test("invalid pagination and IDs fail before chain reads", async () => {
  for (const url of ["/api/programmes?limit=100", "/api/programmes/abc/report.json", "/api/programmes/-1"])
    assert.equal((await app.request(url)).status, 400);
});
test("missing programmes give 404 even for exports", async (t) => {
  t.mock.method(client, "getBlock", async () => ({ number: 12n, timestamp: 1000n }));
  t.mock.method(client, "readContract", async () => [zeroAddress, 0n, 0, false, false, 0n, 0n, zeroHash]);
  for (const suffix of ["", "/report.csv", "/report.json"])
    assert.equal((await app.request("/api/programmes/140" + suffix)).status, 404);
});
test("unavailable RPC produces a safe retry response", async (t) => {
  t.mock.method(client, "readContract", async () => {
    throw Error("private infrastructure details");
  });
  const response = await app.request("/api/programmes");
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /infrastructure/);
});
test("grant history preserves a later regrant even within one block", async (t) => {
  const args = { programId: 1n, buyer: zeroAddress, auditor: zeroAddress };
  t.mock.method(client, "getBlockNumber", async () => 10n);
  t.mock.method(client, "getLogs", async () => [
    { eventName: "AuditorGranted", args: { ...args, validUntil: 500n }, blockNumber: 9n, logIndex: 2 },
    { eventName: "AuditorRevoked", args, blockNumber: 9n, logIndex: 1 },
  ]);
  const [grant] = await recentGrants();
  assert.equal(grant.revoked, false);
  assert.equal(grant.validUntil, 500n);
});
