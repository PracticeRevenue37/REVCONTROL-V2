import { DetectedPayersCard } from "@/components/upload/DetectedPayersCard";

/** Payers are detected automatically from uploaded files; practices only confirm uncertain matches. */
export function PayersEditor({ onChange }: { onChange?: () => void }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Payers are detected automatically from your uploaded files. Confident payer ID and name matches are confirmed automatically; review any marked &ldquo;Please confirm&rdquo;.
      </p>
      <DetectedPayersCard embedded onChange={onChange} />
    </div>
  );
}
