// Minimal real-time sync server for DocWave.
// Relays Yjs updates between every client connected to the same document
// "room" (document id), which is what gives the editor and the ink layer
// live cloud-style synchronization across tabs/devices.
//
// Run with: npm run sync-server  (defaults to ws://localhost:1234)
import { WebSocketServer } from "ws";
import http from "http";
import { setupWSConnection } from "y-websocket/bin/utils";

const port = Number(process.env.SYNC_SERVER_PORT ?? 1234);

const server = http.createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("DocWave sync server is running\n");
});

const wss = new WebSocketServer({ server });

wss.on("connection", (conn, req) => {
  setupWSConnection(conn, req);
});

server.listen(port, () => {
  console.log(`DocWave sync server listening on ws://localhost:${port}`);
});
