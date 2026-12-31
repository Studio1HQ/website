"use client";

import {
  $createImageNode,
  Signal,
  activeEditor$,
  insertMarkdown$,
  lexical,
  realmPlugin,
  syntaxExtensions$,
  withLatestFrom,
} from "@mdxeditor/editor";
import { fromMarkdown } from "mdast-util-from-markdown";
import { useEffect, useRef, useState, type RefObject } from "react";
import { mathFromLatex, withoutMath } from "@/lib/blog-math";
import {
  hasInlineImages,
  inlineImages,
  moveHtmlImages,
  moveInlineImages,
  stuckText,
  type InlineImage,
  type Saved,
} from "@/lib/internal/blog/inline-images";

/**
 * Pasting what the editor can't take as it is. A picture copied from another
 * writing tool can arrive as hundreds of thousands of characters (see
 * inline-images.ts), which would freeze the page: each one is uploaded
 * first and the text goes in with its link. Formulas from ChatGPT or a
 * LaTeX file, \[…\] and $$…$$, go in as formulas.
 */

/** What the editor has no block for: it gives up on the whole text when it meets one. */
const UNKNOWN = new Set(["definition", "linkReference", "imageReference", "html", "footnoteReference", "footnoteDefinition"]);

/**
 * Whether the editor can read this Markdown. Asked before handing it over:
 * when it can't, it replaces the whole post with the text it was given.
 */
function readable(markdown: string, extensions: NonNullable<Parameters<typeof fromMarkdown>[1]>["extensions"]) {
  const prose = withoutMath(markdown.replace(/```[\s\S]*?```/g, "")).replace(/`[^`\n]*`/g, "");
  if (/<[a-z/!?]|[{}]/i.test(prose)) return false;
  type Node = { type: string; children?: Node[] };
  const known = (node: Node): boolean => !UNKNOWN.has(node.type) && (node.children ?? []).every(known);
  try {
    return known(fromMarkdown(markdown, { extensions }) as Node);
  } catch {
    return false;
  }
}

/** Markdown put in at the cursor as formatted text, or as plain text with its images when it can't be read. */
const pasteMarkdown$ = Signal<string>((realm) => {
  realm.sub(realm.pipe(pasteMarkdown$, withLatestFrom(activeEditor$)), ([markdown, editor]) => {
    if (readable(markdown, realm.getValue(syntaxExtensions$))) realm.pub(insertMarkdown$, markdown);
    else editor?.update(() => lexical.$insertNodes($plainWithImages(markdown)));
  });
});

function $plainWithImages(markdown: string): lexical.LexicalNode[] {
  return markdown.split(/\n\s*\n/).map((block) => {
    const paragraph = lexical.$createParagraphNode();
    let from = 0;
    for (const match of block.matchAll(/!\[((?:\\.|[^\]\\])*)\]\((\/[^\s)]+)[^)]*\)/g)) {
      if (match.index > from) paragraph.append(lexical.$createTextNode(block.slice(from, match.index)));
      paragraph.append($createImageNode({ src: match[2], altText: match[1].replace(/\\(.)/g, "$1") }));
      from = match.index + match[0].length;
    }
    if (from < block.length) paragraph.append(lexical.$createTextNode(block.slice(from)));
    return paragraph;
  });
}

export const pastePlugin = realmPlugin<{ insert: RefObject<((markdown: string) => void) | null> }>({
  init(realm, params) {
    if (params) params.insert.current = (markdown) => realm.pub(pasteMarkdown$, markdown);
  },
});

const HAS_FORMULA = /\$\$[^$]+\$\$|(?<!\\)\\\[[\s\S]+?\\\]|(?<!\\)\\\([^\n]+?\\\)/;

/**
 * Watches pastes anywhere in the editor, its Markdown view and its code
 * blocks included. Returns the ref for the element around the editor and how
 * many images it's uploading right now.
 */
export function usePastedImages(upload: (file: File) => Promise<string>, onError: (message: string) => void) {
  const area = useRef<HTMLDivElement>(null);
  const insert = useRef<((markdown: string) => void) | null>(null);
  const [uploading, setUploading] = useState(0);
  const latest = useRef({ upload, onError });
  useEffect(() => {
    latest.current = { upload, onError };
  });

  useEffect(() => {
    const element = area.current;
    if (!element) return;

    const save = async (image: InlineImage): Promise<Saved> => {
      try {
        const bytes = Uint8Array.from(atob(image.data), (character) => character.charCodeAt(0));
        const name = image.alt.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "image";
        const file = new File([bytes], `${name}.${image.type === "jpeg" ? "jpg" : image.type}`, { type: `image/${image.type}` });
        return { url: await latest.current.upload(file) };
      } catch {
        // `upload` has said why; the text gets a note where the image was.
        return "unusable";
      }
    };

    const onPaste = async (event: ClipboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      const html = event.clipboardData?.getData("text/html") ?? "";
      const code = Boolean(target?.closest(".cm-editor"));
      const codeBlock = code && Boolean(target?.closest(".blog-editor-content"));
      const inText = hasInlineImages(text);
      const inHtml = !code && !inText && hasInlineImages(html);
      const formula = !code && !html && HAS_FORMULA.test(text);
      const run = codeBlock || inText || inHtml ? null : stuckText(text);
      if (!inText && !inHtml && !formula && !run) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      if (run?.kind === "run") {
        latest.current.onError(
          `That text has one piece ${run.length.toLocaleString("en-IN")} characters long without a space, too long to show here. Put it in a code block instead.`,
        );
        return;
      }
      const count = inText ? inlineImages(text).length : inHtml ? 1 : 0;
      setUploading((current) => current + count);
      try {
        const clipboard = new DataTransfer();
        if (inHtml) {
          clipboard.setData("text/html", (await moveHtmlImages(html, save)).html);
          clipboard.setData("text/plain", text);
        } else {
          const { body } = inText ? await moveInlineImages(text, save) : { body: text };
          if (!code) {
            insert.current?.(mathFromLatex(body));
            return;
          }
          clipboard.setData("text/plain", body);
        }
        // The same paste again, now with links in place of the files.
        const again = new ClipboardEvent("paste", { clipboardData: clipboard, bubbles: true, cancelable: true });
        if (!again.clipboardData?.types.length) Object.defineProperty(again, "clipboardData", { value: clipboard });
        target?.dispatchEvent(again);
      } finally {
        setUploading((current) => current - count);
      }
    };
    const listener = (event: ClipboardEvent) => void onPaste(event);
    element.addEventListener("paste", listener, true);
    return () => element.removeEventListener("paste", listener, true);
  }, []);

  return { area, insert, uploading };
}
