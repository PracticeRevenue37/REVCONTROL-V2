export interface TocEntry {
  nav: string;
  number: number;
}

export interface PagePosition {
  number: number;
  top: number;
}

/** Builds unique Contents entries (skipping cover page 1) and maps every page number to its section start. */
export function buildTocEntries(pages: { number: number; nav: string }[]): {
  entries: TocEntry[];
  pageToSection: Record<number, string>;
} {
  const entries: TocEntry[] = [];
  const pageToSection: Record<number, string> = {};
  let currentSection = "";
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (!page) continue;
    if (i > 0 && pages[i - 1]?.nav !== page.nav) {
      entries.push({ nav: page.nav, number: page.number });
      currentSection = String(page.number);
    }
    if (currentSection) pageToSection[page.number] = currentSection;
  }
  const first = entries[0] ? String(entries[0].number) : "";
  if (first && pages[0] && !pageToSection[pages[0].number]) {
    pageToSection[pages[0].number] = first;
  }
  return { entries, pageToSection };
}

/** Picks the Contents section currently in view from page top offsets relative to the viewport. */
export function pickActiveTocSection(
  pages: PagePosition[],
  pageToSection: Record<number, string>,
  activationOffset: number,
  atBottom: boolean,
  fallback: string,
): string {
  if (pages.length === 0) return fallback;
  if (atBottom) {
    const last = pages[pages.length - 1];
    return (last && pageToSection[last.number]) || fallback;
  }
  let active = pages[0];
  for (const page of pages) {
    if (page.top <= activationOffset) active = page;
    else break;
  }
  return (active && pageToSection[active.number]) || fallback;
}