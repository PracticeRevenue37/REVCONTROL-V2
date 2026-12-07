import { beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ admin: true, stepErr: null as unknown, rpc: vi.fn() }));
vi.mock("@/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: async () => ({ user: { id: "synthetic" }, db: { rpc: f.rpc } }),
}));
const files: Record<string, string> = { "org-a/f1.csv": "a,b", "org-a/baa/x.pdf": "%PDF" };
const insert = vi.fn(async () => ({}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ insert }),
    storage: {
      from: () => ({
        list: async (prefix: string) => {
          const kids = new Map<string, boolean>();
          for (const p of Object.keys(files)) {
            if (prefix && !p.startsWith(prefix + "/")) continue;
            const rest = prefix ? p.slice(prefix.length + 1) : p;
            const [head, ...more] = rest.split("/");
            kids.set(head!, more.length > 0);
          }
          return { data: [...kids].map(([name, dir]) => (dir ? { name, id: null } : { name, id: "1", metadata: { size: files[prefix ? `${prefix}/${name}` : name]!.length } })), error: null };
        },
        download: async (p: string) => ({ data: new Blob([files[p]!]), error: null }),
      }),
    },
  },
}));
import { unzipSync } from "fflate";
import { handleStorageExport } from "@/backend/fns/storage-export.server";
const req = (action: string) => new Request("https://x.test/fn", { method: "POST", body: JSON.stringify({ action }) });
beforeEach(() => {
  vi.stubEnv("MIGRATION_FILE_EXPORT", "on");
  f.admin = true; f.stepErr = null; insert.mockClear();
  f.rpc.mockImplementation(async (n: string) => (n === "is_admin" ? { data: f.admin } : { error: f.stepErr }));
});

it("refuses non-admins", async () => {
  f.admin = false;
  expect((await handleStorageExport(req("export"))).status).toBe(403);
});
it("is off unless switched on", async () => {
  vi.stubEnv("MIGRATION_FILE_EXPORT", "");
  expect((await handleStorageExport(req("export"))).status).toBe(403);
  expect(await (await handleStorageExport(req("status"))).json()).toEqual({ enabled: false });
});
it("requires a fresh step-up", async () => {
  f.stepErr = { message: "no" };
  expect((await handleStorageExport(req("export"))).status).toBe(403);
  expect(insert).not.toHaveBeenCalled();
});
it("bundles every file at its path with a matching manifest and logs counts only", async () => {
  const res = await handleStorageExport(req("export"));
  const z = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const m = JSON.parse(new TextDecoder().decode(z["manifest.json"]));
  expect(m.count).toBe(2);
  expect(Object.keys(z).sort()).toEqual(["manifest.json", "uploads/org-a/baa/x.pdf", "uploads/org-a/f1.csv"]);
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({ action: "storage_export:uploads:2" }));
});
