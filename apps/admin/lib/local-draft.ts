export type Fields = { title: string; slug: string; excerpt: string; content: string };

/** `base` fingerprints what the server held when these edits were made. */
export type LocalDraft = { fields: Fields; savedAt: number; base: string };

export type Recovery = { kind: "none" } | { kind: "restore"; draft: LocalDraft } | { kind: "conflict"; draft: LocalDraft };

const key = (id: number) => `post-draft:${id}`;
const backupKey = (id: number) => `post-draft-backup:${id}`;

export function sameFields(a: Fields, b: Fields): boolean {
  return a.title === b.title && a.slug === b.slug && a.excerpt === b.excerpt && a.content === b.content;
}

export function fingerprint(f: Fields): string {
  const s = JSON.stringify([f.title, f.slug, f.excerpt, f.content]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${s.length}:${(h >>> 0).toString(36)}`;
}

function parse(raw: string | null): LocalDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as LocalDraft;
    return d && d.fields && typeof d.fields.content === "string" ? d : null;
  } catch {
    return null;
  }
}

export function readDraft(storage: Storage, id: number): LocalDraft | null {
  return parse(storage.getItem(key(id)));
}

export function readBackup(storage: Storage, id: number): LocalDraft | null {
  return parse(storage.getItem(backupKey(id)));
}

/** Returns false when the browser refuses the write (quota, private mode). */
export function writeDraft(storage: Storage, id: number, draft: LocalDraft): boolean {
  try {
    storage.setItem(key(id), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function writeBackup(storage: Storage, id: number, draft: LocalDraft): void {
  try {
    storage.setItem(backupKey(id), JSON.stringify(draft));
  } catch {}
}

export function clearDraft(storage: Storage, id: number): void {
  storage.removeItem(key(id));
}

export function clearBackup(storage: Storage, id: number): void {
  storage.removeItem(backupKey(id));
}

/**
 * A local copy made on top of what the server still holds is safe to restore silently.
 * If the server moved on since (edited on another device), the user has to choose.
 */
export function recover(draft: LocalDraft | null, server: Fields, current: Fields): Recovery {
  if (!draft || sameFields(draft.fields, current) || sameFields(draft.fields, server)) return { kind: "none" };
  return draft.base === fingerprint(server) ? { kind: "restore", draft } : { kind: "conflict", draft };
}
