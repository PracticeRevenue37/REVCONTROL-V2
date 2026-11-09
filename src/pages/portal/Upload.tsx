import { PageHeader } from "@/components/ui";
import { UploadCenter } from "@/components/upload/UploadCenter";

export default function Upload() {
  return (
    <div>
      <PageHeader
        title="Upload center"
        subtitle="Export these reports from your PM system and upload them here"
      />
      <UploadCenter />
    </div>
  );
}
