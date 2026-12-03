"use client";

import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";

export interface RoomConnection {
  doc: Y.Doc;
  provider: WebsocketProvider;
}

const connections = new Map<string, RoomConnection>();

/**
 * One Y.Doc + WebsocketProvider per room, reused across re-renders.
 * The sync server (server/sync-server.mjs) relays updates between all
 * clients connected to the same room, which is what makes edits and ink
 * strokes appear live on every other open tab/device.
 */
export function getRoomConnection(roomId: string): RoomConnection {
  const existing = connections.get(roomId);
  if (existing) return existing;

  const doc = new Y.Doc();
  // In production (OVH etc.) the sync server shares the app's own port and
  // is reached at the same origin under /ws; locally it's the standalone
  // server from `npm run sync-server` on ws://localhost:1234.
  const defaultUrl =
    typeof window !== "undefined" && process.env.NODE_ENV === "production"
      ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
      : "ws://localhost:1234";
  const url = process.env.NEXT_PUBLIC_SYNC_SERVER_URL ?? defaultUrl;
  const provider = new WebsocketProvider(url, roomId, doc, { connect: true });

  const connection: RoomConnection = { doc, provider };
  connections.set(roomId, connection);
  return connection;
}

export function disconnectRoom(roomId: string) {
  const connection = connections.get(roomId);
  if (!connection) return;
  connection.provider.disconnect();
  connection.provider.destroy();
  connection.doc.destroy();
  connections.delete(roomId);
}
