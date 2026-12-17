import assert from "node:assert/strict";
import test from "node:test";
import { reconstructString, splitString } from "./secureshards.js";

test("nonconsecutive shards recover the exact text with the original password", async () => {
  const secret = "sample\nbackup ";
  const password = " test passphrase ";
  const shares = await splitString(secret, 5, 3, password);
  const subset = [shares[4], shares[0], shares[2]];
  assert.equal(await reconstructString(subset, password), secret);
  await assert.rejects(reconstructString(subset, password.trim()));
});
