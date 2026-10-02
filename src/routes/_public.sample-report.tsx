import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_public/sample-report")({ component: () => <Outlet /> });
