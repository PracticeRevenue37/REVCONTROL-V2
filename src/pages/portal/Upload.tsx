import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { PageHeader } from "@/components/ui";
import { UploadCenter } from "@/components/upload/UploadCenter";

export default function Upload() {
  const open = useAsync(() => rpc<boolean>("uploads_open"), []);
  const closed = open.data === false;
  return (
    <div>
      <PageHeader
        title="Upload center"
        subtitle={
          closed
            ? "File uploads are currently closed while we schedule your audit."
            : "Export these reports from your PM system and upload them here"
        }
      />
      <UploadCenter />
    </div>
  );
}
