import StarterKit from "@tiptap/starter-kit";
import { CodeBlock } from "@tiptap/extension-code-block";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";

export { CodeBlock };

/** Everything except the code block, which the editor swaps for one with a node view. */
export const markdownExtensions = [
  StarterKit.configure({
    codeBlock: false,
    underline: false,
    link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
  }),
  Image,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
];

function outsideCode(markdown: string, fn: (text: string) => string): string {
  let fence: string | null = null;
  let prose = "";
  let out = "";
  const flush = () => {
    out += prose.split(/(`+[^`]*?`+)/).map((part, i) => (i % 2 ? part : fn(part))).join("");
    prose = "";
  };
  for (const line of markdown.split(/(?<=\n)/)) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      out += line;
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length)) fence = null;
    } else if (marker) {
      flush();
      out += line;
      fence = marker;
    } else {
      prose += line;
    }
  }
  flush();
  return out;
}

/**
 * Tiptap has no footnote node, and marked reads `[^1]: x` as a link definition.
 * Footnote syntax goes through the editor as escaped text and comes back out as remark-gfm footnotes.
 */
export const escapeFootnotes = (markdown: string) => outsideCode(markdown, (t) => t.replace(/(?<!\\)\[\^([^\]\s]+)\]/g, "\\[^$1\\]"));
export const unescapeFootnotes = (markdown: string) => outsideCode(markdown, (t) => t.replace(/\\\[\^([^\]\s\\]+)\\\]/g, "[^$1]"));
