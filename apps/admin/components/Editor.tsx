"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { EditorContent, ReactNodeViewRenderer, useEditor, type Editor as Tiptap } from "@tiptap/react";
import { Markdown } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extensions";
import { Article } from "@blog/core/client";
import { autosave, preview, publish, removePost, saveDraft, unpublish, type SaveResult } from "@/app/actions";
import { CodeBlock, escapeFootnotes, markdownExtensions, unescapeFootnotes } from "@/lib/editor-extensions";
import {
  clearBackup,
  clearDraft,
  fingerprint,
  readBackup,
  readDraft,
  recover,
  sameFields,
  writeBackup,
  writeDraft,
  type Fields,
  type LocalDraft,
} from "@/lib/local-draft";
import { CodeBlockView } from "./CodeBlockView";
import { EditorToolbar } from "./EditorToolbar";

type Mode = "write" | "markdown" | "preview";
type Sync = "idle" | "saving" | "offline" | "auth" | "error";
type Props = { id: number; status: "draft" | "published"; initial: Fields; blogUrl: string };

const extensions = [
  ...markdownExtensions,
  CodeBlock.extend({ addNodeView: () => ReactNodeViewRenderer(CodeBlockView) }),
  Markdown,
  Placeholder.configure({ placeholder: "Tell your story…" }),
];

const AUTOSAVE_MS = 1500;
const LOCAL_MS = 250;
const RETRY_MS = 15000;

const toMarkdown = (editor: Tiptap) => unescapeFootnotes(editor.getMarkdown());
const loadMarkdown = (editor: Tiptap, md: string) =>
  editor.commands.setContent(escapeFootnotes(md), { contentType: "markdown", emitUpdate: false });
const bodyChanged = (a: Fields, b: Fields) => a.title !== b.title || a.excerpt !== b.excerpt || a.content !== b.content;
const imageIn = (files?: FileList | null) => Array.from(files ?? []).find((f) => f.type.startsWith("image/"));
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function Editor({ id, status, initial, blogUrl }: Props) {
  const [fields, setFields] = useState(initial);
  const [synced, setSynced] = useState(initial);
  const [mode, setMode] = useState<Mode>("write");
  const [sync, setSync] = useState<Sync>("idle");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [localOk, setLocalOk] = useState(true);
  const [conflict, setConflict] = useState<LocalDraft | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [html, setHtml] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();

  const fieldsRef = useRef(fields);
  const syncedRef = useRef(synced);
  const modeRef = useRef(mode);
  const syncRef = useRef(sync);
  fieldsRef.current = fields;
  syncedRef.current = synced;
  modeRef.current = mode;
  syncRef.current = sync;
  /** Fingerprint of what the server holds right now. */
  const baseRef = useRef(fingerprint(initial));
  const editorRef = useRef<Tiptap | null>(null);
  const ready = useRef(false);
  const inFlight = useRef(false);
  const contentTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLTextAreaElement>(null);

  const current = useCallback((): Fields => {
    const f = fieldsRef.current;
    const ed = editorRef.current;
    if (modeRef.current === "markdown" || !ed || ed.isDestroyed) return f;
    return { ...f, content: toMarkdown(ed) };
  }, []);

  const persistLocal = useCallback(
    (f: Fields) => {
      const s = storage();
      if (!s) return setLocalOk(false);
      if (sameFields(f, syncedRef.current)) return clearDraft(s, id);
      setLocalOk(writeDraft(s, id, { fields: f, savedAt: Date.now(), base: baseRef.current }));
    },
    [id],
  );

  const markSynced = useCallback((sent: Fields, server: Fields) => {
    baseRef.current = fingerprint(server);
    syncedRef.current = sent;
    setSynced(sent);
    setSync("idle");
    setSavedAt(Date.now());
  }, []);

  const pushSync = useCallback(async () => {
    if (inFlight.current || !ready.current) return;
    const f = current();
    if (!bodyChanged(f, syncedRef.current)) return;
    if (!navigator.onLine) return setSync("offline");
    inFlight.current = true;
    setSync("saving");
    try {
      const res = await autosave(id, { title: f.title, excerpt: f.excerpt, content: f.content });
      if (res.ok) {
        const server = { ...f, slug: syncedRef.current.slug };
        markSynced(server, server);
      } else {
        setSync(res.reason);
      }
    } catch {
      setSync(navigator.onLine ? "error" : "offline");
    } finally {
      inFlight.current = false;
    }
  }, [current, id, markSynced]);

  function applyCopy(f: Fields, message: string) {
    setFields(f);
    if (editorRef.current) loadMarkdown(editorRef.current, f.content);
    setNotice({ ok: true, message });
  }

  async function upload(file: File) {
    const guess = file.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
    const alt = window.prompt("Describe the image (alt text)", guess);
    if (alt === null) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      const md = `\n![${alt || guess}](${data.url})\n`;
      if (modeRef.current === "markdown") setFields((cur) => ({ ...cur, content: cur.content + md }));
      else editorRef.current?.chain().focus().setImage({ src: data.url, alt: alt || guess }).run();
    } catch (e) {
      setNotice({ ok: false, message: navigator.onLine ? (e as Error).message : "Images need a connection." });
    } finally {
      setUploading(false);
    }
  }
  const uploadRef = useRef(upload);
  uploadRef.current = upload;

  const editor = useEditor({
    extensions,
    content: escapeFootnotes(initial.content),
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "prose write-prose" },
      handlePaste: (_view, event) => {
        const file = imageIn(event.clipboardData?.files);
        if (!file) return false;
        uploadRef.current(file);
        return true;
      },
      handleDrop: (_view, event) => {
        const file = imageIn((event as DragEvent).dataTransfer?.files);
        if (!file) return false;
        uploadRef.current(file);
        return true;
      },
    },
    onCreate: ({ editor: ed }) => {
      editorRef.current = ed;
      // Markdown comes back from the editor slightly normalized; that is not an edit.
      const normalized = { ...initial, content: toMarkdown(ed) };
      fieldsRef.current = syncedRef.current = normalized;
      setFields(normalized);
      setSynced(normalized);

      const s = storage();
      if (s) {
        const r = recover(readDraft(s, id), initial, normalized);
        if (r.kind === "restore") {
          applyCopy(r.draft.fields, `Restored writing from this device (${clock(r.draft.savedAt)}) that hadn't synced yet.`);
        } else if (r.kind === "conflict") {
          writeBackup(s, id, r.draft);
          setConflict(r.draft);
        } else {
          const backup = readBackup(s, id);
          if (backup && !sameFields(backup.fields, normalized)) setConflict(backup);
          else if (backup) clearBackup(s, id);
        }
      }
      ready.current = true;
    },
    onUpdate: ({ editor: ed }) => {
      clearTimeout(contentTimer.current);
      contentTimer.current = setTimeout(() => {
        const content = toMarkdown(ed);
        setFields((f) => (f.content === content ? f : { ...f, content }));
      }, 300);
    },
  });

  useEffect(() => {
    if (!ready.current) return;
    const t = setTimeout(() => persistLocal(fields), LOCAL_MS);
    return () => clearTimeout(t);
  }, [fields, synced, persistLocal]);

  useEffect(() => {
    if (!ready.current || !bodyChanged(fields, synced)) return;
    const t = setTimeout(pushSync, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [fields, synced, pushSync]);

  useEffect(() => {
    const flush = () => {
      if (!ready.current) return;
      persistLocal(current());
      void pushSync();
    };
    const onHide = () => document.visibilityState === "hidden" && flush();
    const retry = setInterval(() => {
      if (syncRef.current !== "idle" && syncRef.current !== "saving") void pushSync();
    }, RETRY_MS);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    window.addEventListener("online", flush);
    return () => {
      clearInterval(retry);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("online", flush);
      if (ready.current) persistLocal(current());
    };
  }, [current, persistLocal, pushSync]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!sameFields(current(), syncedRef.current)) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [current]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () =>
      document.documentElement.style.setProperty("--kb", `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`);
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (menuRef.current?.open && !menuRef.current.contains(e.target as Node)) menuRef.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  function switchMode(next: Mode) {
    if (next === mode) return;
    const f = current();
    setFields(f);
    if (mode === "markdown" && editorRef.current) loadMarkdown(editorRef.current, f.content);
    if (next === "preview") {
      setHtml("");
      preview(f.content)
        .then(setHtml)
        .catch(() => setHtml("<p>Preview needs a connection.</p>"));
    }
    setMode(next);
  }

  const runSave = useCallback(
    (fn: (f: Fields) => Promise<SaveResult>) =>
      startTransition(async () => {
        const f = current();
        persistLocal(f);
        try {
          const res = await fn(f);
          setNotice(res);
          if (res.ok && res.saved) {
            const slug = res.saved.slug;
            markSynced({ ...f, slug }, res.saved);
            setFields((cur) => ({ ...cur, slug }));
          }
        } catch {
          setNotice({ ok: false, message: "Couldn't reach the server. Your writing is saved on this device." });
        }
      }),
    [current, persistLocal, markSynced],
  );

  const save = useCallback(() => runSave((f) => saveDraft(id, f)), [runSave, id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  function resolveConflict(use: boolean) {
    const s = storage();
    if (!conflict || !s) return;
    if (use) applyCopy(conflict.fields, "Using the copy from this device.");
    else if (sameFields(readDraft(s, id)?.fields ?? initial, conflict.fields)) clearDraft(s, id);
    clearBackup(s, id);
    setConflict(null);
  }

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const value = k === "title" || k === "excerpt" ? e.target.value.replace(/\n/g, " ") : e.target.value;
    setFields((f) => ({ ...f, [k]: value }));
  };

  const isPublished = status === "published";
  const dirty = !sameFields(fields, synced);
  const statusText =
    sync === "offline"
      ? "Offline · kept on this device"
      : sync === "auth"
        ? "Logged out · kept on this device"
        : sync === "error"
          ? "Sync failed · kept on this device"
          : sync === "saving" || bodyChanged(fields, synced)
            ? "Saving…"
            : dirty
              ? "Slug not saved yet"
              : savedAt
                ? `Saved ${clock(savedAt)}`
                : "Saved";
  const warn = sync === "offline" || sync === "auth" || sync === "error";

  return (
    <main className={`write mode-${mode}`}>
      <div className="write-bar">
        <div className="write-bar-inner">
          <Link href="/" className="icon-btn" aria-label="All posts" title="All posts">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
          </Link>
          <div className="write-status">
            <span className={`chip ${isPublished ? "chip-accent" : ""}`}>{isPublished ? "Published" : "Draft"}</span>
            <span className={warn ? "status-warn" : "muted"} role="status">
              {statusText}
              {sync === "auth" && (
                <> · <a href="/login" target="_blank" rel="noreferrer">Log in</a></>
              )}
            </span>
          </div>
          <button type="button" className="btn" onClick={() => runSave((f) => publish(id, f))} disabled={pending}>
            {isPublished ? "Update" : "Publish"}
          </button>
          <details className="menu" ref={menuRef}>
            <summary className="icon-btn" aria-label="More">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
            </summary>
            <div
              className="menu-panel"
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("button,a") && menuRef.current) menuRef.current.open = false;
              }}
            >
              <label className="menu-field">
                <span>Slug</span>
                <input value={fields.slug} onChange={set("slug")} placeholder="auto from title" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
              </label>
              <div className="segmented">
                {(["write", "markdown", "preview"] as Mode[]).map((m) => (
                  <button key={m} type="button" className={mode === m ? "active" : ""} onClick={() => switchMode(m)}>
                    {m === "write" ? "Write" : m === "markdown" ? "Markdown" : "Preview"}
                  </button>
                ))}
              </div>
              <button type="button" className="menu-item" onClick={save} disabled={pending}>Save version <kbd>⌘S</kbd></button>
              <Link href={`/posts/${id}/history`} className="menu-item">History</Link>
              {isPublished && (
                <a href={`${blogUrl}/${synced.slug}`} target="_blank" rel="noreferrer" className="menu-item">View live ↗</a>
              )}
              {isPublished && (
                <button type="button" className="menu-item" disabled={pending} onClick={() => runSave(() => unpublish(id))}>Unpublish</button>
              )}
              <button
                type="button"
                className="menu-item danger"
                disabled={pending}
                onClick={() => {
                  if (confirm("Delete this post and all its versions? This cannot be undone.")) {
                    const s = storage();
                    if (s) clearDraft(s, id);
                    startTransition(() => removePost(id));
                  }
                }}
              >
                Delete post
              </button>
            </div>
          </details>
        </div>
        {!localOk && <p className="write-banner warn">This browser won&apos;t store a local copy. Stay online until it says Saved.</p>}
        {conflict && (
          <div className="write-banner">
            <span>
              This device has writing from {clock(conflict.savedAt)} that differs from the saved post.
            </span>
            <span className="write-banner-actions">
              <button type="button" className="btn btn-sm" onClick={() => resolveConflict(true)}>Use it</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => resolveConflict(false)}>Discard</button>
            </span>
          </div>
        )}
        {notice && !conflict && (
          <p className={`write-banner${notice.ok ? "" : " warn"}`} onClick={() => setNotice(null)}>
            {notice.message}
          </p>
        )}
      </div>

      <div className="write-col">
        <textarea
          className="write-title"
          rows={1}
          placeholder="Title"
          value={fields.title}
          onChange={set("title")}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              summaryRef.current?.focus();
            }
          }}
        />
        <textarea
          ref={summaryRef}
          className="write-summary"
          rows={1}
          placeholder="Summary: one or two sentences shown under the title"
          value={fields.excerpt}
          onChange={set("excerpt")}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              editorRef.current?.commands.focus("start");
            }
          }}
        />

        <div hidden={mode !== "write"}>
          <EditorContent editor={editor} />
        </div>
        {mode === "markdown" && (
          <textarea className="md-input" value={fields.content} onChange={set("content")} spellCheck autoCapitalize="sentences" />
        )}
        {mode === "preview" && <Article html={html} />}
      </div>

      {mode === "write" && editor && (
        <EditorToolbar editor={editor} uploading={uploading} onImage={() => fileRef.current?.click()} />
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = "";
        }}
      />
    </main>
  );
}
