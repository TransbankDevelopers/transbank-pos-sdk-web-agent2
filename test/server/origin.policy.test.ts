import { test } from "vitest";
import assert from "node:assert/strict";
import { isAllowedHost, isAllowedOrigin, normalizeOrigins } from "../../src/server/origin.policy";

test("host: accepts loopback hosts on 8090", () => {
  assert.equal(isAllowedHost("127.0.0.1:8090"), true);
  assert.equal(isAllowedHost("localhost:8090"), true);
  assert.equal(isAllowedHost("LOCALHOST:8090"), true);
});

test("host: rejects anything else", () => {
  for (const h of [
    undefined,
    "",
    "localhost",
    "127.0.0.1",
    "evil.com:8090",
    "192.168.1.10:8090",
    "localhost:80",
    "[::1]:8090",
    "localhost:8090.evil.com"
  ]) {
    assert.equal(isAllowedHost(h), false, String(h));
  }
});

test("normalizeOrigins: normalizes valid entries and reports invalid ones", () => {
  const r = normalizeOrigins([
    "https://Caja.Comercio.cl/",
    "http://localhost:3000/path",
    "nope",
    42,
    "ftp://x",
    ""
  ]);
  assert.deepEqual(r.origins, ["https://caja.comercio.cl", "http://localhost:3000"]);
  assert.deepEqual(r.invalid, ["nope", 42, "ftp://x", ""]);
});

test("normalizeOrigins: non-array yields empty list", () => {
  assert.deepEqual(normalizeOrigins(undefined).origins, []);
  assert.deepEqual(normalizeOrigins("https://a.cl").origins, []);
});

test("origin: missing origin is rejected", () => {
  assert.equal(isAllowedOrigin(undefined, []), false);
  assert.equal(isAllowedOrigin(undefined, ["https://a.cl"]), false);
});

test("origin: exact match against allowed list", () => {
  const allowed = ["https://caja.comercio.cl", "http://localhost:3000"];
  assert.equal(isAllowedOrigin("https://caja.comercio.cl", allowed), true);
  assert.equal(isAllowedOrigin("http://localhost:3000", allowed), true);
  assert.equal(isAllowedOrigin("http://caja.comercio.cl", allowed), false);
  assert.equal(isAllowedOrigin("https://caja.comercio.cl.evil.com", allowed), false);
  assert.equal(isAllowedOrigin("http://localhost:3001", allowed), false);
  assert.equal(isAllowedOrigin("null", allowed), false);
  assert.equal(isAllowedOrigin("", allowed), false);
});

test("origin: empty list rejects every browser origin", () => {
  assert.equal(isAllowedOrigin("http://localhost:3000", []), false);
});
