import { test } from "vitest";
import assert from "node:assert/strict";
import { validateEventName, validateParams } from "../../src/server/payload.validator";

const ok = (r) => {
  assert.equal(r.valid, true, r.valid ? "" : r.message);

  return r.value;
};

const bad = (r) => {
  assert.equal(r.valid, false);
  assert.equal(typeof r.message, "string");
};

test("eventName: accepts SDK generated names", () => {
  assert.equal(
    ok(validateEventName({ eventName: "sale.response1733600000000" })),
    "sale.response1733600000000"
  );
  assert.equal(ok(validateEventName({ eventName: "a:b-c_d.e" })), "a:b-c_d.e");
});

test("eventName: rejects invalid payloads and names", () => {
  for (const p of [
    undefined,
    null,
    "x",
    [],
    1,
    {},
    { eventName: 5 },
    { eventName: "" },
    { eventName: "a b" },
    { eventName: "x".repeat(65) },
    { eventName: "a/b" }
  ]) {
    bad(validateEventName(p));
  }
});

test("eventName: rejects reserved socket.io names", () => {
  for (const n of [
    "connect",
    "connect_error",
    "disconnect",
    "disconnecting",
    "error",
    "newListener",
    "removeListener"
  ]) {
    bad(validateEventName({ eventName: n }));
  }
});

test("no-param commands accept a plain payload", () => {
  for (const c of [
    "closePort",
    "getPortStatus",
    "listPorts",
    "poll",
    "loadKeys",
    "closeDay",
    "getTotals",
    "getLastSale",
    "changeToNormalMode"
  ]) {
    assert.deepEqual(ok(validateParams(c, { eventName: "e" })), {});
  }
});

test("sale: valid amount and ticket", () => {
  assert.deepEqual(ok(validateParams("sale", { amount: 1500, ticket: "ABC123" })), {
    amount: 1500,
    ticket: "ABC123"
  });
  assert.deepEqual(ok(validateParams("sale", { amount: "999999999", ticket: 123456 })), {
    amount: 999999999,
    ticket: "123456"
  });
  assert.deepEqual(ok(validateParams("sale", { amount: 1, ticket: "a b" })), {
    amount: 1,
    ticket: "a b"
  });
});

test("sale: invalid amount", () => {
  for (const amount of [
    undefined,
    null,
    0,
    -1,
    1.5,
    1000000000,
    "",
    "12a",
    "1e3",
    "-5",
    "1234567890",
    NaN,
    Infinity,
    true,
    {}
  ]) {
    bad(validateParams("sale", { amount, ticket: "1" }));
  }
});

test("sale: invalid ticket", () => {
  for (const ticket of [
    undefined,
    null,
    "",
    "1234567",
    1234567,
    "ab|c",
    "ñandú",
    "a\nb",
    -1,
    1.5,
    true,
    {}
  ]) {
    bad(validateParams("sale", { amount: 100, ticket }));
  }
});

test("multicodeSale: commerceCode without value becomes 0", () => {
  for (const commerceCode of [undefined, null, ""]) {
    assert.deepEqual(
      ok(validateParams("multicodeSale", { amount: 100, ticket: "T1", commerceCode })),
      { amount: 100, ticket: "T1", commerceCode: "0" }
    );
  }

  assert.deepEqual(
    ok(
      validateParams("multicodeSale", { amount: 100, ticket: "T1", commerceCode: "597012345678" })
    ),
    { amount: 100, ticket: "T1", commerceCode: "597012345678" }
  );
  assert.deepEqual(
    ok(validateParams("multicodeSale", { amount: 100, ticket: "T1", commerceCode: 597012345678 })),
    { amount: 100, ticket: "T1", commerceCode: "597012345678" }
  );
});

test("multicodeSale: invalid commerceCode", () => {
  for (const commerceCode of ["5970123456789", "59701234567a", "1|2", -1, 1.5, true, {}]) {
    bad(validateParams("multicodeSale", { amount: 100, ticket: "T1", commerceCode }));
  }
});

test("multicodeSale: validates amount and ticket like sale", () => {
  bad(validateParams("multicodeSale", { amount: 0, ticket: "T1" }));
  bad(validateParams("multicodeSale", { amount: 100, ticket: "1234567" }));
});

test("refund: valid operationId", () => {
  assert.deepEqual(ok(validateParams("refund", { operationId: 123 })), { operationId: "123" });
  assert.deepEqual(ok(validateParams("refund", { operationId: "000123" })), {
    operationId: "000123"
  });
});

test("refund: invalid operationId", () => {
  for (const operationId of [undefined, null, "", "1234567", 1234567, "12a", -1, 1.5, true]) {
    bad(validateParams("refund", { operationId }));
  }
});

test("salesDetail: printOnPos", () => {
  assert.deepEqual(ok(validateParams("salesDetail", {})), { printOnPos: false });
  assert.deepEqual(ok(validateParams("salesDetail", { printOnPos: true })), { printOnPos: true });
  assert.deepEqual(ok(validateParams("salesDetail", { printOnPos: "1" })), { printOnPos: true });
  assert.deepEqual(ok(validateParams("salesDetail", { printOnPos: "false" })), {
    printOnPos: false
  });

  for (const printOnPos of [null, 1, "yes", {}]) {
    bad(validateParams("salesDetail", { printOnPos }));
  }
});

test("openPort: port and optional baudrate", () => {
  assert.deepEqual(ok(validateParams("openPort", { port: "/dev/ttyUSB0" })), {
    port: "/dev/ttyUSB0",
    baudrate: undefined
  });
  assert.deepEqual(ok(validateParams("openPort", { port: "COM3", baudrate: 115200 })), {
    port: "COM3",
    baudrate: 115200
  });

  for (const p of [
    {},
    { port: "" },
    { port: 3 },
    { port: "x".repeat(257) },
    { port: "COM3", baudrate: 0 },
    { port: "COM3", baudrate: "9600" },
    { port: "COM3", baudrate: 1.5 }
  ]) {
    bad(validateParams("openPort", p));
  }
});

test("autoconnect: optional baudrate", () => {
  assert.deepEqual(ok(validateParams("autoconnect", {})), { baudrate: undefined });
  assert.deepEqual(ok(validateParams("autoconnect", { baudrate: 9600 })), { baudrate: 9600 });
  bad(validateParams("autoconnect", { baudrate: -1 }));
});

test("every command rejects a non-object payload", () => {
  for (const c of ["poll", "sale", "refund"]) {
    for (const p of [undefined, null, "x", [], 1]) {
      bad(validateParams(c, p));
    }
  }
});
