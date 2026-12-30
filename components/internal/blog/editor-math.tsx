"use client";

import * as Dialog from "@radix-ui/react-dialog";
import {
  ButtonWithTooltip,
  Cell,
  Signal,
  activeEditor$,
  addComposerChild$,
  addExportVisitor$,
  addImportVisitor$,
  addLexicalNode$,
  addMdastExtension$,
  addSyntaxExtension$,
  addToMarkdownExtension$,
  createActiveEditorSubscription$,
  lexical,
  realmPlugin,
  rootEditor$,
  useCellValue,
  usePublisher,
  withLatestFrom,
  type LexicalVisitor,
  type MdastImportVisitor,
} from "@mdxeditor/editor";
import { mathFromMarkdown, mathToMarkdown } from "mdast-util-math";
import { math } from "micromark-extension-math";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactElement } from "react";
import { X } from "@/components/internal/icons";
import { buttonClass, textareaClass } from "@/components/internal/ui";
import { KATEX_CSS, MATH_SYNTAX, liftMath } from "@/lib/blog-math";
import { mathHtml, mathProblem } from "@/lib/blog-math-html";
import { cn } from "@/lib/utils";

/**
 * LaTeX formulas in the blog editor: a "Formula" button with a live preview,
 * and `$$…$$` typed in the text turns into one. A formula shows the way the
 * post will show it; click it to change it. In Markdown it's `$$…$$`
 * (lib/blog-math.ts).
 */

type SerializedMath = lexical.SerializedLexicalNode & { tex: string; display: boolean };

/** A formula: on its own line (`display`) or inside a sentence. */
export class MathNode extends lexical.DecoratorNode<ReactElement> {
  __tex: string;
  __display: boolean;

  static getType() {
    return "math";
  }
  static clone(node: MathNode) {
    return new MathNode(node.__tex, node.__display, node.__key);
  }
  static importJSON(json: SerializedMath) {
    return new MathNode(json.tex, json.display);
  }
  constructor(tex = "", display = false, key?: lexical.NodeKey) {
    super(key);
    this.__tex = tex;
    this.__display = display;
  }
  exportJSON(): SerializedMath {
    return { ...super.exportJSON(), type: "math", version: 1, tex: this.__tex, display: this.__display };
  }
  createDOM() {
    const element = document.createElement(this.__display ? "div" : "span");
    element.dataset.math = this.__display ? "display" : "inline";
    return element;
  }
  updateDOM(previous: MathNode) {
    return previous.__display !== this.__display;
  }
  exportDOM() {
    const element = document.createElement(this.__display ? "p" : "span");
    element.textContent = this.getTextContent();
    return { element };
  }
  isInline() {
    return !this.__display;
  }
  getTextContent() {
    return `$$${this.__tex}$$`;
  }
  getTex() {
    return this.getLatest().__tex;
  }
  isDisplay() {
    return this.getLatest().__display;
  }
  setTex(tex: string) {
    this.getWritable().__tex = tex;
  }
  decorate(editor: lexical.LexicalEditor) {
    return <Formula editor={editor} nodeKey={this.getKey()} tex={this.__tex} display={this.__display} />;
  }
}

const isMathNode = (node: lexical.LexicalNode | null | undefined): node is MathNode => node instanceof MathNode;

/** Puts a formula at the cursor: a line of its own, or in the sentence. */
export function $insertFormula(tex: string, display: boolean) {
  const node = new MathNode(tex, display);
  lexical.$insertNodes([node]);
  if (display) node.selectNext();
  else if (lexical.$isRootOrShadowRoot(node.getParentOrThrow())) {
    const paragraph = lexical.$createParagraphNode();
    node.replace(paragraph);
    paragraph.append(node);
    paragraph.selectEnd();
  }
}

/** Saves an edited formula, moving it out of its sentence or into a paragraph when that changed. */
function $changeFormula(node: MathNode, tex: string, display: boolean) {
  if (node.isDisplay() === display) {
    node.setTex(tex);
    return;
  }
  const next = new MathNode(tex, display);
  if (display) {
    const block = node.getTopLevelElementOrThrow();
    const alone = lexical.$isElementNode(block) && block.getChildrenSize() === 1;
    block.insertAfter(next);
    if (alone) block.remove();
    else node.remove();
  } else {
    const paragraph = lexical.$createParagraphNode();
    node.replace(paragraph);
    paragraph.append(next);
  }
}

type Draft = { tex: string; display: boolean; editing?: { editor: lexical.LexicalEditor; key: string } };

/** What the formula dialog is showing; null while it's closed. */
const formulaDialog$ = Cell<Draft | null>(null);

const saveFormula$ = Signal<Draft>((realm) => {
  realm.sub(realm.pipe(saveFormula$, withLatestFrom(activeEditor$, rootEditor$)), ([draft, active, root]) => {
    const editor = draft.editing?.editor ?? active ?? root;
    // A table cell holds one line: no formula of its own there.
    const display = draft.display && editor === root;
    editor?.update(() => {
      if (!draft.editing) return $insertFormula(draft.tex, display);
      const node = lexical.$getNodeByKey(draft.editing.key);
      if (!isMathNode(node)) return;
      if (draft.tex) $changeFormula(node, draft.tex, display);
      else node.remove();
    });
  });
});

/** A formula as the editor shows it: click to change it. */
function Formula({ editor, nodeKey, tex, display }: { editor: lexical.LexicalEditor; nodeKey: string; tex: string; display: boolean }) {
  const open = usePublisher(formulaDialog$);
  const Tag = display ? "div" : "span";
  return (
    <>
      <link rel="stylesheet" href={KATEX_CSS} precedence="default" />
      <Tag
        role="button"
        tabIndex={-1}
        aria-label={`Formula: ${tex}. Click to edit.`}
        title="Click to edit this formula"
        onClick={() => open({ tex, display, editing: { editor, key: nodeKey } })}
        className={cn(
          "cursor-pointer rounded-md transition-colors hover:bg-[var(--i-hover)]",
          display ? "my-5 block overflow-x-auto overflow-y-hidden px-2 py-3 [&_.katex-display]:m-0" : "inline-block px-0.5",
        )}
        dangerouslySetInnerHTML={{ __html: mathHtml(tex, display) }}
      />
    </>
  );
}

/** Starting points that cover most of what a post needs. */
const EXAMPLES: { label: string; tex: string }[] = [
  { label: "Fraction", tex: "\\frac{a}{b}" },
  { label: "Power", tex: "x^{2}" },
  { label: "Index", tex: "x_{i}" },
  { label: "Root", tex: "\\sqrt{x}" },
  { label: "Sum", tex: "\\sum_{i=1}^{n} x_i" },
  { label: "Average", tex: "\\bar{x} = \\frac{1}{n} \\sum_{i=1}^{n} x_i" },
  { label: "Percent change", tex: "\\frac{\\text{new} - \\text{old}}{\\text{old}} \\times 100\\%" },
  { label: "Words", tex: "\\text{your words}" },
];

function FormulaDialog() {
  const draft = useCellValue(formulaDialog$);
  return draft ? <FormulaForm draft={draft} /> : null;
}

function FormulaForm({ draft }: { draft: Draft }) {
  const id = useId();
  const save = usePublisher(saveFormula$);
  const setDialog = usePublisher(formulaDialog$);
  const close = () => setDialog(null);
  const [tex, setTex] = useState(draft.tex);
  const [display, setDisplay] = useState(draft.display);
  const input = useRef<HTMLTextAreaElement>(null);
  const cursor = useRef<number | null>(null);
  const clean = tex.trim().replace(/^\$+|\$+$/g, "").replace(/\n\s*\n/g, "\n").trim();
  const problem = clean ? mathProblem(clean) : null;

  // After an example goes in, the cursor sits right behind it.
  useEffect(() => {
    if (cursor.current === null) return;
    input.current?.focus();
    input.current?.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  }, [tex]);

  const add = (example: string) => {
    const from = input.current?.selectionStart ?? tex.length;
    const to = input.current?.selectionEnd ?? tex.length;
    const gap = from > 0 && !/\s$/.test(tex.slice(0, from)) ? " " : "";
    cursor.current = from + gap.length + example.length;
    setTex(tex.slice(0, from) + gap + example + tex.slice(to));
  };
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!clean) return;
    save({ ...draft, tex: clean, display });
    close();
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit();
  };

  return (
    <Dialog.Root open onOpenChange={(open) => (open ? undefined : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input.current?.focus();
            input.current?.setSelectionRange(tex.length, tex.length);
          }}
          className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(560px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]"
        >
          <link rel="stylesheet" href={KATEX_CSS} precedence="default" />
          <div className="flex items-center justify-between border-b border-[var(--i-line)] px-5 py-3.5">
            <div>
              <Dialog.Title className="text-[15px] font-medium">{draft.editing ? "Edit formula" : "Add a formula"}</Dialog.Title>
              <Dialog.Description className="text-[12.5px] text-[var(--i-muted)]">
                Write it in LaTeX, or start from an example.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="flex size-8 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
              >
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>

          {/* Its own form: the dialog renders inside the editor's React tree. */}
          <form
            onSubmit={(event) => {
              event.stopPropagation();
              submit(event);
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <div
                aria-live="polite"
                className="flex min-h-[104px] items-center justify-center overflow-x-auto rounded-xl border border-[var(--i-line)] bg-[var(--i-sunken)] px-4 py-5 text-[17px] [&_.katex-display]:m-0"
              >
                {clean ? (
                  <div className="m-auto" dangerouslySetInnerHTML={{ __html: mathHtml(clean, display) }} />
                ) : (
                  <span className="text-[12.5px] text-[var(--i-muted)]">Your formula shows here as you type.</span>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor={`${id}-tex`} className="block text-[12.5px] font-medium text-[var(--i-muted)]">
                  LaTeX
                </label>
                <textarea
                  ref={input}
                  id={`${id}-tex`}
                  rows={3}
                  value={tex}
                  onChange={(event) => setTex(event.target.value)}
                  onKeyDown={keys}
                  spellCheck={false}
                  placeholder="\text{Share of voice} = \frac{\text{our mentions}}{\text{all mentions}} \times 100"
                  aria-invalid={Boolean(problem)}
                  aria-describedby={problem ? `${id}-problem` : undefined}
                  className={cn(textareaClass, "max-h-48 min-h-[76px] resize-none font-mono text-[13px] [field-sizing:content]")}
                />
                {problem ? (
                  <p id={`${id}-problem`} className="text-[12px] leading-relaxed text-rose-600 dark:text-rose-400">
                    {problem}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {EXAMPLES.map((example) => (
                    <button
                      key={example.label}
                      type="button"
                      onClick={() => add(example.tex)}
                      className="rounded-full border border-[var(--i-line)] px-2.5 py-1 text-[12px] text-[var(--i-ink-2)] transition-colors hover:border-[var(--i-line-strong)] hover:bg-[var(--i-hover)]"
                    >
                      {example.label}
                    </button>
                  ))}
                </div>
              </div>

              <fieldset>
                <legend className="mb-1.5 text-[12.5px] font-medium text-[var(--i-muted)]">Where it goes</legend>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--i-sunken)] p-1">
                  {[
                    { value: true, label: "On its own line" },
                    { value: false, label: "In the sentence" },
                  ].map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      aria-pressed={display === option.value}
                      onClick={() => setDisplay(option.value)}
                      className={cn(
                        "h-8 rounded-md text-[13px] transition-colors",
                        display === option.value
                          ? "bg-[var(--i-panel)] font-medium text-[var(--i-ink)] shadow-[var(--i-shadow-sm)]"
                          : "text-[var(--i-muted)] hover:text-[var(--i-ink)]",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="flex items-center gap-2 border-t border-[var(--i-line)] px-5 py-3">
              {draft.editing ? (
                <button
                  type="button"
                  onClick={() => {
                    save({ ...draft, tex: "" });
                    close();
                  }}
                  className={buttonClass("ghost")}
                >
                  Remove
                </button>
              ) : null}
              <Dialog.Close asChild>
                <button type="button" className={cn(buttonClass("secondary"), "ml-auto")}>
                  Cancel
                </button>
              </Dialog.Close>
              <button type="submit" disabled={!clean} className={buttonClass("primary")}>
                {draft.editing ? "Save" : "Add formula"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The toolbar button. */
export function InsertFormula() {
  const open = usePublisher(formulaDialog$);
  return (
    <ButtonWithTooltip title="Insert formula (LaTeX)" onClick={() => open({ tex: "", display: true })}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M17.5 7.5V5h-11l6 7-6 7h11v-2.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </ButtonWithTooltip>
  );
}

/** A formula typed out in full, `$$a^2$$`, becomes one as the last $ goes in. */
function $formulaFromText(node: lexical.TextNode) {
  if (!node.isSimpleText() || node.hasFormat("code")) return;
  const match = /\$\$([^$\n]+?)\$\$/.exec(node.getTextContent());
  const tex = match?.[1].trim();
  if (!match || !tex) return;
  const end = match.index + match[0].length;
  const parts = match.index ? node.splitText(match.index, end) : node.splitText(end);
  parts[match.index ? 1 : 0]?.replace(new MathNode(tex, false)).selectNext();
}

type MathMdast = { type: "math" | "inlineMath"; value: string };

const importVisitor: MdastImportVisitor<never> = {
  testNode: (node) => (node as { type: string }).type === "math" || (node as { type: string }).type === "inlineMath",
  visitNode({ mdastNode, actions }) {
    const { type, value } = mdastNode as MathMdast;
    actions.addAndStepInto(new MathNode(value, type === "math"));
  },
};

const exportVisitor: LexicalVisitor = {
  testLexicalNode: isMathNode,
  visitLexicalNode({ mdastParent, lexicalNode, actions }) {
    const node = lexicalNode as MathNode;
    const type = node.isDisplay() ? "math" : "inlineMath";
    actions.appendToParent(mdastParent, { type, value: node.getTex() } as never);
  },
};

export const mathPlugin = realmPlugin({
  init(realm) {
    realm.pubIn({
      [addSyntaxExtension$]: math(MATH_SYNTAX),
      [addMdastExtension$]: [mathFromMarkdown(), { transforms: [(tree: unknown) => liftMath(tree as Parameters<typeof liftMath>[0])] }],
      [addToMarkdownExtension$]: mathToMarkdown(MATH_SYNTAX),
      [addLexicalNode$]: MathNode,
      [addImportVisitor$]: importVisitor,
      [addExportVisitor$]: exportVisitor,
      [addComposerChild$]: FormulaDialog,
      [createActiveEditorSubscription$]: (editor: lexical.LexicalEditor) =>
        editor.registerNodeTransform(lexical.TextNode, $formulaFromText),
    });
  },
});
