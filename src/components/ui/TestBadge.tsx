import { Badge } from "./Badge";

/** Marks a Test practice wherever practices are listed or picked. */
export function TestBadge({ show }: { show?: boolean | null }) {
  return show ? <span className="ml-1 inline-flex align-middle"><Badge tone="blue">TEST</Badge></span> : null;
}
/** Plain-text label for dropdown options, which cannot hold a badge. */
export const orgOptionLabel = (o: { name: string; is_test?: boolean | null }) => (o.is_test ? `${o.name} · TEST` : o.name);
