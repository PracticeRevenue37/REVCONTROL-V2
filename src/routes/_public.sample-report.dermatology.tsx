import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_public/sample-report/dermatology")({
  beforeLoad: () => {
    throw redirect({ to: "/sample-report", statusCode: 301 });
  },
});
