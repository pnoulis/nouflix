import http, {
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { WebSocketServer } from "ws";

export type StartServerOptions = {
  onRequest?: (
    req: IncomingMessage,
    res: ServerResponse,
  ) => Promise<void> | void;
  onShutdown?: () => void;
};

export default (
  HOSTNAME?: string,
  PORT?: number,
  options?: StartServerOptions,
) => {
  HOSTNAME ||= process.env.NOUFLIX_API_WS_HOST;
  if (!HOSTNAME) {
    throw new Error("Missing required environment variable NOUFLIX_API_WS_HOST");
  }
  PORT ||= Number.parseInt(process.env.NOUFLIX_API_WS_PORT || "", 10);
  if (!PORT) {
    throw new Error("Missing required environment variable NOUFLIX_API_WS_PORT");
  }

  const server = http.createServer((req, res) => {
    if (!options?.onRequest) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    Promise.resolve(options.onRequest(req, res)).catch((err) => {
      console.error("Unhandled HTTP request error:", err);
      if (!res.headersSent) {
        res.writeHead(500);
        res.end("Internal Server Error");
      } else {
        res.destroy();
      }
    });
  });
  const wss = new WebSocketServer({ server });

  wss.on("connection", (ws) => {
    console.log("New websocket connection");
    ws.on("error", console.error);
    ws.on("message", (msg) => console.log(msg.toString()));
    ws.on("close", () => console.log("closing"));
  });

  wss.on("close", () => {
    console.log("wss server closing");
  });

  wss.on("listening", () => {
    console.log(`Nouflix ws server listening on ws://${HOSTNAME}:${PORT}`);
  });

  server.on("close", () => {
    console.log("http server closing");
  });

  server.listen(PORT, HOSTNAME, () => {
    console.log(`Nouflix http server listening on http://${HOSTNAME}:${PORT}`);
  });

  ["SIGTERM", "SIGINT"].forEach((signal) =>
    process.on(signal, () => {
      options?.onShutdown?.();
      for (const client of wss.clients) client.terminate();
      wss.close(() => {
        server.closeAllConnections();
        server.close(() => process.exit(0));
      });
    }),
  );

  return { https: server, wss };
};
