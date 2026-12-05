"use client";

import { useEffect } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextStyle from "@tiptap/extension-text-style";
import FontFamily from "@tiptap/extension-font-family";
import Color from "@tiptap/extension-color";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import CharacterCount from "@tiptap/extension-character-count";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";

import { FontSize } from "./extensions/FontSize";
import { Toolbar } from "./Toolbar";
import { TableMenu } from "./TableMenu";

const CURSOR_COLORS = ["#1a73e8", "#e8710a", "#188038", "#d93025", "#9334e6"];

export interface DocWaveEditorProps {
  doc: Y.Doc;
  provider: WebsocketProvider | null;
  userName: string;
  onEditorReady?: (editor: Editor | null) => void;
}

export function DocWaveEditor({ doc, provider, userName, onEditorReady }: DocWaveEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        history: false, // history is handled by the Yjs collaboration extension
      }),
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      Underline,
      Highlight.configure({ multicolor: true }),
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      CharacterCount,
      Collaboration.configure({ document: doc }),
      // Cursor awareness needs a live provider to broadcast through; with
      // none (this deployment has no sync server, see lib/yjs/provider.ts)
      // the doc itself still works, just without seeing other people's cursors.
      ...(provider
        ? [
            CollaborationCursor.configure({
              provider,
              user: {
                name: userName,
                color: CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)],
              },
            }),
          ]
        : []),
    ],
    editorProps: {
      attributes: {
        class: "docwave-page-content",
        spellcheck: "true",
      },
      // Keeps Google Docs' inline font-size/family/color spans intact on
      // paste instead of letting the browser collapse them to plain text.
      transformPastedHTML(html) {
        return html;
      },
    },
  });

  useEffect(() => {
    onEditorReady?.(editor);
    return () => onEditorReady?.(null);
  }, [editor, onEditorReady]);

  return (
    <div className="flex h-full flex-col">
      <Toolbar editor={editor} />
      {editor && <TableMenu editor={editor} />}
      <div className="flex-1 overflow-y-auto bg-docgray py-8">
        <div className="docwave-page mx-auto w-[850px] min-h-[1100px] max-w-[95vw] rounded bg-white p-[72px] shadow-doc">
          <EditorContent editor={editor} />
        </div>
      </div>
      <div className="flex items-center justify-end gap-4 border-t border-gray-200 bg-white px-4 py-1 text-xs text-gray-500">
        <span>{editor?.storage.characterCount.characters() ?? 0} caractères</span>
        <span>{editor?.storage.characterCount.words() ?? 0} mots</span>
      </div>
    </div>
  );
}
