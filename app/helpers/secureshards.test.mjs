import assert from "node:assert/strict";
import test from "node:test";
import { reconstructString, splitString, shardInfo, shardPayload, shardText } from "./secureshards.js";

test("nonconsecutive shards recover the exact text with the original password", async () => {
  const secret = "sample\nbackup ";
  const password = " test passphrase ";
  const shares = await splitString(secret, 5, 3, password);
  const subset = [shares[4], shares[0], shares[2]];
  assert.equal(await reconstructString(subset, password), secret);
  await assert.rejects(reconstructString(subset, password.trim()));
});

const legacy = [
  "87lUQdPQNGt62AIv:NNXsYdvfTyN+4hT3S9DrR4xahtDMxRwUjb8clVs05toEJF++BXZF89hwaRDvxrobP9IruoHfFNCXYlaNRfnrzCfTI7go17k=",
  "o3RxfR93MVZH1c6u:rtJ8/GUDdUrL4ulHc4ZQyAWHmAKnqYBa25of2ogyQNQpDJpxb+tSrM2wU6RSSlKBfa+htK4PL8sBW/Nbg7cHQWkk1VA=",
];

test("legacy files still recover but cannot be mixed with v2", async () => {
  assert.equal(await reconstructString(legacy, "demo"), "old backup");
  const [shard] = await splitString("new", 1, 1, "demo");
  assert.equal(await reconstructString([shard], "demo"), "new");
  await assert.rejects(reconstructString([...legacy, shard], "demo"), /cannot be combined/);
});

test("TXT and QR copies count once, and unrelated sets are rejected", async () => {
  const [a, b, c] = await splitString("test", 3, 2, "demo");
  const [other] = await splitString("test", 3, 2, "demo");
  const txt = shardText(a).replaceAll("\n", "\r\n");
  assert.equal(shardPayload(txt), a);
  assert.match(txt, /Recovery: 2 of 3/);
  assert.equal(shardInfo(a).setId, shardInfo(c).setId);
  assert.notEqual(shardInfo(a).setId, shardInfo(other).setId);
  assert.equal(await reconstructString([txt, a, c], "demo"), "test");
  await assert.rejects(reconstructString([a, txt], "demo"), /requires 2/);
  await assert.rejects(reconstructString([a, b, other], "demo"), /different sets/);
  assert.throws(() => shardPayload(txt.replace("2 of 3", "1 of 3")), /changed/);
});

test("metadata is authenticated, even when the edited header looks valid", async () => {
  const [a, b] = await splitString("test", 3, 2, "demo");
  await assert.rejects(reconstructString([a.replace(":1:2:3:", ":1:1:3:")], "demo"), {
    name: "OperationError",
  });
  await assert.rejects(reconstructString([a, b.replace(":2:2:3:", ":3:2:3:")], "demo"), {
    name: "OperationError",
  });
  await assert.rejects(reconstructString([a.replace("SS2:", "SS3:")], "demo"), /Unsupported/);
  await assert.rejects(reconstructString([a, b.replace(":2:2:3:", ":1:2:3:")], "demo"), /Conflicting/);
});

test("10 of 10 requires every distinct shard", async () => {
  const shares = await splitString("all", 10, 10, "demo");
  await assert.rejects(reconstructString(shares.slice(1), "demo"), /requires 10/);
  assert.equal(await reconstructString(shares.reverse(), "demo"), "all");
});
