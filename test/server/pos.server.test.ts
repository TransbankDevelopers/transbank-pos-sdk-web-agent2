import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import http from "node:http";
import { io as connectClient, Socket } from "socket.io-client";

const { userDataDir, logger, fakePos, mainWindow } = await vi.hoisted(async () => {
  const nodeFs = await import("node:fs");
  const nodeOs = await import("node:os");
  const nodePath = await import("node:path");
  const { EventEmitter } = await import("node:events");

  return {
    userDataDir: nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "pos-server-")) as string,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    fakePos: new EventEmitter(),
    mainWindow: { webContents: { send: vi.fn() } }
  };
});

vi.mock("electron", () => ({ app: { getPath: () => userDataDir } }));
vi.mock("../../src/logger/logger", () => ({ default: logger }));
vi.mock("../../src/pos", () => ({ default: fakePos }));
vi.mock("../../src/windows.manager", () => ({ default: { getMainWindow: () => mainWindow } }));

import PosServer from "../../src/server/pos.server";

const URL_127 = "http://127.0.0.1:8090";
const configFile = `${userDataDir}/config.json`;
const ALLOWED_ORIGIN = "https://caja.comercio.cl";

type Connection = { ok: true; socket: Socket } | { ok: false; error: string };

const openSockets: Socket[] = [];
let server: PosServer;

const connect = (options: Record<string, unknown> = {}, url = URL_127): Promise<Connection> =>
  new Promise((resolve) => {
    const socket = connectClient(url, {
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
      extraHeaders: { Origin: ALLOWED_ORIGIN },
      ...options
    });
    openSockets.push(socket);
    socket.on("connect", () => resolve({ ok: true, socket }));
    socket.on("connect_error", (error) => resolve({ ok: false, error: error.message }));
  });

const isAccepted = async (
  options: Record<string, unknown> = {},
  url = URL_127
): Promise<boolean> => {
  const result = await connect(options, url);

  return result.ok;
};

const connected = async (options: Record<string, unknown> = {}): Promise<Socket> => {
  const result = await connect(options);

  if (result.ok === false) {
    throw new Error(result.error);
  }

  return result.socket;
};

const nextEvent = (socket: Socket, event: string, timeout = 500): Promise<unknown> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve("TIMEOUT"), timeout);

    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

const pollingHandshake = (origin: string): Promise<http.IncomingMessage> =>
  new Promise((resolve, reject) => {
    http
      .get(
        `${URL_127}/socket.io/?EIO=4&transport=polling`,
        { headers: { Origin: origin } },
        (res) => {
          res.resume();
          resolve(res);
        }
      )
      .on("error", reject);
  });

const writeConfig = (config: Record<string, unknown>): void => {
  fs.writeFileSync(configFile, JSON.stringify({ allowedOrigins: [ALLOWED_ORIGIN], ...config }));
};

const writeAllowedOrigins = (origins: unknown): void => {
  writeConfig({ allowedOrigins: origins });
};

const writeMaxConnections = (maxConnections: unknown): void => {
  writeConfig({ maxConnections });
};

const warningsContaining = (text: string): number =>
  logger.warn.mock.calls
    .map(([message]) => String(message))
    .filter((message) => message.includes(text)).length;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const sentCounts = (): number[] =>
  mainWindow.webContents.send.mock.calls
    .filter(([channel]) => channel === "count")
    .map(([, count]) => count);

const closeAll = async (): Promise<void> => {
  openSockets.splice(0).forEach((socket) => socket.close());

  while (server.io.of("/").sockets.size > 0) {
    await wait(10);
  }
};

beforeAll(async () => {
  Object.assign(fakePos, {
    connected: false,
    getConnectedPort: () => null,
    listPorts: vi.fn().mockResolvedValue(["COM1"]),
    getLastSale: vi.fn().mockResolvedValue({ amount: 1500 }),
    autoconnect: vi.fn().mockReturnValue(false),
    sale: vi.fn((amount, ticket) => Promise.resolve({ amount, ticket })),
    multicodeSale: vi.fn((amount, ticket, commerceCode) =>
      Promise.resolve({ amount, ticket, commerceCode })
    ),
    refund: vi.fn((operationId) => Promise.resolve({ operationId }))
  });

  server = new PosServer();
  server.start();
  await new Promise((resolve) => server.io.httpServer.once("listening", resolve));
});

afterAll(async () => {
  openSockets.forEach((socket) => socket.close());
  await new Promise((resolve) => server.io.close(resolve));
  fs.rmSync(userDataDir, { recursive: true, force: true });
});

beforeEach(() => {
  writeConfig({});
  vi.clearAllMocks();
});

afterEach(async () => {
  await closeAll();
});

describe("PosServer network", () => {
  it("listens only on the loopback interface", () => {
    const address = server.io.httpServer.address();
    expect(address).toMatchObject({ address: "127.0.0.1", port: 8090 });
  });
});

describe("PosServer handshake", () => {
  it("accepts a client with an allowed Origin", async () => {
    const accepted = await isAccepted();
    expect(accepted).toBe(true);
  });

  it("rejects a client without Origin and logs it", async () => {
    const accepted = await isAccepted({ extraHeaders: {} });
    expect(accepted).toBe(false);
    expect(warningsContaining("Origin: undefined")).toBe(1);
  });

  it("accepts the localhost host", async () => {
    const accepted = await isAccepted({}, "http://localhost:8090");
    expect(accepted).toBe(true);
  });

  it("rejects a foreign Host and logs it", async () => {
    const accepted = await isAccepted({ extraHeaders: { Host: "evil.com:8090" } });
    expect(accepted).toBe(false);
    expect(warningsContaining("Host: evil.com:8090")).toBe(1);
  });

  it("rejects an Origin that is not allowed and logs it", async () => {
    const accepted = await isAccepted({ extraHeaders: { Origin: "https://evil.com" } });
    expect(accepted).toBe(false);
    expect(warningsContaining("Origin: https://evil.com")).toBe(1);
  });

  it("accepts an allowed Origin without restarting", async () => {
    writeAllowedOrigins([`${ALLOWED_ORIGIN}/`]);
    const accepted = await isAccepted({ extraHeaders: { Origin: ALLOWED_ORIGIN } });
    expect(accepted).toBe(true);
  });

  it("rejects browser origins when the config is invalid", async () => {
    fs.writeFileSync(configFile, "{not json");
    const accepted = await isAccepted({ extraHeaders: { Origin: ALLOWED_ORIGIN } });
    expect(accepted).toBe(false);
  });

  it("reads the config once per request", async () => {
    writeAllowedOrigins([ALLOWED_ORIGIN, "invalid"]);
    await connect({ extraHeaders: { Origin: ALLOWED_ORIGIN } });
    expect(warningsContaining("inválidos")).toBe(1);
  });

  it("sends CORS headers only to allowed origins", async () => {
    writeAllowedOrigins([ALLOWED_ORIGIN]);
    const allowed = await pollingHandshake(ALLOWED_ORIGIN);
    expect(allowed.headers["access-control-allow-origin"]).toBe(ALLOWED_ORIGIN);
    expect(allowed.headers["access-control-allow-credentials"]).toBeUndefined();

    const denied = await pollingHandshake("https://evil.com");
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("PosServer commands", () => {
  it("sends each response only to the requesting client", async () => {
    writeMaxConnections(2);
    const a = await connected();
    const b = await connected();
    const received = nextEvent(a, "getLastSale.response1");
    const response = nextEvent(b, "getLastSale.response1");
    b.emit("getLastSale", { eventName: "getLastSale.response1" });
    expect(await response).toEqual({ success: true, response: { amount: 1500 } });
    expect(await received).toBe("TIMEOUT");
  });

  it("answers getVersion to the requesting client", async () => {
    const client = await connected();
    const version = nextEvent(client, "getVersion.response");
    client.emit("getVersion");
    expect(typeof (await version)).toBe("string");
  });

  it("passes validated sale values to the SDK", async () => {
    const client = await connected();
    const sale = nextEvent(client, "sale.response1");
    client.emit("sale", { eventName: "sale.response1", amount: "1500", ticket: 12 });
    expect(await sale).toEqual({ success: true, response: { amount: 1500, ticket: "12" } });
  });

  it("defaults the multicode commerce code to 0", async () => {
    const client = await connected();
    const multicode = nextEvent(client, "multicode.response1");
    client.emit("multicodeSale", { eventName: "multicode.response1", amount: 100, ticket: "T1" });
    expect(await multicode).toEqual({
      success: true,
      response: { amount: 100, ticket: "T1", commerceCode: "0" }
    });
  });

  it("passes the validated operationId to the SDK", async () => {
    const client = await connected();
    const refund = nextEvent(client, "refund.response1");
    client.emit("refund", { eventName: "refund.response1", operationId: 123 });
    expect(await refund).toEqual({ success: true, response: { operationId: "123" } });
  });

  it("rejects an invalid payload without calling the SDK", async () => {
    const client = await connected();
    const response = nextEvent(client, "sale.response2");
    client.emit("sale", { eventName: "sale.response2", amount: 100, ticket: "1234567" });
    expect(await response).toMatchObject({ success: false });
    expect(fakePos.sale).not.toHaveBeenCalled();
  });

  it.each([
    ["a reserved eventName", { eventName: "disconnect" }],
    ["a malformed eventName", { eventName: "a b" }],
    ["a non-object payload", null]
  ])("rejects %s on the invalid request event", async (_label, payload) => {
    const client = await connected();
    const response = nextEvent(client, "invalid_request.response");
    client.emit("poll", payload);
    expect(await response).toMatchObject({ success: false, command: "poll" });
  });

  it("catches handler errors and keeps the client connected", async () => {
    const client = await connected();
    const response = nextEvent(client, "autoconnect.response1");
    client.emit("autoconnect", { eventName: "autoconnect.response1" });
    expect(await response).toMatchObject({ success: false });
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("autoconnect"));
    expect(client.connected).toBe(true);
  });

  it("drops connections that send messages over 16 KB", async () => {
    const client = await connected();
    const disconnected = nextEvent(client, "disconnect", 1000);
    client.emit("listPorts", { eventName: "x", padding: "x".repeat(20000) });
    expect(await disconnected).not.toBe("TIMEOUT");
  });
});

describe("PosServer port events", () => {
  it("broadcasts port_opened once to every client and updates the window", async () => {
    writeMaxConnections(2);
    const a = await connected();
    const b = await connected();
    const received = { a: 0, b: 0 };
    a.on("event.port_opened", () => received.a++);
    b.on("event.port_opened", () => received.b++);
    fakePos.emit("port_opened", "COM1");
    await wait(200);
    expect(received).toEqual({ a: 1, b: 1 });
    expect(mainWindow.webContents.send).toHaveBeenCalledWith("pos_status", true);
  });

  it("broadcasts port_closed and updates the window", async () => {
    const client = await connected();
    const closed = nextEvent(client, "event.port_closed");
    fakePos.emit("port_closed");
    expect(await closed).not.toBe("TIMEOUT");
    expect(mainWindow.webContents.send).toHaveBeenCalledWith("pos_status", false);
  });

  it("updates the client count on connect and disconnect", async () => {
    const client = await connected();
    expect(mainWindow.webContents.send).toHaveBeenCalledWith("count", expect.any(Number));
    vi.clearAllMocks();
    client.close();
    await wait(200);
    expect(mainWindow.webContents.send).toHaveBeenCalledWith("count", expect.any(Number));
  });
});

describe("PosServer connection limit", () => {
  it("rejects a second connection by default and logs it", async () => {
    await connected();
    const second = await connect();
    expect(second.ok).toBe(false);
    expect(warningsContaining("máximo de conexiones")).toBe(1);
  });

  it("accepts up to the configured maximum", async () => {
    writeMaxConnections(3);
    await connected();
    await connected();
    await connected();
    expect(await isAccepted()).toBe(false);
  });

  it.each([0, -1, 1.5, "3"])("allows one connection when the maximum is %j", async (value) => {
    writeMaxConnections(value);
    await connected();
    expect(await isAccepted()).toBe(false);
    expect(warningsContaining("maxConnections")).toBeGreaterThan(0);
  });

  it("accepts a new connection after one is closed", async () => {
    const first = await connected();
    expect(await isAccepted()).toBe(false);
    first.close();
    await wait(200);
    expect(await isAccepted()).toBe(true);
  });

  it("rejects in the handshake so the client retries until a slot is free", async () => {
    const first = await connected();
    const retrying = connectClient(URL_127, {
      transports: ["websocket"],
      forceNew: true,
      extraHeaders: { Origin: ALLOWED_ORIGIN },
      reconnectionDelay: 50,
      reconnectionDelayMax: 50
    });

    openSockets.push(retrying);
    await nextEvent(retrying, "connect_error");
    first.close();
    expect(await nextEvent(retrying, "connect", 2000)).not.toBe("TIMEOUT");
  });

  it("accepts only one of two simultaneous connections by default", async () => {
    const results = await Promise.all([connect(), connect()]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("counts only accepted connections in the main window", async () => {
    await connected();
    await connect();
    await wait(100);
    expect(sentCounts()).toEqual([1]);
  });
});
