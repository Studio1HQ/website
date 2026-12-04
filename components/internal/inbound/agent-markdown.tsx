import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { compileMDX } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import { remarkSafeMdx } from "@/lib/internal/blog/safe-mdx";
import { safeUrl } from "@/components/internal/ui";

/**
 * Markdown the agent or the worker wrote (a brief, run notes), as a page.
 * It comes from outside: the agent reads the web and the lead's mail. So it
 * is read as plain Markdown (format "md": no JSX, no {code}), any raw HTML is
 * dropped, a link works only for http(s) and shows where it goes, and an
 * image is never fetched: it becomes a link to its address.
 */

function Link({ href, children }: ComponentPropsWithoutRef<"a">) {
  const url = safeUrl(href);
  if (!url) return <span>{children}</span>;
  const host = url.hostname.replace(/^www\./, "");
  // The address is shown unless the words are the link itself, as written: plain ASCII and no
  // "name@" part. Words that only mention a site ("exa.ai/blog?ref=evil.io"), read as another
  // ("https://exa.ai@evil.io") or use look-alike letters would hide where the link really goes.
  const bare =
    typeof children === "string" &&
    children === href &&
    /^[\x21-\x7e]+$/.test(children) &&
    !url.username &&
    !url.password;
  const showHost = !bare;
  return (
    <a
      href={url.toString()}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="text-[var(--i-accent-text)] underline decoration-[var(--i-line-strong)] underline-offset-[3px] [overflow-wrap:anywhere] hover:decoration-[var(--i-accent)]"
    >
      {children}
      {showHost ? (
        <span className="ml-1 text-[11.5px] text-[var(--i-faint)] no-underline">
          ({host})
        </span>
      ) : null}
    </a>
  );
}

function Picture({ src, alt }: ComponentPropsWithoutRef<"img">) {
  return <Link href={typeof src === "string" ? src : undefined}>{alt || "Picture"}</Link>;
}

function Table({ children }: { children?: ReactNode }) {
  return (
    <div className="my-3 overflow-x-auto rounded-lg border border-[var(--i-line)]">
      <table className="w-full border-collapse text-[12.5px]">{children}</table>
    </div>
  );
}

const COMPONENTS = {
  a: Link,
  img: Picture,
  table: Table,
  h1: (props: ComponentPropsWithoutRef<"h1">) => (
    <h1 className="mb-2 mt-1 text-[19px] font-medium tracking-[-0.01em]" {...props} />
  ),
  h2: (props: ComponentPropsWithoutRef<"h2">) => (
    <h2
      className="mb-2 mt-6 border-t border-[var(--i-line)] pt-4 text-[15.5px] font-medium first:mt-0 first:border-0 first:pt-0"
      {...props}
    />
  ),
  h3: (props: ComponentPropsWithoutRef<"h3">) => (
    <h3 className="mb-1.5 mt-4 text-[13.5px] font-medium" {...props} />
  ),
  h4: (props: ComponentPropsWithoutRef<"h4">) => (
    <h4 className="mb-1 mt-3 text-[13px] font-medium text-[var(--i-ink-2)]" {...props} />
  ),
  p: (props: ComponentPropsWithoutRef<"p">) => (
    <p className="my-2 [overflow-wrap:anywhere]" {...props} />
  ),
  ul: (props: ComponentPropsWithoutRef<"ul">) => (
    <ul className="my-2 list-disc space-y-1 pl-5 marker:text-[var(--i-faint)]" {...props} />
  ),
  ol: (props: ComponentPropsWithoutRef<"ol">) => (
    <ol className="my-2 list-decimal space-y-1 pl-5 marker:text-[var(--i-faint)]" {...props} />
  ),
  li: (props: ComponentPropsWithoutRef<"li">) => (
    <li className="pl-0.5 [overflow-wrap:anywhere]" {...props} />
  ),
  blockquote: (props: ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      className="my-3 border-l-2 border-[var(--i-line-strong)] pl-3 text-[var(--i-ink-2)]"
      {...props}
    />
  ),
  pre: (props: ComponentPropsWithoutRef<"pre">) => (
    <pre
      className="my-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--i-line)] bg-[var(--i-sunken)] px-3 py-2 font-mono text-[12px] leading-relaxed [overflow-wrap:anywhere] [&>code]:border-0 [&>code]:bg-transparent [&>code]:p-0"
      {...props}
    />
  ),
  code: (props: ComponentPropsWithoutRef<"code">) => (
    <code
      className="rounded border border-[var(--i-line)] bg-[var(--i-sunken)] px-1 py-px font-mono text-[12px] [overflow-wrap:anywhere]"
      {...props}
    />
  ),
  th: (props: ComponentPropsWithoutRef<"th">) => (
    <th
      className="border-b border-[var(--i-line)] bg-[var(--i-sunken)] px-2.5 py-1.5 text-left font-medium"
      {...props}
    />
  ),
  td: (props: ComponentPropsWithoutRef<"td">) => (
    <td className="border-b border-[var(--i-line)] px-2.5 py-1.5 align-top" {...props} />
  ),
  hr: () => <hr className="my-5 border-[var(--i-line)]" />,
};

export async function AgentMarkdown({ source }: { source: string }) {
  let content: ReactNode = null;
  try {
    ({ content } = await compileMDX({
      source,
      components: COMPONENTS,
      options: {
        mdxOptions: { format: "md", remarkPlugins: [remarkGfm, remarkSafeMdx] },
      },
    }));
  } catch (error) {
    console.error(
      `[inbound] a Markdown file didn't render: ${String(error instanceof Error ? error.message : error).slice(0, 200)}`,
    );
  }
  // When it can't be read as Markdown it is shown as written, not hidden.
  return content ? (
    <div className="text-[13.5px] leading-relaxed text-[var(--i-ink)]">{content}</div>
  ) : (
    <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed [overflow-wrap:anywhere]">
      {source}
    </pre>
  );
}
