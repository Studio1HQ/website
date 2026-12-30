/**
 * Image files pasted into a post's text as characters. Many writing tools
 * copy a picture as `![chart](data:image/png;base64,…)`: hundreds of
 * thousands of characters without one space. The editor never finishes
 * opening such a post (its automatic links try every run of characters from
 * every starting point), and the site can't show the picture.
 *
 * This finds them in every form they arrive in, so each can be saved as an
 * upload and the text pointed at it:
 *
 *   ![alt](data:…)            as copied, also with the link on the next line
 *   !\[alt]\(data:…)          pasted as plain text (the editor escapes it)
 *   ![alt][image1]            with "[image1]: <data:…>" at the end, the way
 *                             Google Docs copies Markdown
 *   <img src="data:…">        HTML
 *   data:…                    on its own, or as a link's address
 *
 * and also when the end is missing, because the text was cut off.
 *
 * Shared by the server (saving, opening) and the editor (pasting), so there
 * is no server code here.
 */

/** The longest run of characters without a space the editor opens quickly. */
export const LONGEST_RUN = 10_000;
/** What stands in the text for an image that couldn't be kept (postChecks looks for it). */
export const MISSING_IMAGE = "Add this image again";

export type InlineImage = {
  /** Plain text, for the file's name and messages. */
  alt: string;
  /** "png", "jpeg", "svg+xml"… */
  type: string;
  /** The file in base64, without spaces. */
  data: string;
};

/** One change to the text. `write` goes around the upload's address; null takes the piece out. */
type Edit = {
  at: number;
  end: number;
  image: InlineImage;
  write: readonly [string, string] | null;
  missing: string;
};

type Uri = { from: number; to: number; type: string; data: string };

const HEAD = /data:(?:([a-z]+)\/([a-z0-9.+-]+))?(?:;[a-z0-9=._-]+)*?;base64,/gi;

export function hasInlineImages(text: string | null | undefined) {
  return /data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._-]+)*?;base64,/i.test(text ?? "");
}

const isBase64 = (code: number) =>
  (code >= 97 && code <= 122) || (code >= 65 && code <= 90) || (code >= 47 && code <= 57) || code === 43 || code === 61;
const isSpace = (code: number) => code === 32 || code === 10 || code === 13 || code === 9;

/**
 * Where the file's characters end. Read by hand, one character at a time: a
 * pattern over millions of characters is slow and can run out of stack.
 * Files are sometimes wrapped over many lines, so a space only ends one when
 * what follows doesn't look like more of it.
 */
function dataEnd(text: string, from: number) {
  let at = from;
  for (;;) {
    while (isBase64(text.charCodeAt(at))) at++;
    let next = at;
    while (isSpace(text.charCodeAt(next))) next++;
    if (next === at) return at;
    let run = next;
    while (isBase64(text.charCodeAt(run))) run++;
    const more = run - next >= 40 || (run > next && (/[)>"'\\]/.test(text[run] ?? "") || text[run - 1] === "="));
    if (!more) return at;
    at = run;
  }
}

function findUris(text: string): Uri[] {
  const uris: Uri[] = [];
  HEAD.lastIndex = 0;
  for (let match = HEAD.exec(text); match; match = HEAD.exec(text)) {
    const start = match.index + match[0].length;
    const to = dataEnd(text, start);
    HEAD.lastIndex = Math.max(to, start);
    const image = match[1]?.toLowerCase() === "image";
    // Other small files (a font in a CSS example, say) are just text.
    if (!image && to - start < LONGEST_RUN) continue;
    const type = image ? match[2].toLowerCase() : "png";
    uris.push({ from: match.index, to, type: type === "jpg" ? "jpeg" : type, data: text.slice(start, to).replace(/\s+/g, "") });
  }
  return uris;
}

/**
 * The text with every file replaced by a short mark, so the patterns below
 * run over a page of text instead of megabytes, and `full` to turn a
 * position in it back into one in the real text.
 */
function shorten(text: string) {
  const uris = findUris(text);
  const plain = (part: string) => part.replace(/[\uE000\uE001]/g, " ");
  const marks: { at: number; end: number; shift: number }[] = [];
  let short = "";
  let from = 0;
  uris.forEach((uri, index) => {
    short += plain(text.slice(from, uri.from));
    const at = short.length;
    short += `\uE000${index}\uE001`;
    marks.push({ at, end: short.length, shift: uri.to - short.length });
    from = uri.to;
  });
  short += plain(text.slice(from));
  const full = (position: number) => {
    let shift = 0;
    for (const mark of marks) {
      if (mark.end > position) break;
      shift = mark.shift;
    }
    return position + shift;
  };
  return { short, uris, marks, full };
}

/**
 * Where the text's code sits (fenced blocks, then inline spans within a
 * paragraph), so an image written out in a code example stays as written.
 */
function codeRanges(text: string): [number, number][] {
  const ranges: [number, number][] = [];
  for (const match of text.matchAll(/^ {0,3}(`{3,}|~{3,})[^\n]*[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm))
    ranges.push([match.index, match.index + match[0].length]);
  // Fenced blocks blanked out (same length, so positions hold) before looking for inline code.
  let rest = text;
  for (const [from, to] of ranges) rest = rest.slice(0, from) + " ".repeat(to - from) + rest.slice(to);
  for (const match of rest.matchAll(/(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])+?(?<!`)\1(?!`)/g))
    ranges.push([match.index, match.index + match[0].length]);
  return ranges;
}

const unescape = (source: string) => source.replace(/\\([!-/:-@[-`{-~])/g, "$1");
const label = (source: string) => unescape(source).replace(/\s+/g, " ").trim().toLowerCase();
/** Alt text as it was written in Markdown, safe between the brackets of an image. */
const altSource = (source: string) => source.replace(/\s+/g, " ").trim().replace(/(?<!\\)[[\]]/g, "\\$&");
/** Alt text from an HTML attribute, as Markdown. */
const altFromHtml = (value: string) => value.replace(/\s+/g, " ").trim().replace(/[\\[\]*_`<>{}]/g, "\\$&");

/** The visible note left where an image couldn't be kept. */
const note = (alt: string) => `**\\[${MISSING_IMAGE}${alt ? `: ${alt}` : ""}]**`;

// \uE000<n>\uE001 is file number n (shorten). Alt text may hold brackets that
// don't start a link, but never the start of another image.
const IMAGE =
  /\\?!\\?\[((?:(?!\\?!\\?\[)(?:\\[^\n]|[^\]\\\n]|\](?!\s*\\?[([])|\n(?![ \t]*\n)))*?)\\?\]\s*\\?\(\s*(?:\\?<\s*)?\uE000(\d+)\uE001(?:(?:\s*\\?>)?(?:\s*("[^"\n]*"|'[^'\n]*'))?\s*\\?\)|[^\s()]{0,200}(?:\\?\))?)/g;
const DEFINITION = /^[ \t]{0,3}\\?\[((?:\\[^\n]|[^\]\\\n])+?)\\?\]:\s*(?:\\?<\s*)?\uE000(\d+)\uE001[^\n]*\n?/gm;
const REFERENCE = /(\\?!)?\\?\[((?:\\[^\n]|[^[\]\\\n])*?)\\?\](?:\s?\\?\[((?:\\[^\n]|[^[\]\\\n])*?)\\?\])?/g;
const HTML_IMAGE = /\\?<img\b[^<>]*?\bsrc\s*=\s*(["']?)\s*\uE000(\d+)\uE001[^"'<>\s]*\s*\1[^<>]*>(?:\s*\\?<\/img\s*>)?/gi;

/** Every change that takes the pasted files out of the text, in order. */
function findEdits(text: string): Edit[] {
  const { short, uris, marks, full } = shorten(text);
  if (!uris.length) return [];
  const code = codeRanges(short);
  const inCode = (at: number) => code.some(([from, to]) => at >= from && at < to);
  const edits: Edit[] = [];
  const used = new Set<number>();
  const add = (at: number, length: number, uri: number, alt: string, write: Edit["write"], missing: string) => {
    edits.push({ at: full(at), end: full(at + length), image: { alt: unescape(alt), type: uris[uri].type, data: uris[uri].data }, write, missing });
    used.add(uri);
  };

  for (const match of short.matchAll(IMAGE)) {
    if (inCode(match.index)) continue;
    const alt = altSource(match[1]);
    add(match.index, match[0].length, Number(match[2]), alt, [`![${alt}](`, match[3] ? ` ${match[3]})` : ")"], note(alt));
  }

  // "[image1]: <data:…>" goes; the images that point at it get the address themselves.
  const defined = new Map<string, { uri: number; at: number; length: number; shown: boolean }>();
  for (const match of short.matchAll(DEFINITION)) {
    const uri = Number(match[2]);
    if (inCode(match.index) || used.has(uri)) continue;
    defined.set(label(match[1]), { uri, at: match.index, length: match[0].length, shown: false });
  }
  if (defined.size) {
    const definitions = [...defined.values()];
    for (const match of short.matchAll(REFERENCE)) {
      const target = defined.get(label(match[3] || match[2]));
      // "[image1]" on its own is only an image with a "!" in front.
      if (!target || (!match[1] && match[3] === undefined) || inCode(match.index)) continue;
      if (definitions.some((definition) => match.index >= definition.at && match.index < definition.at + definition.length)) continue;
      const alt = altSource(match[2]);
      target.shown = true;
      add(match.index, match[0].length, target.uri, alt, [`${match[1] ? "!" : ""}[${alt}](`, ")"], match[1] ? note(alt) : alt);
    }
    for (const { uri, at, length, shown } of definitions) {
      add(at, length, uri, "", shown ? null : ["![](", ")\n"], shown ? "" : `${note("")}\n`);
    }
  }

  for (const match of short.matchAll(HTML_IMAGE)) {
    if (inCode(match.index) || used.has(Number(match[2]))) continue;
    const found = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(match[0]);
    const alt = altFromHtml(found?.[1] ?? found?.[2] ?? "");
    add(match.index, match[0].length, Number(match[2]), alt, [`![${alt}](`, ")"], note(alt));
  }

  // Whatever is left: a link's address, a file on its own, or one in a code
  // example (kept as written unless it's too long to open).
  uris.forEach((uri, index) => {
    if (used.has(index)) return;
    const { at, end } = marks[index];
    const example = inCode(at);
    if (example && uri.data.length < LONGEST_RUN) return;
    const before = short.slice(Math.max(0, at - 40), at);
    const address = /\]\s*\\?\(\s*(?:\\?<\s*)?$|=\s*["']?$|url\(\s*["']?$/i.test(before);
    if (example || address) {
      add(at, end - at, index, "", ["", ""], example ? `${text.slice(uri.from, uri.from + 60)}…` : "#");
      return;
    }
    const open = /\\?<$/.exec(before)?.[0].length ?? 0;
    const close = open ? (/^\\?>/.exec(short.slice(end))?.[0].length ?? 0) : 0;
    add(at - open, end - at + open + close, index, "", ["![](", ")"], note(""));
  });

  edits.sort((a, b) => a.at - b.at);
  return edits.filter((edit, index) => index === 0 || edit.at >= edits[index - 1].end);
}

/** The pasted images in a text, each once, in the order they appear. */
export function inlineImages(text: string): InlineImage[] {
  const seen = new Set<string>();
  return findEdits(text)
    .filter((edit) => edit.write !== null && !seen.has(edit.image.data) && Boolean(seen.add(edit.image.data)))
    .map((edit) => edit.image);
}

/** What became of one image: its new address, never usable, or worth another try later. */
export type Saved = { url: string } | "unusable" | "later";

/**
 * Hands each pasted image to `save` and points the text at the result. One
 * that can never be used is replaced with a visible note, so the writer
 * knows to add it again; one that failed for now stays for the next try.
 */
export async function moveInlineImages(text: string, save: (image: InlineImage) => Promise<Saved>) {
  const saved = new Map<string, Saved>();
  let next = "";
  let from = 0;
  const count = { moved: 0, missing: 0, left: 0 };
  for (const edit of findEdits(text)) {
    let result = saved.get(edit.image.data);
    if (!result) {
      result = edit.image.data ? await save(edit.image) : "unusable";
      saved.set(edit.image.data, result);
      count[result === "later" ? "left" : result === "unusable" ? "missing" : "moved"]++;
    }
    if (result === "later") continue;
    // Rebuilt by position, not replace(): the alt text is taken as written ($& and all).
    next += text.slice(from, edit.at);
    if (result === "unusable") next += edit.missing;
    else if (edit.write) next += edit.write[0] + result.url + edit.write[1];
    from = edit.end;
  }
  return { body: next + text.slice(from), ...count };
}

/**
 * True when `stored` is `sent` with some or all of its pasted images moved
 * to uploads (moveInlineImages) and nothing else changed: how a retry
 * recognises its own earlier save that landed without an answer.
 */
export function sameAfterMovingImages(sent: string, stored: string) {
  let at = 0;
  let from = 0;
  for (const edit of findEdits(sent)) {
    const before = sent.slice(from, edit.at);
    if (!stored.startsWith(before, at)) return false;
    at += before.length;
    from = edit.end;
    const original = sent.slice(edit.at, edit.end);
    if (stored.startsWith(original, at)) {
      at += original.length;
      continue;
    }
    // A definition goes without a trace.
    if (!edit.write) continue;
    const [open, close] = edit.write;
    const url = stored.startsWith(open, at) ? /^[^\s()<>"]+/.exec(stored.slice(at + open.length, at + open.length + 400))?.[0] : null;
    if (url && stored.startsWith(close, at + open.length + url.length)) at += open.length + url.length + close.length;
    else if (stored.startsWith(edit.missing, at)) at += edit.missing.length;
    else return false;
  }
  return stored.slice(at) === sent.slice(from);
}

/** Runs of characters too long for the editor, outside code and link addresses. */
function longRuns(text: string): [number, number][] {
  const code = codeRanges(text);
  const runs: [number, number][] = [];
  let start = 0;
  for (let at = 0; at <= text.length; at++) {
    if (at < text.length && !isSpace(text.charCodeAt(at))) continue;
    if (at - start > LONGEST_RUN) {
      // A long web address behind a link is fine: it isn't shown as text.
      const address = /\]\(\s*<?https?:\/\/[^\s)]*\)?/.exec(text.slice(start, at));
      const hidden = code.some(([from, to]) => start >= from && start < to);
      if (!hidden && at - start - (address?.[0].length ?? 0) > LONGEST_RUN) runs.push([start, at]);
    }
    start = at + 1;
  }
  return runs;
}

/** Why the editor can't open this text, or null when it can. */
export type StuckText = { kind: "images"; count: number } | { kind: "run"; start: string; length: number };

export function stuckText(text: string): StuckText | null {
  const big = inlineImages(text).filter((image) => image.data.length > LONGEST_RUN);
  if (big.length) return { kind: "images", count: big.length };
  const [run] = longRuns(text);
  return run ? { kind: "run", start: text.slice(run[0], run[0] + 40), length: run[1] - run[0] } : null;
}

/** The text without what makes it stuck: images as notes, long runs cut to their start. */
export function withoutStuckText(text: string) {
  let next = "";
  let from = 0;
  for (const edit of findEdits(text)) {
    next += text.slice(from, edit.at) + edit.missing;
    from = edit.end;
  }
  next += text.slice(from);
  let short = "";
  from = 0;
  for (const [start, end] of longRuns(next)) {
    short += `${next.slice(from, start + 40)}…`;
    from = end;
  }
  return short + next.slice(from);
}

/**
 * Pasted HTML with each file in it swapped for its upload's address. An
 * image that couldn't be saved is taken out.
 */
export async function moveHtmlImages(html: string, save: (image: InlineImage) => Promise<Saved>) {
  const { short, uris } = shorten(html);
  const addresses: string[] = [];
  let failed = 0;
  for (const uri of uris) {
    const result = await save({ alt: "", type: uri.type, data: uri.data });
    if (typeof result === "string") failed++;
    addresses.push(typeof result === "string" ? "" : result.url);
  }
  return {
    html: short
      .replace(/<img\b[^<>]*\uE000(\d+)\uE001[^<>]*>/gi, (tag, index) => (addresses[Number(index)] ? tag : ""))
      .replace(/\uE000(\d+)\uE001/g, (_, index) => addresses[Number(index)]),
    failed,
  };
}
