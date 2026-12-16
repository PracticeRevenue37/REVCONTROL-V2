// Calendar file (.ics) for one booked call. Built in the browser/server from validated fields only; never emailed as an attachment.
export type IcsInput = {
  uid: string;
  startIso: string;
  link: string;
  sequence?: number;
  cancelled?: boolean;
  now?: Date;
};
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** RFC 5545 lines are folded at 75 octets; our fixed fields are short, but links can be long. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}
export function buildIcs(i: IcsInput): string {
  const start = new Date(i.startIso);
  if (!Number.isFinite(start.getTime())) throw new Error("INVALID_SLOT");
  if (!/^[0-9a-f-]{36}$/i.test(i.uid)) throw new Error("INVALID_UID");
  const end = new Date(start.getTime() + 30 * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RevControl//Booking//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${i.cancelled ? "CANCEL" : "PUBLISH"}`,
    "BEGIN:VEVENT",
    `UID:${i.uid}@revcontrolai.com`,
    `DTSTAMP:${stamp(i.now ?? new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SEQUENCE:${i.sequence ?? 0}`,
    `STATUS:${i.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${esc("RevControl call")}`,
    ...(i.link ? [`LOCATION:${esc(i.link)}`, `DESCRIPTION:${esc(`Meeting link: ${i.link}`)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
