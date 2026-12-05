"use client";

import { Editor, type ChainedCommands } from "@tiptap/react";
import { useCallback, useEffect, useRef } from "react";

const FONT_FAMILIES = [
  // System fonts (render everywhere, no network needed)
  "Arial",
  "Times New Roman",
  "Courier New",
  "Georgia",
  "Verdana",
  "Trebuchet MS",
  "Tahoma",
  "Impact",
  "Comic Sans MS",
  // Google Fonts (loaded in app/layout.tsx; need network to show their real
  // typeface, but still work as a font name if offline)
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Merriweather",
  "Playfair Display",
  "Poppins",
  "Oswald",
  "Raleway",
  "Nunito",
  "Lora",
  "PT Sans",
  "Source Sans 3",
  "Caveat",
  "Pacifico",
];

const FONT_SIZES = ["8pt", "9pt", "10pt", "11pt", "12pt", "14pt", "18pt", "24pt", "36pt"];

function ToolbarButton({
  onClick,
  active,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      // Without this, the button's mousedown collapses the editor's text
      // selection before onClick fires, so e.g. Bold would toggle the
      // stored mark at a collapsed cursor instead of wrapping the selection.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-8 min-w-8 items-center justify-center rounded px-2 text-sm hover:bg-gray-200 ${
        active ? "bg-gray-300" : ""
      }`}
    >
      {children}
    </button>
  );
}

export function Toolbar({ editor }: { editor: Editor | null }) {
  const imageInputRef = useRef<HTMLInputElement>(null);

  // <select>/<input type="color"> can't have their mousedown prevented
  // (that would stop them opening), so clicking one collapses the editor's
  // DOM selection before onChange fires. We cache the last real selection
  // and reapply it before running the command, so "Arial" / font-size /
  // color pickers affect the text the user actually highlighted.
  const lastSelection = useRef<{ from: number; to: number } | null>(null);

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const { from, to } = editor.state.selection;
      if (from !== to) lastSelection.current = { from, to };
    };
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("selectionUpdate", update);
    };
  }, [editor]);

  const withRestoredSelection = useCallback(
    (apply: (chain: ChainedCommands) => ChainedCommands) => {
      if (!editor) return;
      let chain = editor.chain().focus();
      if (lastSelection.current) {
        chain = chain.setTextSelection(lastSelection.current);
      }
      apply(chain).run();
    },
    [editor]
  );

  const insertLink = useCallback(() => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("URL du lien", previousUrl ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }, [editor]);

  const insertImageFromFile = useCallback(
    (file: File) => {
      if (!editor) return;
      const reader = new FileReader();
      reader.onload = () => {
        editor.chain().focus().setImage({ src: reader.result as string }).run();
      };
      reader.readAsDataURL(file);
    },
    [editor]
  );

  const insertImageFromUrl = useCallback(() => {
    if (!editor) return;
    const url = window.prompt("URL de l'image");
    if (!url) return;
    editor.chain().focus().setImage({ src: url }).run();
  }, [editor]);

  const insertTable = useCallback(() => {
    editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }, [editor]);

  const downloadDocument = useCallback(() => {
    if (!editor) return;
    // A standalone .html file: it keeps full formatting (fonts, colors,
    // tables, images) and opens directly in a browser, Word or Google Docs
    // via "Fichier > Ouvrir", unlike a plain .txt export.
    const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Document DocWave</title>
<style>
body { font-family: Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #202124; max-width: 850px; margin: 40px auto; padding: 0 24px; }
table { border-collapse: collapse; }
td, th { border: 1px solid #c7c7c7; padding: 4pt 8pt; }
th { background: #f1f3f4; }
img { max-width: 100%; }
</style></head><body>${editor.getHTML()}</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    a.href = url;
    a.download = `DocWave-${stamp}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }, [editor]);

  if (!editor) return null;

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-gray-200 bg-white px-3 py-1.5 shadow-sm">
      <select
        className="h-8 rounded border border-gray-200 px-1 text-sm"
        value={editor.getAttributes("textStyle").fontFamily ?? "Arial"}
        onChange={(e) => withRestoredSelection((chain) => chain.setFontFamily(e.target.value))}
        title="Police"
      >
        {FONT_FAMILIES.map((f) => (
          <option key={f} value={f} style={{ fontFamily: f }}>
            {f}
          </option>
        ))}
      </select>

      <select
        className="h-8 w-16 rounded border border-gray-200 px-1 text-sm"
        value={editor.getAttributes("textStyle").fontSize ?? "11pt"}
        onChange={(e) => withRestoredSelection((chain) => chain.setFontSize(e.target.value))}
        title="Taille"
      >
        {FONT_SIZES.map((s) => (
          <option key={s} value={s}>
            {s.replace("pt", "")}
          </option>
        ))}
      </select>

      <div className="mx-1 h-6 w-px bg-gray-200" />

      <ToolbarButton title="Gras" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
        <b>G</b>
      </ToolbarButton>
      <ToolbarButton title="Italique" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <i>I</i>
      </ToolbarButton>
      <ToolbarButton title="Souligné" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <u>S</u>
      </ToolbarButton>
      <ToolbarButton title="Barré" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
        <s>B</s>
      </ToolbarButton>

      <input
        type="color"
        className="h-8 w-8 cursor-pointer rounded border border-gray-200"
        title="Couleur du texte"
        onChange={(e) => withRestoredSelection((chain) => chain.setColor(e.target.value))}
      />
      <input
        type="color"
        className="h-8 w-8 cursor-pointer rounded border border-gray-200"
        title="Surlignage"
        onChange={(e) => withRestoredSelection((chain) => chain.setHighlight({ color: e.target.value }))}
      />

      <div className="mx-1 h-6 w-px bg-gray-200" />

      <ToolbarButton title="Aligner à gauche" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
        ⟸
      </ToolbarButton>
      <ToolbarButton title="Centrer" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
        ⇔
      </ToolbarButton>
      <ToolbarButton title="Aligner à droite" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
        ⟹
      </ToolbarButton>

      <div className="mx-1 h-6 w-px bg-gray-200" />

      <ToolbarButton title="Liste à puces" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        •≡
      </ToolbarButton>
      <ToolbarButton title="Liste numérotée" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        1≡
      </ToolbarButton>

      <div className="mx-1 h-6 w-px bg-gray-200" />

      <ToolbarButton title="Lien" onClick={insertLink}>
        🔗
      </ToolbarButton>
      <ToolbarButton title="Image depuis une URL" onClick={insertImageFromUrl}>
        🖼
      </ToolbarButton>
      <ToolbarButton
        title="Image depuis un fichier"
        onClick={() => imageInputRef.current?.click()}
      >
        📁
      </ToolbarButton>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) insertImageFromFile(file);
          e.target.value = "";
        }}
      />
      <ToolbarButton title="Tableau" onClick={insertTable}>
        ▦
      </ToolbarButton>

      <div className="mx-1 h-6 w-px bg-gray-200" />

      <ToolbarButton title="Télécharger le document (.html)" onClick={downloadDocument}>
        ⬇
      </ToolbarButton>

      <div className="mx-1 h-6 w-px bg-gray-200" />

      <ToolbarButton title="Annuler" onClick={() => editor.chain().focus().undo().run()}>
        ↶
      </ToolbarButton>
      <ToolbarButton title="Rétablir" onClick={() => editor.chain().focus().redo().run()}>
        ↷
      </ToolbarButton>
    </div>
  );
}
