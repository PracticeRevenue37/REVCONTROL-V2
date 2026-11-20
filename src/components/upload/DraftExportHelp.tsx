import { Plug } from "lucide-react";
import { Button } from "@/components/ui";
import { draftExportHelp } from "@/data/uploadHelp";

export function DraftExportHelp({ system, types, onConnect }: { system: string; types: string[]; onConnect: () => void }) {
  const article = draftExportHelp(system, types);
  if (!article) return null;
  return (
    <div className="mt-3 text-sm text-foreground">
      <details className="border-l-2 border-border pl-3">
        <summary className="cursor-pointer font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          {system} export guide <span className="block text-xs font-normal text-muted-foreground">Draft - steps may vary by version</span>
        </summary>
        <article aria-label={`${system}: ${article.title}`} className="mt-4 max-w-3xl space-y-4">
          <p className="text-muted-foreground">Menu names and permissions vary. Confirm these draft steps with your billing administrator before exporting.</p>
          <section><h3 className="font-semibold">Where to find it</h3><ol className="mt-2 list-decimal space-y-2 pl-5">{article.where.map(step => <li key={step}>{step}</li>)}</ol></section>
          <section><h3 className="font-semibold">Date range</h3><p className="mt-2">{article.range}</p></section>
          <section><h3 className="font-semibold">Export settings</h3><ul className="mt-2 list-disc space-y-2 pl-5">{article.settings.map(step => <li key={step}>{step}</li>)}</ul></section>
          <section><h3 className="font-semibold">Common mistakes</h3><ul className="mt-2 list-disc space-y-2 pl-5">{article.mistakes.map(step => <li key={step}>{step}</li>)}</ul></section>
          <p className="text-muted-foreground">Download to an approved secure location. Do not paste patient details into a help request. Keep each file within the displayed upload limit; split large exports without overlapping dates or rows.</p>
        </article>
      </details>
      <Button variant="ghost" className="mt-2" onClick={onConnect}><Plug className="h-4 w-4" />Connect my system</Button>
    </div>
  );
}