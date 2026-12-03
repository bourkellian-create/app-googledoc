// Combined production entry point for hosts that run a single Node.js
// process per site (e.g. OVH's "Moteur d'exécution" Node.js hosting).
// Serves the built Next.js app and upgrades /ws connections to the Yjs
// sync server on the SAME port, since that kind of host does not let a
// site run two separate long-lived processes.
import { createServer } from "http";
import next from "next";
import { WebSocketServer } from "ws";
import { setupWSConnection } from "y-websocket/bin/utils";

const port = Number(process.env.PORT || process.env.server__port || 3000);
const dev = process.env.NODE_ENV !== "production";

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => handle(req, res));
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    if (request.url?.startsWith("/ws")) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        setupWSConnection(ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`DocWave ready on :${port}`);
  });
});
