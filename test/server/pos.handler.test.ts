import { describe, it, expect, vi, beforeEach } from "vitest";
import PosHandler from "../../src/server/pos.handler";

const flush = () => new Promise((resolve) => setImmediate(resolve));

type Case = {
  name: string;
  sdkMethod: string;
  call: (handler: PosHandler) => void;
  sdkArgs: unknown[];
};

const cases: Case[] = [
  {
    name: "openPort",
    sdkMethod: "connect",
    call: (h) => h.openPort("COM3", 115200, "ev"),
    sdkArgs: ["COM3", 115200]
  },
  { name: "closePort", sdkMethod: "disconnect", call: (h) => h.closePort("ev"), sdkArgs: [] },
  { name: "listPorts", sdkMethod: "listPorts", call: (h) => h.listPorts("ev"), sdkArgs: [] },
  {
    name: "autoConnect",
    sdkMethod: "autoconnect",
    call: (h) => h.autoConnect(undefined, "ev"),
    sdkArgs: [undefined]
  },
  { name: "poll", sdkMethod: "poll", call: (h) => h.poll("ev"), sdkArgs: [] },
  { name: "loadKeys", sdkMethod: "loadKeys", call: (h) => h.loadKeys("ev"), sdkArgs: [] },
  { name: "closeDay", sdkMethod: "closeDay", call: (h) => h.closeDay("ev"), sdkArgs: [] },
  { name: "getTotals", sdkMethod: "getTotals", call: (h) => h.getTotals("ev"), sdkArgs: [] },
  { name: "getLastSale", sdkMethod: "getLastSale", call: (h) => h.getLastSale("ev"), sdkArgs: [] },
  {
    name: "salesDetail",
    sdkMethod: "salesDetail",
    call: (h) => h.salesDetail(true, "ev"),
    sdkArgs: [true]
  },
  {
    name: "refund",
    sdkMethod: "refund",
    call: (h) => h.refund("000123", "ev"),
    sdkArgs: ["000123"]
  },
  {
    name: "changeToNormalMode",
    sdkMethod: "changeToNormalMode",
    call: (h) => h.changeToNormalMode("ev"),
    sdkArgs: []
  }
];

describe("PosHandler", () => {
  let socket: { emit: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    socket = { emit: vi.fn() };
  });

  describe.each(cases)("$name", ({ sdkMethod, call, sdkArgs }) => {
    it("emits the SDK response to the requesting socket", async () => {
      const pos = { [sdkMethod]: vi.fn().mockResolvedValue({ ok: true }) };
      call(new PosHandler(socket as never, pos));
      await flush();
      expect(pos[sdkMethod]).toHaveBeenCalledWith(...sdkArgs);
      expect(socket.emit).toHaveBeenCalledWith("ev", { success: true, response: { ok: true } });
    });

    it("emits the SDK error to the requesting socket", async () => {
      const pos = { [sdkMethod]: vi.fn().mockRejectedValue(new Error("boom")) };
      call(new PosHandler(socket as never, pos));
      await flush();
      expect(socket.emit).toHaveBeenCalledWith("ev", { success: false, message: "Error: boom" });
    });
  });

  it("getPortStatus emits the current port state", () => {
    const pos = { connected: true, getConnectedPort: vi.fn().mockReturnValue("COM3") };
    new PosHandler(socket as never, pos).getPortStatus("ev");
    expect(socket.emit).toHaveBeenCalledWith("ev", {
      success: true,
      response: { connected: true, activePort: "COM3" }
    });
  });

  it("sale forwards status updates and the final response", async () => {
    const pos = {
      sale: vi.fn((_amount, _ticket, _status, onStatus) => {
        onStatus({ step: 1 });

        return Promise.resolve({ approved: true });
      })
    };

    new PosHandler(socket as never, pos).sale(1500, "T1", "ev");
    await flush();
    expect(pos.sale).toHaveBeenCalledWith(1500, "T1", true, expect.any(Function));
    expect(socket.emit).toHaveBeenCalledWith("sale_status.response", { step: 1 });
    expect(socket.emit).toHaveBeenCalledWith("ev", { success: true, response: { approved: true } });
  });

  it("sale emits the SDK error", async () => {
    const pos = { sale: vi.fn().mockRejectedValue(new Error("declined")) };
    new PosHandler(socket as never, pos).sale(1500, "T1", "ev");
    await flush();
    expect(socket.emit).toHaveBeenCalledWith("ev", { success: false, message: "Error: declined" });
  });

  it("multicodeSale forwards status updates and the final response", async () => {
    const pos = {
      multicodeSale: vi.fn((_amount, _ticket, _commerceCode, _status, onStatus) => {
        onStatus({ step: 1 });

        return Promise.resolve({ approved: true });
      })
    };

    new PosHandler(socket as never, pos).multicodeSale(1500, "T1", "597012345678", "ev");
    await flush();
    expect(pos.multicodeSale).toHaveBeenCalledWith(
      1500,
      "T1",
      "597012345678",
      true,
      expect.any(Function)
    );
    expect(socket.emit).toHaveBeenCalledWith("multicodeSale_status.response", { step: 1 });
    expect(socket.emit).toHaveBeenCalledWith("ev", { success: true, response: { approved: true } });
  });

  it("multicodeSale emits the SDK error", async () => {
    const pos = { multicodeSale: vi.fn().mockRejectedValue(new Error("declined")) };
    new PosHandler(socket as never, pos).multicodeSale(1500, "T1", "0", "ev");
    await flush();
    expect(socket.emit).toHaveBeenCalledWith("ev", { success: false, message: "Error: declined" });
  });
});
