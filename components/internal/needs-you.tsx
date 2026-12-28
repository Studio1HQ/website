import Link from "@/components/internal/link";
import { CheckCircle } from "@/components/internal/icons";
import { AREAS } from "@/components/internal/overview-areas";
import { Card, buttonClass } from "@/components/internal/ui";
import { inParts, type Attention } from "@/lib/internal/overview-todo";
import { cn } from "@/lib/utils";

function Row({ item }: { item: Attention }) {
  return (
    <li className="border-t border-[var(--i-line)]">
      {/* The whole row opens it; the button says what you'd do there. */}
      <Link href={item.href} title={AREAS[item.area].name} className="group flex min-h-11 items-center gap-3 py-1.5">
        <span className="min-w-0 flex-1 text-[14px] leading-snug">
          <span className="font-medium">{item.what}</span>
          {item.note ? (
            <span className={cn("ml-1.5", item.urgent ? "text-[var(--i-accent-text)]" : "text-[var(--i-muted)]")}>{item.note}</span>
          ) : null}
        </span>
        <span aria-hidden className={cn(buttonClass("secondary", "sm"), "group-hover:bg-[var(--i-hover)]")}>
          {item.act}
        </span>
      </Link>
    </li>
  );
}

/**
 * "Needs you" on Home: every to-do from every area in three parts. Decide
 * (someone is waiting for a yes or no), Review, and Catch up (late or stuck).
 */
export function NeedsYou({ items }: { items: Attention[] }) {
  return (
    <Card className="flex min-h-0 flex-col px-5 py-4">
      <h2 className="text-[16px] font-medium tracking-[-0.01em]">Needs you</h2>
      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-6 text-center">
          <CheckCircle size={22} weight="fill" className="text-emerald-600 dark:text-emerald-400" />
          <p className="text-[13.5px] text-[var(--i-muted)]">
            <span className="font-medium text-[var(--i-ink)]">All clear.</span> Nothing is waiting on you.
          </p>
        </div>
      ) : (
        inParts(items).map((part) => (
          <section key={part.key} className="mt-3">
            <h3 className="pb-1 text-[12.5px] text-[var(--i-muted)]">{part.title}</h3>
            <ul>
              {part.items.map((item) => (
                <Row key={`${item.area}-${item.what}-${item.note}`} item={item} />
              ))}
            </ul>
          </section>
        ))
      )}
    </Card>
  );
}
