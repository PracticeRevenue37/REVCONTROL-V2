import { Plug } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { draftExportHelp, type ExportSource } from "@/data/uploadHelp";

export function ExportSourceBadge({ source }: { source: ExportSource }) {
  const tone =
    source === "Your clearinghouse" ? "blue" : source === "Fill our template" ? "amber" : "gray";
  return <Badge tone={tone}>{source}</Badge>;
}

export function DraftExportHelp({ system, types, onConnect }: { system: string; types: string[]; onConnect: () => void }) {
  const article = draftExportHelp(system, types);
  if (!article) return null;
  return (
    <div className="mt-3 text-sm text-foreground">
      <details className="border-l-2 border-border pl-3">
        <summary className="cursor-pointer font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          {article.system} export guide{" "}
          <span className="block text-xs font-normal text-muted-foreground">
            Draft - steps may vary by version
          </span>
        </summary>
        <article aria-label={`${article.system}: ${article.title}`} className="mt-4 max-w-3xl space-y-4">
          <p className="text-muted-foreground">
            Source: <strong className="text-foreground">{article.source}</strong> · Clearinghouse: {article.clearinghouse}. Menu names and permissions vary by version.
          </p>
          <section><h3 className="font-semibold">Where to get it</h3><ol className="mt-2 list-decimal space-y-2 pl-5">{article.where.map(step => <li key={step}>{step}</li>)}</ol></section>
          <section><h3 className="font-semibold">Date range &amp; format</h3><p className="mt-2">{article.range}</p></section>
          <section><h3 className="font-semibold">Before uploading</h3><p className="mt-2">{article.beforeUploading}</p></section>
          <section><h3 className="font-semibold">Export settings</h3><ul className="mt-2 list-disc space-y-2 pl-5">{article.settings.filter(step => step !== article.beforeUploading).map(step => <li key={step}>{step}</li>)}</ul></section>
          {article.mistakes.length > 0 && (
            <section><h3 className="font-semibold">Common mistakes</h3><ul className="mt-2 list-disc space-y-2 pl-5">{article.mistakes.map(step => <li key={step}>{step}</li>)}</ul></section>
          )}
          <p className="text-muted-foreground">Download to an approved secure location. Do not paste patient details into a help request. Keep each file within the displayed upload limit; split large exports without overlapping dates or rows.</p>
        </article>
      </details>
      <Button variant="ghost" className="mt-2" onClick={onConnect}><Plug className="h-4 w-4" />Connect my system</Button>
    </div>
  );
}