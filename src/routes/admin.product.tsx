import { createFileRoute } from "@tanstack/react-router";
import ProductOperations from "@/pages/admin/ProductOperations";
import { useAuth } from "@/lib/auth";
import { Alert } from "@/components/ui";
const title = "Product operations · REVCONTROL",
  description = "REVCONTROL administrator feature flags, incidents and release notes.";
export const Route = createFileRoute("/admin/product")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminProduct,
});

function AdminProduct() {
  const { ctx } = useAuth();
  return ctx?.role === "admin" ? (
    <ProductOperations />
  ) : (
    <Alert>Administrator access required.</Alert>
  );
}
