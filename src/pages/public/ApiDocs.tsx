import spec from "@/data/enterprise-openapi.json";
import { Download } from "lucide-react";
import { Button } from "@/components/ui";

export default function ApiDocs() {
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "revcontrol-openapi-v1.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">Version {spec.info.version}</p>
          <h1 className="text-3xl font-semibold">REVCONTROL Organization API</h1>
        </div>
        <Button variant="secondary" onClick={download}>
          <Download size={16} />
          OpenAPI file
        </Button>
      </div>
      <p className="text-muted-foreground">{spec.info.description}</p>
      <section className="space-y-3 border-y border-border py-6">
        <h2 className="text-xl">Authentication</h2>
        <p>{spec.components.securitySchemes.organizationKey.description}</p>
        <p>Authorization: Bearer &lt;organization API key&gt;</p>
        <p>Scopes: audits:read · findings:read · reports:read</p>
      </section>
      <section className="space-y-7">
        <h2 className="text-xl">Endpoints</h2>
        {Object.entries(spec.paths).map(([path, { get }]) => (
          <article key={path} className="min-w-0 border-b border-border pb-6">
            <p className="break-all font-mono text-sm">
              <strong>GET</strong> {path}
            </p>
            <h3 className="mt-2 text-lg">{get.summary}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{get.description}</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {get.parameters.map((p) => (
                <div key={p.name}>
                  <dt className="font-mono text-sm">{p.name}</dt>
                  <dd className="text-sm text-muted-foreground">
                    {p.in} ·{" "}
                    {"description" in p
                      ? p.description
                      : "Report identifier or temporary PDF ticket"}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm">
              Responses:{" "}
              {Object.entries(get.responses)
                .map(([status, r]) => `${status} ${r.description}`)
                .join(" · ")}
            </p>
          </article>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl">Webhooks</h2>
        <p>{spec["x-webhooks"].status}</p>
        <p>{spec["x-webhooks"].events.join(" · ")}</p>
        <p className="text-sm">{spec["x-webhooks"].signature}</p>
        <p className="text-sm">{spec["x-webhooks"].delivery}</p>
      </section>
      <p className="text-sm text-ink-muted">REVCONTROL by UControl Billing</p>
    </div>
  );
}
