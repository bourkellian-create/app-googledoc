"use client";

import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { IndexeddbPersistence } from "y-indexeddb";

export interface RoomConnection {
  doc: Y.Doc;
  provider: WebsocketProvider | null;
  persistence: IndexeddbPersistence;
}

const connections = new Map<string, RoomConnection>();

function isSyncEnabled(): boolean {
  const override = process.env.NEXT_PUBLIC_ENABLE_SYNC;
  if (override === "true") return true;
  if (override === "false") return false;
  // No explicit override: on in dev (where `npm run sync-server` is normally
  // running for local multi-tab testing), off in a production build. This
  // static export (see next.config.mjs) has nowhere to reach a sync server,
  // so leaving this on there would make the provider retry a connection
  // that can never succeed, forever.
  return process.env.NODE_ENV !== "production";
}

/**
 * One Y.Doc per room, reused across re-renders, always backed by an
 * IndexedDB mirror (server/sync-server.mjs has nothing to do with saving —
 * without this, closing the tab or losing the connection would silently
 * lose everything typed, since the doc otherwise only lives in memory) and,
 * when sync is enabled, also a WebsocketProvider so edits and ink strokes
 * appear live on every other open tab/device connected to the same room.
 */
export function getRoomConnection(roomId: string): RoomConnection {
  const existing = connections.get(roomId);
  if (existing) return existing;

  const doc = new Y.Doc();
  const persistence = new IndexeddbPersistence(`docwave-${roomId}`, doc);

  if (!isSyncEnabled()) {
    const connection: RoomConnection = { doc, provider: null, persistence };
    connections.set(roomId, connection);
    return connection;
  }

  // In production (a VPS etc. with Node.js) the sync server shares the
  // app's own port and is reached at the same origin under /ws; locally
  // it's the standalone server from `npm run sync-server` on ws://localhost:1234.
  const defaultUrl =
    typeof window !== "undefined" && process.env.NODE_ENV === "production"
      ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
      : "ws://localhost:1234";
  const url = process.env.NEXT_PUBLIC_SYNC_SERVER_URL ?? defaultUrl;
  const provider = new WebsocketProvider(url, roomId, doc, { connect: true });

  const connection: RoomConnection = { doc, provider, persistence };
  connections.set(roomId, connection);
  return connection;
}

export function disconnectRoom(roomId: string) {
  const connection = connections.get(roomId);
  if (!connection) return;
  connection.provider?.disconnect();
  connection.provider?.destroy();
  connection.persistence.destroy();
  connection.doc.destroy();
  connections.delete(roomId);
}
