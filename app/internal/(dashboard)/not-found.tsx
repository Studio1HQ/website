import Link from "@/components/internal/link";
import { MagnifyingGlass } from "@/components/internal/icons";
import { buttonClass } from "@/components/internal/ui";

/**
 * A dashboard page that isn't there: a deleted record, an old link or a
 * mistyped address. Inside the dashboard, so the menu stays; without it
 * people landed on the public site's 404.
 */
export default function DashboardNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-[var(--i-sunken)] text-[var(--i-muted)]">
        <MagnifyingGlass size={20} />
      </span>
      <h1 className="mt-4 text-[17px] font-medium">
        This page isn&rsquo;t here
      </h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--i-muted)]">
        It may have been deleted or moved, or it&rsquo;s something you
        don&rsquo;t have access to. Pick a page from the menu, or press Ctrl K
        (⌘K on a Mac) to search.
      </p>
      <Link href="/" className={`${buttonClass("secondary")} mt-5`}>
        Go to your start page
      </Link>
    </div>
  );
}
