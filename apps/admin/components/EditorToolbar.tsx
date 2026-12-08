"use client";

import { useEditorState, type Editor } from "@tiptap/react";

const icon = (d: React.ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

const icons = {
  link: icon(<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>),
  quote: icon(<><path d="M3 21c3 0 7-1 7-8V5H3v7h4" /><path d="M14 21c3 0 7-1 7-8V5h-7v7h4" /></>),
  bullets: icon(<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />),
  numbers: icon(<><path d="M10 6h11M10 12h11M10 18h11" /><path d="M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" /></>),
  tasks: icon(<><rect x="3" y="4" width="6" height="6" rx="1" /><path d="m3 17 2 2 4-4M13 7h8M13 17h8" /></>),
  code: icon(<path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />),
  codeBlock: icon(<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m10 9-3 3 3 3M14 9l3 3-3 3" /></>),
  image: icon(<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21" /></>),
  rule: icon(<path d="M4 12h16" />),
  undo: icon(<><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-1" /></>),
  redo: icon(<><path d="m15 14 5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h1" /></>),
};

type Props = { editor: Editor; uploading: boolean; onImage: () => void };

export function EditorToolbar({ editor, uploading, onImage }: Props) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      quote: e.isActive("blockquote"),
      bullets: e.isActive("bulletList"),
      numbers: e.isActive("orderedList"),
      tasks: e.isActive("taskList"),
      codeBlock: e.isActive("codeBlock"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const run = () => editor.chain().focus();

  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL (empty to remove)", prev ?? "https://");
    if (url === null) return;
    if (url.trim() === "") run().extendMarkRange("link").unsetLink().run();
    else run().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  const buttons: { label: string; content: React.ReactNode; active?: boolean; disabled?: boolean; onClick: () => void; text?: boolean }[] = [
    { label: "Heading", content: "H2", text: true, active: s.h2, onClick: () => run().toggleHeading({ level: 2 }).run() },
    { label: "Subheading", content: "H3", text: true, active: s.h3, onClick: () => run().toggleHeading({ level: 3 }).run() },
    { label: "Bold", content: <b>B</b>, text: true, active: s.bold, onClick: () => run().toggleBold().run() },
    { label: "Italic", content: <i>I</i>, text: true, active: s.italic, onClick: () => run().toggleItalic().run() },
    { label: "Strikethrough", content: <s>S</s>, text: true, active: s.strike, onClick: () => run().toggleStrike().run() },
    { label: "Link", content: icons.link, active: s.link, onClick: setLink },
    { label: "Inline code", content: icons.code, active: s.code, onClick: () => run().toggleCode().run() },
    { label: "Quote", content: icons.quote, active: s.quote, onClick: () => run().toggleBlockquote().run() },
    { label: "Bulleted list", content: icons.bullets, active: s.bullets, onClick: () => run().toggleBulletList().run() },
    { label: "Numbered list", content: icons.numbers, active: s.numbers, onClick: () => run().toggleOrderedList().run() },
    { label: "Checklist", content: icons.tasks, active: s.tasks, onClick: () => run().toggleTaskList().run() },
    { label: "Code block", content: icons.codeBlock, active: s.codeBlock, onClick: () => run().toggleCodeBlock().run() },
    { label: uploading ? "Uploading image" : "Image", content: icons.image, disabled: uploading, onClick: onImage },
    { label: "Divider", content: icons.rule, onClick: () => run().setHorizontalRule().run() },
    { label: "Undo", content: icons.undo, disabled: !s.canUndo, onClick: () => run().undo().run() },
    { label: "Redo", content: icons.redo, disabled: !s.canRedo, onClick: () => run().redo().run() },
  ];

  return (
    <div className="fmt-bar" role="toolbar" aria-label="Formatting">
      <div className="fmt-scroll">
        {buttons.map((b) => (
          <button
            key={b.label}
            type="button"
            className={`fmt-btn${b.active ? " active" : ""}${b.text ? " fmt-text" : ""}`}
            aria-label={b.label}
            aria-pressed={b.active}
            title={b.label}
            disabled={b.disabled}
            // Keeps focus (and the phone keyboard) in the editor.
            onMouseDown={(e) => e.preventDefault()}
            onClick={b.onClick}
          >
            {b.content}
          </button>
        ))}
      </div>
    </div>
  );
}
