import { AppShell } from "./ui";

export function ComingSoon({ title }: { title: string }) {
  return (
    <AppShell>
      <h1 className="text-3xl font-bold">{title}</h1>
      <div className="mt-6 rounded-lg border border-border bg-muted p-10 text-center">
        <p className="text-lg font-semibold">Coming soon</p>
        <p className="mt-2 text-muted-foreground">This page isn't ready yet.</p>
      </div>
    </AppShell>
  );
}
