import { describe, expect, it } from "vitest";
import { MarkdownManager } from "@tiptap/markdown";
import { CodeBlock, escapeFootnotes, markdownExtensions, unescapeFootnotes } from "../apps/admin/lib/editor-extensions";
import { clearDraft, fingerprint, readDraft, recover, writeDraft, type Fields } from "../apps/admin/lib/local-draft";

const manager = new MarkdownManager({ extensions: [...markdownExtensions, CodeBlock] });
const roundTrip = (md: string) => unescapeFootnotes(manager.serialize(manager.parse(escapeFootnotes(md)))).trim();

describe("rich editor markdown round-trip", () => {
  it.each([
    ["inline marks", "Intro with **bold**, *italic*, ~~strike~~, `code` and [a link](https://x.com)."],
    ["headings", "# One\n\n## Two\n\n### Three\n\n#### Four"],
    ["code meta", '```ts title="src/db.ts" showLineNumbers {3} /pool/2\nconst a = 1;\n```'],
    ["mermaid", '```mermaid\nflowchart LR\n  A["POST /orders (v2)"] --> B\n```'],
    ["image placeholder", "![TODO: screenshot of the env page](TODO)"],
    ["callout", "> **Note:** a callout"],
    ["lists", "- one\n- two\n  - nested\n\n1. first\n2. second"],
    ["tasks", "- [ ] todo\n- [x] done"],
    ["footnotes", "Claim[^1] and more[^note].\n\n[^1]: First.\n\n[^note]: Second."],
    ["regex in code", "Use `[^a-z]` here.\n\n```ts\nconst re = /[^a-z]/;\n```"],
  ])("keeps %s", (_, md) => {
    expect(roundTrip(md)).toBe(md);
  });

  it("keeps tables", () => {
    expect(roundTrip("| a | b |\n| --- | --- |\n| 1 | 2 |").replace(/ +/g, " ")).toBe("| a | b |\n| --- | --- |\n| 1 | 2 |");
  });
});

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe("local draft", () => {
  const server: Fields = { title: "T", slug: "t", excerpt: "", content: "Hello" };
  const edited: Fields = { ...server, content: "Hello, written offline" };

  it("stores and clears per post", () => {
    const s = memoryStorage();
    writeDraft(s, 1, { fields: edited, savedAt: 1, base: fingerprint(server) });
    expect(readDraft(s, 1)?.fields).toEqual(edited);
    expect(readDraft(s, 2)).toBeNull();
    clearDraft(s, 1);
    expect(readDraft(s, 1)).toBeNull();
  });

  it("ignores corrupt data", () => {
    const s = memoryStorage();
    s.setItem("post-draft:1", "{nope");
    expect(readDraft(s, 1)).toBeNull();
  });

  it("restores edits made on top of the server copy", () => {
    const r = recover({ fields: edited, savedAt: 1, base: fingerprint(server) }, server, server);
    expect(r.kind).toBe("restore");
  });

  it("asks when the server changed since", () => {
    const newer = { ...server, content: "Edited on laptop" };
    const r = recover({ fields: edited, savedAt: 1, base: fingerprint(server) }, newer, newer);
    expect(r.kind).toBe("conflict");
  });

  it("does nothing when the copy matches", () => {
    expect(recover({ fields: server, savedAt: 1, base: "x" }, server, server).kind).toBe("none");
    expect(recover(null, server, server).kind).toBe("none");
  });
});
