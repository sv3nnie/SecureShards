const prime = 211;

const add = (a, b) => (a + b) % prime;
const subtract = (a, b) => (((a - b) % prime) + prime) % prime;
const multiply = (a, b) => (a * b) % prime;
const divide = (a, b) => multiply(a, inversemod(b, prime));
const inversemod = (a, m) => {
  a = ((a % m) + m) % m;
  let [x1, x2, y1, y2] = [1, 0, 0, 1];
  while (m > 0) {
    let q = Math.floor(a / m);
    [a, m] = [m, a - q * m];
    [x1, x2] = [x2, subtract(x1, multiply(q, x2))];
    [y1, y2] = [y2, subtract(y1, multiply(q, y2))];
  }
  if (a !== 1) throw new Error("Inverse does not exist");
  return x1;
};

// Polynomial evaluation
const evaluatePolynomial = (coefficients, x) => {
  let result = 0;
  for (let i = coefficients.length - 1; i >= 0; i--) {
    result = add(multiply(result, x), coefficients[i]);
  }
  return result;
};

// Lagrange interpolation
const interpolate = (shares, x) => {
  let result = 0;
  for (let i = 0; i < shares.length; i++) {
    let term = shares[i][1];
    for (let j = 0; j < shares.length; j++) {
      if (i !== j) {
        term = multiply(term, divide(subtract(x, shares[j][0]), subtract(shares[i][0], shares[j][0])));
      }
    }
    result = add(result, term);
  }
  return result;
};

// Generate a random polynomial
const generatePolynomial = (degree, intercept) => {
  const coefficients = [intercept];
  // Reject values outside the field so every coefficient is equally likely.
  const bytes = new Uint8Array(degree);
  while (coefficients.length <= degree) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < prime) coefficients.push(byte);
      if (coefficients.length > degree) break;
    }
  }
  return coefficients;
};

// Split the secret into shares
const split = (secret, numShares, threshold) => {
  const polynomial = generatePolynomial(threshold - 1, secret);
  const shares = [];
  for (let i = 1; i <= numShares; i++) {
    const share = [i, evaluatePolynomial(polynomial, i)];
    shares.push(share);
  }
  return shares;
};

// Reconstruct the secret from shares
const reconstruct = (shares) => {
  return interpolate(shares, 0);
};

const encoder = new TextEncoder();
const base64 = (bytes) => Buffer.from(bytes).toString("base64");
export class ShardError extends Error {}

function decode(value) {
  const bytes = Buffer.from(value, "base64");
  if (!bytes.length || base64(bytes) !== value) throw new ShardError("Invalid shard encoding.");
  return bytes;
}

// SS2 uses a random 128-bit set identifier as the salt. Derive once per set.
async function setKey(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    key,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function splitString(secret, total, required, password) {
  if (
    !Number.isInteger(total) ||
    !Number.isInteger(required) ||
    total > 10 ||
    required < 1 ||
    required > total
  )
    throw new ShardError("Invalid shard counts.");
  if (!secret || Array.from(secret).some((c) => c.charCodeAt(0) >= prime))
    throw new ShardError("Use a nonempty secret with supported characters.");

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await setKey(password, salt);
  const shares = Array.from({ length: total }, () => new Uint8Array(secret.length));
  for (let i = 0; i < secret.length; i++) {
    for (const [index, value] of split(secret.charCodeAt(i), total, required)) shares[index - 1][i] = value;
  }
  return Promise.all(
    shares.map(async (values, i) => {
      const header = `SS2:${base64(salt)}:${i + 1}:${required}:${total}`;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(header) },
        key,
        values,
      );
      return `${header}:${base64(iv)}:${base64(data)}`;
    }),
  );
}

export function shardInfo(payload) {
  const parts = payload.split(":");
  if (parts.length !== 7 || parts[0] !== "SS2") throw new ShardError("Unsupported or damaged shard format.");
  const salt = decode(parts[1]);
  const [index, required, total] = parts.slice(2, 5).map(Number);
  if (
    salt.length !== 16 ||
    !parts.slice(2, 5).every((n) => /^([1-9]|10)$/.test(n)) ||
    required > total ||
    index > total
  )
    throw new ShardError("Invalid shard metadata.");
  const setId = salt.toString("hex").slice(0, 12).toUpperCase().match(/.{4}/g).join("-");
  return {
    index,
    required,
    total,
    setId,
    salt,
    header: parts.slice(0, 5).join(":"),
    iv: parts[5],
    data: parts[6],
  };
}

export function shardText(payload) {
  const { setId, index, total, required } = shardInfo(payload);
  return [
    "SecureShards v2",
    `Set ID: ${setId}`,
    `Shard: ${index} of ${total}`,
    `Recovery: ${required} of ${total} ${total === 1 ? "shard" : "shards"} + your password`,
    "",
    "Keep this file separate from the other shards and your password.",
    "",
    "Encrypted shard:",
    payload,
    "",
  ].join("\n");
}

export function shardPayload(value) {
  const text = value.trim().replace(/\r\n/g, "\n");
  if (!text.startsWith("SecureShards ")) return text;
  const payload = text.split("\n").at(-1);
  if (text !== shardText(payload).trim())
    throw new ShardError("The TXT header or payload has changed. Use the original file.");
  return payload;
}

export const isLegacyShard = (payload) => payload.split(":").length === 2;

async function decryptLegacy(payloads, password) {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(password));
  const key = await crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["decrypt"]);
  return Promise.all(
    payloads.map(async (payload) => {
      const [iv, data] = payload.split(":").map(decode);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
      const pairs = new TextDecoder()
        .decode(plain)
        .split(",")
        .map((pair) => pair.split(" ").map(Number));
      const index = pairs[0][0];
      if (
        !Number.isInteger(index) ||
        index < 1 ||
        index > 10 ||
        pairs.some(([x, y]) => x !== index || !Number.isInteger(y) || y < 0 || y >= prime)
      )
        throw new ShardError("Invalid legacy shard.");
      return { index, values: pairs.map((pair) => pair[1]) };
    }),
  );
}

async function decryptSet(payloads, password) {
  const items = payloads.map(shardInfo);
  const { salt, required, total } = items[0];
  if (items.some((item) => !item.salt.equals(salt) || item.required !== required || item.total !== total))
    throw new ShardError("These shards belong to different sets or have conflicting recovery settings.");
  if (new Set(items.map((item) => item.index)).size !== items.length)
    throw new ShardError("Conflicting copies of the same shard. Use one file per shard number.");
  if (items.length < required)
    throw new ShardError(`This set requires ${required} different shards. You provided ${items.length}.`);
  const key = await setKey(password, salt);
  return Promise.all(
    items.map(async ({ index, header, iv, data }) => {
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: decode(iv), additionalData: encoder.encode(header) },
        key,
        decode(data),
      );
      return { index, values: new Uint8Array(plain) };
    }),
  );
}

export async function reconstructString(files, password) {
  const payloads = [...new Set(files.map(shardPayload))];
  if (!payloads.length) throw new ShardError("Select at least one shard.");
  const legacy = payloads.some(isLegacyShard);
  if (legacy && !payloads.every(isLegacyShard))
    throw new ShardError("Older and v2 shards cannot be combined.");
  const shares = await (legacy ? decryptLegacy : decryptSet)(payloads, password);
  const length = shares[0].values.length;
  if (
    !length ||
    shares.some((s) => s.values.length !== length) ||
    new Set(shares.map((s) => s.index)).size !== shares.length
  )
    throw new ShardError("Use different shard numbers from one set.");
  return Array.from({ length }, (_, i) =>
    String.fromCharCode(reconstruct(shares.map((s) => [s.index, s.values[i]]))),
  ).join("");
}
