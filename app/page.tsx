"use client";

import { useEffect, useMemo, useState } from "react";
import type { Editor } from "@tiptap/react";

import { DocWaveEditor } from "@/components/Editor/Editor";
import { InkCanvas } from "@/components/Ink/InkCanvas";
import { getRoomConnection } from "@/lib/yjs/provider";

function resolveRoomId(): string {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get("doc");
  if (fromUrl) return fromUrl;
  const generated = `doc-${Math.random().toString(36).slice(2, 8)}`;
  params.set("doc", generated);
  window.history.replaceState({}, "", `${window.location.pathname}?${params}`);
  return generated;
}

export default function Home() {
  // roomId and userName depend on window/Math.random, so they're resolved
  // client-side only after mount to avoid an SSR/hydration mismatch.
  const [roomId, setRoomId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [inkMode, setInkMode] = useState(false);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected" | "disabled">("connecting");
  const [editor, setEditor] = useState<Editor | null>(null);

  useEffect(() => {
    setRoomId(resolveRoomId());
    setUserName(`Invité ${Math.floor(Math.random() * 900 + 100)}`);
  }, []);

  const connection = useMemo(() => (roomId ? getRoomConnection(roomId) : null), [roomId]);

  useEffect(() => {
    if (!connection) return;
    if (!connection.provider) {
      setStatus("disabled");
      return;
    }
    const provider = connection.provider;
    const onStatus = (e: { status: "connecting" | "connected" | "disconnected" }) => setStatus(e.status);
    provider.on("status", onStatus);
    return () => provider.off("status", onStatus);
  }, [connection]);

  if (!roomId || !userName || !connection) {
    return <main className="flex h-screen items-center justify-center bg-docgray text-gray-400">Chargement…</main>;
  }

  const { doc, provider } = connection;

  return (
    <main className="flex h-screen flex-col bg-docgray">
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold text-gray-800">DocWave</h1>
          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-500">Document : {roomId}</span>
        </div>
        <div className="flex items-center gap-3">
          <span
            title={
              status === "disabled"
                ? "Pas de serveur de synchronisation sur cet hébergement : vos modifications restent dans ce navigateur."
                : undefined
            }
            className={`flex items-center gap-1 text-xs ${
              status === "connected"
                ? "text-green-600"
                : status === "connecting"
                  ? "text-amber-600"
                  : status === "disabled"
                    ? "text-gray-400"
                    : "text-red-600"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            {status === "connected"
              ? "Synchronisé"
              : status === "connecting"
                ? "Connexion…"
                : status === "disabled"
                  ? "Édition locale"
                  : "Hors ligne"}
          </span>
          <button
            className={`rounded px-3 py-1.5 text-sm font-medium ${
              inkMode ? "bg-docblue text-white" : "border border-gray-300 text-gray-700 hover:bg-gray-100"
            }`}
            onClick={() => setInkMode((v) => !v)}
          >
            {inkMode ? "Mode encre actif" : "Activer le stylet"}
          </button>
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <DocWaveEditor doc={doc} provider={provider} userName={userName} onEditorReady={setEditor} />
        <InkCanvas doc={doc} editor={editor} visible={inkMode} />
      </div>
    </main>
  );
}
