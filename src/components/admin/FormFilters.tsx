import type { ReactNode } from "react";

/**
 * A row of filters that works with no JavaScript: a plain GET form, so the address always holds the filters (and can be
 * bookmarked or shared). Changing a filter and pressing Enter or "Filter" reloads the list; "Clear" returns to the bare page.
 */
export function FormFilters({ action, children }: { action: string; children: ReactNode }) {
  return (
    <form method="get" action={action} className="adm-filters" role="search">
      {children}
      <button type="submit" className="adm-btn" data-size="sm">
        Filter
      </button>
      <a href={action} className="adm-btn" data-variant="ghost" data-size="sm">
        Clear
      </a>
    </form>
  );
}
