
import * as http from "http";
import * as socketIo from "socket.io";
import WindowsManager from "../windows.manager";
import { version } from '../../package.json';
import PosHandler from "./pos.handler";
import pos from "../pos";
import logger from "../logger/logger";
import { readAllowedOrigins } from "../config/agent.config";
import { isAllowedHost, isAllowedOrigin } from "./origin.policy";

const PORT = 8090;
const HOST = "127.0.0.1";
const MAX_HTTP_BUFFER_SIZE = 16 * 1024;
const cors = {
  origin: (origin: string | undefined, callback) => {
    callback(null, origin !== undefined && isAllowedOrigin(origin, readAllowedOrigins()));
  },
  methods: ['GET', 'POST']
};

function allowRequest(
  req: http.IncomingMessage,
  callback: (err: string | null | undefined, success: boolean) => void
): void {
  const { host, origin } = req.headers;

  if (!isAllowedHost(host)) {
    logger.warn(`Conexión rechazada por Host no permitido. Origin: ${origin}, Host: ${host}`);
    callback("Host no permitido", false);
    return;
  }

  if (!isAllowedOrigin(origin, readAllowedOrigins())) {
    logger.warn(`Conexión rechazada por Origin no permitido. Origin: ${origin}, Host: ${host}`);
    callback("Origin no permitido", false);
    return;
  }

  callback(null, true);
}

export default class PosServer {
  io: socketIo.Server;
  constructor() {
    const httpServer = http.createServer();

    this.io = new socketIo.Server(httpServer, {
      cors,
      allowRequest,
      maxHttpBufferSize: MAX_HTTP_BUFFER_SIZE
    });

    httpServer.listen(PORT, HOST);
  }
  start(): void {
    let clientsCount = 0;

    function updateClientCount(count) {
      clientsCount = count;
      const windowsManager = WindowsManager.getMainWindow();
      if (windowsManager) {
        windowsManager.webContents.send("count", count);
      }
    }

    function updatePosConnectionStatus(connected: boolean): void {
      const windowsManager = WindowsManager.getMainWindow();
      if (windowsManager) {
        windowsManager.webContents.send("pos_status", connected);
      }
    }

    pos.on("port_opened", (port) => {
      this.io.emit("event.port_opened", port);
      updatePosConnectionStatus(true);
    });

    pos.on("port_closed", () => {
      this.io.emit("event.port_closed");
      updatePosConnectionStatus(false);
    });

    this.io.on("connection", (socket) => {
      updateClientCount(clientsCount + 1);
      const posHandler = new PosHandler(socket, pos);

      socket.on("disconnect", () => {
        updateClientCount(clientsCount - 1);
      });

      socket.on("getVersion", () => {
        socket.emit("getVersion.response", version);
      });

      socket.on("openPort", ({ port, baudrate, eventName }) => {
        posHandler.openPort(port, baudrate, eventName);
      });

      socket.on("closePort", ({ eventName }) => {
        posHandler.closePort(eventName);
      });

      socket.on("getPortStatus", ({ eventName }) => {
        posHandler.getPortStatus(eventName);
      });

      socket.on("listPorts", ({ eventName }) => {
        posHandler.listPorts(eventName);
      });

      socket.on("autoconnect", ({ baudrate, eventName }) => {
        posHandler.autoConnect(baudrate, eventName);
      });

      socket.on("poll", ({ eventName }) => {
        posHandler.poll(eventName);
      });

      socket.on("loadKeys", ({ eventName }) => {
        posHandler.loadKeys(eventName);
      });

      socket.on("closeDay", ({ eventName }) => {
        posHandler.closeDay(eventName);
      });

      socket.on("getTotals", ({ eventName }) => {
        posHandler.getTotals(eventName);
      });

      socket.on("getLastSale", ({ eventName }) => {
        posHandler.getLastSale(eventName);
      });

      socket.on("salesDetail", ({ printOnPos, eventName }) => {
        posHandler.salesDetail(printOnPos, eventName);
      });

      socket.on("refund", ({ operationId, eventName }) => {
        posHandler.refund(operationId, eventName);
      });

      socket.on("changeToNormalMode", ({ eventName }) => {
        posHandler.changeToNormalMode(eventName);
      });

      socket.on("sale", ({ amount, ticket, eventName }) => {
        posHandler.sale(amount, ticket, eventName);
      });

      socket.on(
        "multicodeSale",
        ({ amount, ticket, commerceCode = "0", eventName }) => {
          posHandler.multicodeSale(amount, ticket, commerceCode, eventName);
        }
      );
    });
  }
}
