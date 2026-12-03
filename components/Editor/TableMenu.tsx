"use client";

import { BubbleMenu, type Editor } from "@tiptap/react";

function TableMenuButton({
  onClick,
  title,
  children,
}: {
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-xs text-gray-700 hover:bg-gray-200"
    >
      {children}
    </button>
  );
}

/**
 * Contextual toolbar that appears whenever the cursor/selection is inside a
 * table, since the table itself has no visible row/column handles. Without
 * this, a table inserted via the toolbar's "Tableau" button is stuck at
 * whatever size it was created with.
 */
export function TableMenu({ editor }: { editor: Editor }) {
  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor }) => editor.isActive("table")}
      tippyOptions={{ placement: "top", offset: [0, 8] }}
    >
      <div className="flex items-center gap-0.5 rounded-md border border-gray-200 bg-white p-1 shadow-lg">
        <TableMenuButton title="Insérer une ligne au-dessus" onClick={() => editor.chain().focus().addRowBefore().run()}>
          ⬆︎ligne
        </TableMenuButton>
        <TableMenuButton title="Insérer une ligne en dessous" onClick={() => editor.chain().focus().addRowAfter().run()}>
          ⬇︎ligne
        </TableMenuButton>
        <TableMenuButton title="Supprimer la ligne" onClick={() => editor.chain().focus().deleteRow().run()}>
          ✕ligne
        </TableMenuButton>

        <div className="mx-1 h-5 w-px bg-gray-200" />

        <TableMenuButton title="Insérer une colonne à gauche" onClick={() => editor.chain().focus().addColumnBefore().run()}>
          ⬅︎col
        </TableMenuButton>
        <TableMenuButton title="Insérer une colonne à droite" onClick={() => editor.chain().focus().addColumnAfter().run()}>
          ➡︎col
        </TableMenuButton>
        <TableMenuButton title="Supprimer la colonne" onClick={() => editor.chain().focus().deleteColumn().run()}>
          ✕col
        </TableMenuButton>

        <div className="mx-1 h-5 w-px bg-gray-200" />

        <TableMenuButton title="Fusionner / scinder les cellules" onClick={() => editor.chain().focus().mergeOrSplit().run()}>
          ⧉
        </TableMenuButton>
        <TableMenuButton title="Ligne d'en-tête" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>
          En-tête
        </TableMenuButton>

        <div className="mx-1 h-5 w-px bg-gray-200" />

        <TableMenuButton title="Supprimer le tableau" onClick={() => editor.chain().focus().deleteTable().run()}>
          🗑
        </TableMenuButton>
      </div>
    </BubbleMenu>
  );
}
