/** Focus and briefly outline the field a disabled button is waiting for: explicit id first, else the first empty field nearby. */
export function flashMissingField(from: HTMLElement, targetId?: string) {
  const scope =
    from.closest("form, [role=dialog], section, .card, [class*=card]") ??
    from.parentElement?.parentElement ??
    document.body;
  const empty = (el: Element) =>
    el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")
      ? !el.checked
      : (el as HTMLInputElement).value?.trim?.() === "";
  const field =
    (targetId && document.getElementById(targetId)) ||
    [
      ...scope.querySelectorAll<HTMLElement>(
        "input:not([type=hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled)",
      ),
    ].find(empty);
  if (!field) return;
  field.focus({ preventScroll: false });
  field.classList.add("hint-flash");
  window.setTimeout(() => field.classList.remove("hint-flash"), 1600);
}
