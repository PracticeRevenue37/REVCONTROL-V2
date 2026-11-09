import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle } from "./dialog";

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  stayOpenOnOutside,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  stayOpenOnOutside?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        onInteractOutside={stayOpenOnOutside ? (e) => e.preventDefault() : undefined}
        className={`ui-modal ${wide ? "!max-w-4xl" : ""}`}
      >
        <DialogTitle>{title}</DialogTitle>
        <div>{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">{footer}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
