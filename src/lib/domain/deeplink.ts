// Links that start something: the shortcuts on the app icon, buttons on a widget, and "Share to Life OS" from
// another app. Pure parsing only — the app decides what to open. Nothing here is trusted: every value is
// trimmed and capped before it can reach a form.

export type DoAction = 'add-task' | 'add-reminder' | 'plan' | 'focus';
const ACTIONS: readonly DoAction[] = ['add-task', 'add-reminder', 'plan', 'focus'];

/** `#/do/add-task` → 'add-task'. Anything else (or an unknown action) → null. */
export function parseAction(hash: string): DoAction | null {
  const m = /^#\/do\/([a-z-]+)\/?$/.exec(hash.trim());
  const a = m?.[1];
  return a && (ACTIONS as readonly string[]).includes(a) ? (a as DoAction) : null;
}

export interface SharedDraft { title: string; notes: string }
const MAX_TITLE = 160;
const MAX_NOTES = 2000;

const clean = (v: string | null): string => (v ?? '').replace(/\s+/g, ' ').trim();
const looksLikeUrl = (v: string): boolean => /^https?:\/\/\S+$/i.test(v);

/**
 * `?title=…&text=…&url=…` from the share sheet → a task draft, or null when nothing useful was shared.
 * Android often puts the link inside `text`, so a text that is only a link becomes the notes, not the title.
 */
export function parseShare(search: string): SharedDraft | null {
  let p: URLSearchParams;
  try { p = new URLSearchParams(search); } catch { return null; }
  if (!p.has('title') && !p.has('text') && !p.has('url')) return null;
  const title = clean(p.get('title'));
  const textRaw = (p.get('text') ?? '').trim();
  const text = clean(textRaw);
  const url = clean(p.get('url')) || (looksLikeUrl(text) ? text : '');
  const textIsLink = looksLikeUrl(text);
  const head = title || (textIsLink ? '' : text) || url;
  if (!head) return null;
  const notes: string[] = [];
  if (title && text && !textIsLink && text !== title) notes.push(textRaw.slice(0, MAX_NOTES));
  if (url && url !== head) notes.push(url);
  return { title: head.slice(0, MAX_TITLE), notes: notes.join('\n\n').slice(0, MAX_NOTES) };
}

/** The address without the share parameters, so a reload doesn't add the task twice. */
export function withoutShare(href: string): string {
  try {
    const u = new URL(href);
    for (const k of ['title', 'text', 'url']) u.searchParams.delete(k);
    return u.toString();
  } catch { return href; }
}
