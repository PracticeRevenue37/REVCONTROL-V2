import { useEffect, useState } from "react";
import { useAsync } from "@/lib/hooks";
import { invoke, rpc, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Loadable,
  PageHeader,
  Select,
} from "@/components/ui";
import {
  API_SCOPES,
  ENTERPRISE_AVAILABLE,
  canCreateOrganizationKey,
  canOpenEnterprise,
  type EnterpriseAccount,
  type GroupSummary,
  type PartnerBrand,
} from "@/lib/enterprise";
import { KeyRound, Plus, RotateCw, Trash2, Save } from "lucide-react";

const money = (v: number | null) =>
  v === null
    ? "—"
    : `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export default function Enterprise() {
  return ENTERPRISE_AVAILABLE ? <EnterpriseWorkspace /> : (
    <Alert kind="info">Groups, partners and API keys are off. No configuration changes are available.</Alert>
  );
}

function EnterpriseWorkspace() {
  const { ctx } = useAuth();
  const [account, setAccount] = useState("");
  const [includeTest, setIncludeTest] = useState(false);
  const accounts = useAsync(
    () => invoke<{ accounts: EnterpriseAccount[] }>("enterprise", { action: "overview" }),
    [],
  );
  const selected = account || accounts.data?.accounts[0]?.id || "";
  const rollup = useAsync(
    () =>
      selected
        ? rpc<GroupSummary>("enterprise_dashboard", {
            p_account: selected,
            p_include_test: includeTest,
          })
        : Promise.resolve(null),
    [selected, includeTest],
  );
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState("group");
  const [client, setClient] = useState("");
  const change = async (action: string, data: Record<string, unknown>) => {
    setErr("");
    try {
      await invoke("enterprise", { action: "configure", data: { action, ...data } });
      accounts.reload(true);
      rollup.reload(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  if (
    !accounts.loading &&
    !accounts.error &&
    !canOpenEnterprise(ctx?.role, accounts.data?.accounts ?? [])
  )
    return <Alert kind="info">No group or partner access is assigned to this account.</Alert>;
  return (
    <div className="space-y-6">
      <PageHeader title="Groups & partners" />
      {err && <Alert kind="error">{err}</Alert>}
      <Loadable state={accounts}>
        {({ accounts: rows }) => (
          <>
            <div className="flex flex-wrap items-end gap-4">
              <Field label="Group or partner">
                <Select
                  value={selected}
                  onChange={(e) => setAccount(e.target.value)}
                  options={rows.map((a) => [a.id, `${a.name} · ${a.kind}`])}
                />
              </Field>
              {ctx?.role === "admin" && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={includeTest}
                    onChange={(e) => setIncludeTest(e.target.checked)}
                  />
                  Include test practices
                </label>
              )}
            </div>
            {!rows.length && (
              <Alert kind="info">
                No group or partner memberships are assigned to your account.
              </Alert>
            )}
            <Loadable state={rollup}>
              {(summary) =>
                summary && (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      {[
                        ["Practices", String(summary.practices)],
                        ["Published opportunity", money(summary.opportunity)],
                        ["Underpayments", money(summary.underpayments)],
                        ["Recovered", money(summary.recovered)],
                      ].map(([label, value]) => (
                        <Card key={label} title={label}>
                          <strong className="text-2xl">{value}</strong>
                        </Card>
                      ))}
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {summary.clients.map((c) => (
                        <Card
                          key={c.org_id}
                          title={c.name}
                          actions={c.is_test ? <Badge tone="amber">TEST</Badge> : undefined}
                        >
                          <p className="text-sm text-ink-muted">{c.location ?? "Practice"}</p>
                          {c.report ? (
                            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                              <dt>Opportunity</dt>
                              <dd>{money(c.report.opportunity)}</dd>
                              <dt>Underpayments</dt>
                              <dd>{money(c.report.underpayments)}</dd>
                              <dt>Recovered</dt>
                              <dd>{money(c.recovered)}</dd>
                              <dt>Published</dt>
                              <dd>{c.report.published_at.slice(0, 10)}</dd>
                            </dl>
                          ) : (
                            <p className="mt-3 text-sm">No published report</p>
                          )}
                          <p className="mt-3 break-all text-xs text-ink-muted">{c.org_id}</p>
                          <Button
                            variant="secondary"
                            className="mt-3"
                            onClick={() => setClient(c.org_id)}
                          >
                            <KeyRound size={16} />
                            Client access
                          </Button>
                        </Card>
                      ))}
                    </div>
                  </>
                )
              }
            </Loadable>
            {selected && (
              <>
                <Card title="Client assignment">
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Practice ID">
                      <Input value={client} onChange={(e) => setClient(e.target.value)} />
                    </Field>
                    <Button
                      onClick={() => void change("link", { account_id: selected, org_id: client })}
                      disabled={!client}
                      hint="Enter a practice ID"
                    >
                      <Plus size={16} />
                      Link authorized practice
                    </Button>
                  </div>
                </Card>
                {rows.find((a) => a.id === selected)?.kind === "partner" && (
                  <BrandEditor account={selected} />
                )}
              </>
            )}
          </>
        )}
      </Loadable>
      {ctx?.role === "admin" && (
        <Card title="Create group or partner">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Type">
              <Select
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                options={[
                  ["group", "Group"],
                  ["partner", "Partner"],
                ]}
              />
            </Field>
            <Button
              disabled={!name}
              hint="Enter a name to create"
              onClick={() => void change("create", { name, kind })}
            >
              <Plus size={16} />
              Create
            </Button>
          </div>
          <MemberEditor account={selected} />
        </Card>
      )}
      <ApiAccess org={client || ctx?.org_id || ""} />
    </div>
  );
}
function MemberEditor({ account }: { account: string }) {
  const [user, setUser] = useState(""),
    [role, setRole] = useState("viewer"),
    [err, setErr] = useState("");
  const save = async (active: boolean) => {
    try {
      await invoke("enterprise", {
        action: "configure",
        data: { action: "member", account_id: account, user_id: user, role, active },
      });
      setErr(active ? "Membership saved." : "Membership revoked.");
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <div className="mt-5 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Existing user ID">
          <Input value={user} onChange={(e) => setUser(e.target.value)} />
        </Field>
        <Field label="Group role">
          <Select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            options={[
              ["viewer", "Summary viewer"],
              ["admin", "Group / partner admin"],
            ]}
          />
        </Field>
        <Button disabled={!account || !user} hint="Enter a user ID" onClick={() => void save(true)}>
          <Save size={16} />
          Assign
        </Button>
        <Button variant="secondary" disabled={!account || !user} onClick={() => void save(false)}>
          <Trash2 size={16} />
          Revoke
        </Button>
      </div>
      {err && <p role="status">{err}</p>}
    </div>
  );
}
function BrandEditor({ account }: { account: string }) {
  const [name, setName] = useState(""),
    [primary, setPrimary] = useState("#111111"),
    [accent, setAccent] = useState("#F26A21"),
    [domain, setDomain] = useState(""),
    [logo, setLogo] = useState<string | null>(null),
    [msg, setMsg] = useState("");
  const state = useAsync(async () => {
    const { supabase } = await import("@/lib/supabase");
    const r = await supabase
      .from("partner_brands")
      .select("*")
      .eq("account_id", account)
      .maybeSingle();
    if (r.error) throw r.error;
    const b = r.data as PartnerBrand | null;
    if (b) {
      setName(b.name);
      setPrimary(b.primary_color);
      setAccent(b.accent_color);
      setDomain(b.custom_domain ?? "");
      setLogo(b.logo_data ?? null);
    } else {
      setName("");
      setLogo(null);
      setDomain("");
    }
    return b;
  }, [account]);
  const save = async () => {
    try {
      await invoke("enterprise", {
        action: "configure",
        data: {
          action: "brand",
          account_id: account,
          name,
          primary_color: primary,
          accent_color: accent,
          logo_data: logo,
          custom_domain: domain || null,
        },
      });
      state.reload(true);
      setMsg("Brand saved. Domain remains inactive until verified.");
    } catch (e) {
      setMsg(errorText(e));
    }
  };
  return (
    <Card title="Partner brand">
      <Loadable state={state}>
        {(b) => (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Partner name">
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
              </Field>
              <Field label="Custom domain">
                <Input value={domain} onChange={(e) => setDomain(e.target.value.toLowerCase())} />
              </Field>
              <Field label="Primary color">
                <input
                  type="color"
                  aria-label="Primary color"
                  value={primary}
                  onChange={(e) => setPrimary(e.target.value)}
                  className="h-11 w-20"
                />
              </Field>
              <Field label="Accent color">
                <input
                  type="color"
                  aria-label="Accent color"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  className="h-11 w-20"
                />
              </Field>
              <Field label="PNG logo (250 KB maximum)">
                <Input
                  type="file"
                  accept="image/png"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 250000 || file.type !== "image/png") {
                      setMsg("Choose a PNG under 250 KB.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => setLogo(String(reader.result));
                    reader.readAsDataURL(file);
                  }}
                />
              </Field>
            </div>
            {logo && (
              <img
                src={logo}
                alt={name || "Partner logo"}
                className="max-h-16 max-w-48 object-contain"
              />
            )}
            <p className="text-sm">
              Custom domain:{" "}
              {b?.domain_verified ? "Verified" : "Not verified – ask your REVCONTROL contact"}
            </p>
            <Button disabled={!name} hint="Enter a partner name" onClick={() => void save()}>
              <Save size={16} />
              Save brand
            </Button>
            {msg && <p role="status">{msg}</p>}
          </div>
        )}
      </Loadable>
    </Card>
  );
}
type ApiKey = {
  id: string;
  name: string;
  scopes: string[];
  expires_at: string;
  revoked_at: string | null;
};
function ApiAccess({ org }: { org: string }) {
  const { ctx } = useAuth();
  const keys = useAsync(
    () =>
      org
        ? invoke<{ keys: ApiKey[] }>("enterprise", { action: "keys", org_id: org })
        : Promise.resolve({ keys: [] }),
    [org],
  );
  const [name, setName] = useState(""),
    [days, setDays] = useState(90),
    [scopes, setScopes] = useState<string[]>(["audits:read"]),
    [secret, setSecret] = useState(""),
    [msg, setMsg] = useState("");
  const sso = useAsync(
    () =>
      org
        ? invoke<{
            sso: { domain: string; provider_id: string; sso_only: boolean } | null;
            reason: string;
          }>("enterprise", { action: "sso", org_id: org })
        : Promise.resolve(null),
    [org],
  );
  const [provider, setProvider] = useState(""),
    [domain, setDomain] = useState("");
  useEffect(() => {
    setSecret("");
    setMsg("");
  }, [org]);
  useEffect(() => {
    if (!secret) return;
    const timer = setTimeout(() => setSecret(""), 60000);
    return () => clearTimeout(timer);
  }, [secret]);
  const mutate = async (action: string, data: Record<string, unknown>) => {
    setSecret("");
    setMsg("");
    try {
      const result = await invoke<{ key?: string }>("enterprise", { action, org_id: org, data });
      setSecret(result.key ?? "");
      keys.reload(true);
      setMsg(
        action === "key-revoke"
          ? "Key revoked."
          : "Key created. Copy it now; it will not be shown again.",
      );
    } catch (e) {
      setMsg(errorText(e));
    }
  };
  return (
    <>
      <Card title="Organization API keys">
        <p className="mb-4 break-all text-sm">Organization: {org || "None selected"}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Key name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Expires in days">
            <Input
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="my-4 flex flex-wrap gap-4">
          {API_SCOPES.map((scope) => (
            <label key={scope} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={scopes.includes(scope)}
                onChange={(e) =>
                  setScopes((s) =>
                    e.target.checked ? [...s, scope] : s.filter((v) => v !== scope),
                  )
                }
              />
              {scope}
            </label>
          ))}
        </div>
        <Button
          disabled={!org || !name || !scopes.length}
          hint={
            !org
              ? "Choose an organization first"
              : !name
                ? "Enter a key name"
                : "Choose at least one access scope"
          }
          onClick={() => void mutate("key-create", { name, days, scopes })}
        >
          <Plus size={16} />
          Create key
        </Button>
        {secret && (
          <div className="mt-4">
            <Field label="New key (shown once)">
              <Input readOnly value={secret} autoComplete="off" />
            </Field>
            <Button variant="secondary" onClick={() => setSecret("")}>
              Dismiss
            </Button>
          </div>
        )}
        {msg && (
          <p className="mt-3" role="status">
            {msg}
          </p>
        )}
        <Loadable state={keys}>
          {({ keys: rows }) => (
            <div className="mt-4 space-y-3">
              {rows.map((k) => (
                <div
                  key={k.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"
                >
                  <div>
                    <strong>{k.name}</strong>
                    <p className="text-sm">
                      {k.revoked_at ? "Revoked" : `Expires ${k.expires_at.slice(0, 10)}`} ·{" "}
                      {k.scopes.join(", ")}
                    </p>
                  </div>
                  {!k.revoked_at && (
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        title="Rotate key"
                        aria-label={`Rotate ${k.name}`}
                        onClick={() =>
                          void mutate("key-create", {
                            name: k.name,
                            scopes: k.scopes,
                            days,
                            replace_id: k.id,
                          })
                        }
                      >
                        <RotateCw size={16} />
                      </Button>
                      <Button
                        variant="secondary"
                        title="Revoke key"
                        aria-label={`Revoke ${k.name}`}
                        onClick={() => void mutate("key-revoke", { id: k.id })}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Loadable>
      </Card>
      <Card title="Company sign-in">
        <Loadable state={sso}>
          {(r) => (
            <>
              <p className="text-sm">{r?.sso?.domain ?? "SAML provider not configured"}</p>
              <p className="mt-3 text-sm">{r?.reason}</p>
              {ctx?.role === "admin" && (
                <>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field label="Configured SAML provider ID">
                      <Input value={provider} onChange={(e) => setProvider(e.target.value)} />
                    </Field>
                    <Field label="Company email domain">
                      <Input value={domain} onChange={(e) => setDomain(e.target.value)} />
                    </Field>
                  </div>
                  <Button
                    className="mt-3"
                    disabled={!provider || !domain || !org}
                    hint={
                      !org
                        ? "Choose an organization first"
                        : !provider
                          ? "Enter the SAML provider ID"
                          : "Enter the company email domain"
                    }
                    onClick={async () => {
                      try {
                        await (await import("@/lib/security-client")).ensureStepUp();
                        await rpc("enterprise_sso_save", {
                          p_org: org,
                          p_provider: provider,
                          p_domain: domain,
                        });
                        sso.reload(true);
                      } catch (e) {
                        setMsg(errorText(e));
                      }
                    }}
                  >
                    <Save size={16} />
                    Bind configured provider
                  </Button>
                </>
              )}
            </>
          )}
        </Loadable>
      </Card>
      <Card title="Webhooks">
        <p>Coming soon – ask your REVCONTROL contact. Secure outbound delivery is not configured.</p>
        <p className="mt-2 text-sm">report.published · appeal.updated · sync.failed</p>
      </Card>
    </>
  );
}
