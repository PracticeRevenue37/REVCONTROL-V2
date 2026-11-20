import { z } from "zod";
import { authenticatedSecurity } from "./_shared/security.server";

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), search: z.string().max(500).nullable().optional(), status: z.string().max(100).nullable().optional() }).strict(),
  z.object({ action: z.literal("detail"), orgId: z.string().uuid() }).strict(),
]);
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export const getHandler = () => async (request: Request) => {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  if (auth.ctx.role !== "admin" && auth.ctx.role !== "sales")
    return reply({ error: "You do not have access to Organizations." }, 403);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Invalid Organizations request." }, 400);
  const args = parsed.data;
  const { data, error } = args.action === "list"
    ? await auth.db.rpc("admin_org_list", { p_search: args.search ?? null, p_status: args.status ?? null })
    : await auth.db.rpc("admin_org_detail", { p_org: args.orgId });
  if (error) return reply({ error: "Could not complete this request. Please try again." }, error.code === "42501" ? 403 : 500);
  return reply(data);
};