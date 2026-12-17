import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui";
import { BOOKING_URL } from "@/lib/constants";
import { Logo } from "@/components/layout/Logo";
import type { RcmAuditReport, RcmBlock } from "@/data/demoHearingReport";
import { maskAcct, maskName } from "@/lib/phi-mask";
import "./report.css";
import { ensureStepUp } from "@/lib/security-client";
import { validatedBrand, type PartnerBrand } from "@/lib/enterprise";
import { reportWording } from "@/lib/report-wording";
import { reportPrintTitle } from "@/lib/report-display";
import { buildTocEntries, pickActiveTocSection } from "@/lib/report-toc";

function Rich({ text = "" }: { text?: string }) {
  return (
    <>
      {reportWording(text)
        .split(/(\*\*[^*]+\*\*)/g)
        .map((part, index) =>
          part.startsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : part,
        )}
    </>
  );
}
function Chip({ value }: { value: string }) {
  return (
    <span
      className={`rcm-chip ${/critical|high|week 1|today/i.test(value) ? "rust" : /medium|at risk|30 days/i.test(value) ? "amber" : /ongoing/i.test(value) ? "green" : "blue"}`}
    >
      {value}
    </span>
  );
}
function TableBlock({
  headers,
  rows: raw,
  appendix,
  filter,
  category,
  mask,
  widths,
  details,
}: {
  headers: string[];
  rows: string[][];
  appendix?: boolean;
  filter?: string;
  category?: string;
  mask?: boolean;
  widths?: number[];
  details?: (string | null)[][];
}) {
  const fixed = !!widths && widths.length === headers.length;
  const pi = headers.findIndex((h) => /^patient/i.test(h)),
    ai = headers.findIndex((h) => /^acc(t|ount)/i.test(h));
  const rows = mask
    ? raw.map((r) => r.map((c, j) => (j === pi ? maskName(c) : j === ai ? maskAcct(c) : c)))
    : raw;
  return (
    <div
      className="rcm-table-scroll"
      tabIndex={0}
      role="region"
      aria-label={appendix ? "Appendix table" : "Report table"}
    >
      <table className={`rcm-table ${appendix ? "rcm-appendix-table" : ""}`} style={fixed ? { tableLayout: "fixed" } : undefined}>
        {fixed && (
          <colgroup>
            {widths?.map((w, i) => (
              <col key={i} style={{ width: `${w * 100}%` }} />
            ))}
          </colgroup>
        )}
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th scope="col" key={i} className={/^(Patient|CPT|Status)$/.test(h) ? "rcm-patient-heading" : h === "Verdict" ? "rcm-verdict-cell" : undefined} style={{ whiteSpace: "normal", overflowWrap: "normal" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              className={
                (filter &&
                  !row.some((cell) => cell.toLowerCase().includes(filter.toLowerCase()))) ||
                (category && row[4] !== category)
                  ? "rcm-screen-filtered"
                  : undefined
              }
            >
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={
                    /^(CPT|Status)$/.test(headers[j] ?? "") ? "rcm-patient-heading" : j === 0 ? "rcm-first-cell" : headers[j] === "Verdict" ? "rcm-verdict-cell" : ""
                  }
                >
                  {j === 0 ? (
                    <>
                      <strong>{reportWording(cell)}</strong>
                      {details?.[i]?.[j] && (
                        <div style={{ fontSize: "0.75rem", lineHeight: 1.4, marginTop: 2, color: "#5b5852", fontWeight: 400 }}>
                          {details[i][j]}
                        </div>
                      )}
                    </>
                  ) : /^(Critical|High|Medium|At risk|Data needed)$/.test(cell) ? (
                    <Chip value={cell} />
                  ) : (
                    <Rich text={cell} />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Block({ b, onBook }: { b: RcmBlock; onBook?: () => void }) {
  b = {
    ...b,
    value: b.value === undefined ? undefined : reportWording(b.value),
    detail: b.detail === undefined ? undefined : reportWording(b.detail),
    extra: b.extra?.map(reportWording),
  };
  if (b.kind === "columns" || b.kind === "row") return null;
  if (b.kind === "text")
    return (
      <p className="rcm-paragraph">
        <Rich text={b.value} />
      </p>
    );
  if (b.kind === "heading") return <h3 className="rcm-subhead">{reportWording(b.value ?? "")}</h3>;
  if (b.kind === "stat")
    return (
      <div className={`rcm-stat ${b.tone ?? "navy"}`}>
        <strong>{b.value}</strong>
        <span>{b.detail}</span>
      </div>
    );
  if (b.kind === "callout")
    return (
      <div className={`rcm-callout ${b.tone === "flag" ? "flag" : "info"}`}>
        <strong>{b.value}</strong>
        <p>
          <Rich text={b.detail} />
        </p>
      </div>
    );
  if (b.kind === "bullet")
    return (
      <div className="rcm-bullet">
        <span aria-hidden="true">•</span>
        <p>
          <Rich text={b.value} />
        </p>
      </div>
    );
  if (b.kind === "ordered" || b.kind === "finding")
    return (
      <div className="rcm-finding">
        <span className="rcm-number">{b.number}</span>
        <div>
          {b.kind === "finding" && <h3 className="rcm-subhead">{reportWording(b.value ?? "")}</h3>}
          <p>
            <Rich text={b.detail ?? (b.kind === "ordered" ? b.value : "")} />
          </p>
        </div>
      </div>
    );
  if (b.kind === "recommendation")
    return (
      <div className="rcm-recommendation">
        <span className="rcm-rec-number">{b.number}</span>
        <div>
          <strong>{b.value}</strong>
          <p>
            <Rich text={b.detail} />
          </p>
        </div>
        <Chip value={b.timing ?? ""} />
      </div>
    );
  if (b.kind === "team")
    return (
      <div className="rcm-team">
        <h3>{b.value}</h3>
        <div>
          <strong>{b.detail}</strong>
          <p>{b.extra?.[0]}</p>
        </div>
      </div>
    );
  if (b.kind === "approach")
    return (
      <div className="rcm-approach">
        <h3>{b.value}</h3>
        <p>{b.detail}</p>
      </div>
    );
  if (b.kind === "action")
    return (
      <div className="rcm-action">
        <h3>{b.value}</h3>
        <ul>
          {b.extra?.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      </div>
    );
  if (b.kind === "score")
    return (
      <div className="rcm-score-intro">
        <div className="rcm-score-box">
          <strong>{b.value}</strong>
          <span>{b.detail}</span>
          <b>{b.extra?.[0]?.replace(/GRADE\s+([A-F])/g, "GRADE\u00a0$1")}</b>
        </div>
        <div>
          <p>{b.extra?.[1]}</p>
          <small>{b.extra?.[2]}</small>
        </div>
      </div>
    );
  if (b.kind === "scoreRow")
    return (
      <div className="rcm-score-row">
        <div>
          <strong>{b.value}</strong>
          <small>{b.detail}</small>
        </div>
        <div className="rcm-score-track">
          <i style={{ width: `${(b.score ?? 0) * 10}%` }} />
        </div>
        <b>{b.score} / 10</b>
      </div>
    );
  if (b.kind === "scale")
    return (
      <div className="rcm-scale">
        <div>
          <span />
          <span />
          <span />
        </div>
        <p>
          {b.extra?.map((s, i) => (
            <b key={i}>{s}</b>
          ))}
        </p>
      </div>
    );
  if (b.kind === "arBar")
    return (
      <div className="rcm-aging">
        <div className="rcm-aging-bar">
          {b.items?.map((item, i) => (
            <span key={i} style={{ flexGrow: item.value ?? 0, flexBasis: 0 }} title={item.label}>
              {item.text}
            </span>
          ))}
        </div>
        <div className="rcm-aging-legend">
          {b.items?.map((item, i) => (
            <span key={i}>{item.label}</span>
          ))}
        </div>
      </div>
    );
  if (b.kind === "info")
    return (
      <div className="rcm-info-grid">
        {b.items?.map((item, i) => (
          <div key={i}>
            <b className="rcm-eyebrow">{item.label}</b>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
    );
  if (b.kind === "contact")
    return (
      <div className="rcm-contact">
        <strong>{b.value}</strong>
        <strong>{b.detail}</strong>
      </div>
    );
  if (b.kind === "links")
    return (
      <div className="rcm-links">
        {b.extra?.map((v, i) => (
          <a key={i} href={b.href ?? "#"}>
            {v}
          </a>
        ))}
      </div>
    );
  if (b.kind === "cta")
    return (
      <div className="rcm-cta">
        <div>
          <h3>{b.value}</h3>
          <p>{b.detail}</p>
        </div>
        <div>
          {b.extra?.[0] && (
            <a href={`tel:${b.extra?.[0]?.replace(/[^\d+]/g, "")}`}>{b.extra?.[0]}</a>
          )}
          <a href={`mailto:${b.extra?.[1]}`}>{b.extra?.[1]}</a>
          <a href={`https://${b.extra?.[2]}`}>{b.extra?.[2]}</a>
          {onBook ? (
            <Button className="no-print" onClick={onBook}>
              Book the review call
            </Button>
          ) : (
            BOOKING_URL && (
              <a className="rcm-book" href={BOOKING_URL} target="_blank" rel="noopener noreferrer">
                Book the review call
              </a>
            )
          )}
        </div>
      </div>
    );
  if (b.kind === "pair")
    return (
      <p className="rcm-paragraph">
        <strong>{b.value}</strong> {b.detail}
      </p>
    );
  return null;
}
function Page({
  report,
  page,
  search,
  category,
  mask,
  brand,
  onBook,
  isTest,
}: {
  report: RcmAuditReport;
  page: RcmAuditReport["pages"][number];
  search: string;
  category: string;
  mask: boolean;
  brand?: PartnerBrand | null;
  onBook?: () => void;
  isTest?: boolean;
}) {
  const isApx = page.nav === "Appendix";
  const firstApx = report.pages.findIndex((p) => p.nav === "Appendix") + 1;
  const blocks = page.blocks;
  const renderBlocks = () =>
    blocks.map((b, index) => {
      if (b.kind === "row") return null;
      if (b.kind === "columns") {
        const rows: string[][] = [];
        const details: (string | null)[][] = [];
        for (let i = index + 1; blocks[i]?.kind === "row"; i++) {
          rows.push(blocks[i].cells ?? []);
          details.push(blocks[i].details ?? []);
        }
        return (
          <TableBlock
            key={index}
            headers={b.cells ?? []}
            rows={rows}
            widths={b.widths}
            details={details}
            appendix={isApx}
            filter={isApx ? search : undefined}
            category={isApx && page.number <= firstApx + 2 ? category : undefined}
            mask={mask}
          />
        );
      }
      return <Block key={index} b={b} onBook={onBook} />;
    });
  return (
    <article
      className={`rcm-page ${page.number === 1 ? "rcm-cover" : ""}`}
      id={`rcm-page-${page.number}`}
      data-rcm-page={page.number}
    >
      {page.number === 1 ? (
        <div className="rcm-cover-band">
          <div className="rcm-brand">
            <Logo className="rcm-logo" {...(brand ? { ...(brand.logo_data ? { src: brand.logo_data } : {}), alt: brand.name } : {})} />
            <div>
              {/* The REVCONTROL logo is a wordmark; repeat a name only for partner brands. */}
              {brand && <b>{brand.name}</b>}
              <small>{brand ? "REVCONTROL by UControl Billing" : report.tagline}</small>
            </div>
          </div>
          <span className="rcm-cover-eyebrow">{page.eyebrow}</span>
          {isTest && <div className="rcm-test-label">Test data - not a real practice</div>}
          <h1>{page.title}</h1>
          <p>
            {report.practiceName}
            <br />
            {report.specialtyLine}
          </p>
        </div>
      ) : (
        <header className="rcm-page-header">
          <div className="rcm-brand">
            <Logo className="rcm-logo" {...(brand ? { ...(brand.logo_data ? { src: brand.logo_data } : {}), alt: brand.name } : {})} />
            <div>
              {/* The REVCONTROL logo is a wordmark; repeat a name only for partner brands. */}
              {brand && <b>{brand.name}</b>}
              <small>{brand ? "REVCONTROL by UControl Billing" : report.tagline}</small>
            </div>
          </div>
          <div className="rcm-header-right">
            <b>
              {report.practiceShort} / {brand?.name ?? report.brandName}
            </b>
            <span>
              {report.reportTitle} · {report.reportDate}
            </span>
          </div>
        </header>
      )}
      <div className="rcm-page-body">
        {page.number !== 1 && (
          <>
            <div className="rcm-eyebrow">{page.eyebrow}</div>
            <h2 className="rcm-page-title">{page.title}</h2>
          </>
        )}
        {renderBlocks()}
      </div>
      {page.number !== 1 && (
        <footer className="rcm-page-footer">
          <span>{report.footer}</span>
          <b>
            {page.number} / {report.pages.length}
          </b>
        </footer>
      )}
    </article>
  );
}
export function RcmReport({
  report,
  sample = false,
  partner,
  onDownload,
  onBook,
  isTest,
}: {
  report: RcmAuditReport;
  sample?: boolean;
  partner?: PartnerBrand | null;
  onDownload?: () => Promise<void>;
  onBook?: () => void;
  isTest?: boolean;
}) {
  const brand = sample ? null : validatedBrand(partner);
  const { entries: toc, pageToSection } = useMemo(
    () => buildTocEntries(report.pages),
    [report],
  );
  const defaultSection = toc[0] ? String(toc[0].number) : "2";
  const [section, setSection] = useState(defaultSection);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lockTargetRef = useRef<string | null>(null);
  const lockTimerRef = useRef<number | null>(null);
  useEffect(() => {
    setSection(defaultSection);
  }, [defaultSection]);
  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    if (brand) {
      node.style.setProperty("--rcm-partner-primary", brand.primary_color);
      node.style.setProperty("--rcm-partner-accent", brand.accent_color);
      node.dataset.partner = "true";
    } else {
      node.style.removeProperty("--rcm-partner-primary");
      node.style.removeProperty("--rcm-partner-accent");
      delete node.dataset.partner;
    }
  }, [brand]);
  const syncActiveSection = useCallback(() => {
    if (lockTargetRef.current) return;
    const root = rootRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-rcm-page]"));
    const positions = nodes
      .map((el) => ({
        number: Number(el.dataset.rcmPage),
        top: el.getBoundingClientRect().top,
      }))
      .filter((p) => Number.isFinite(p.number) && p.number > 1);
    const doc = document.documentElement;
    const atBottom =
      window.innerHeight + window.scrollY >=
      Math.max(doc.scrollHeight, document.body.scrollHeight) - 24;
    const next = pickActiveTocSection(positions, pageToSection, 140, atBottom, defaultSection);
    setSection((prev) => (prev === next ? prev : next));
  }, [pageToSection, defaultSection]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || toc.length === 0) return;
    let raf = 0;
    const schedule = () => {
      if (lockTargetRef.current) {
        if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
        lockTimerRef.current = window.setTimeout(() => {
          lockTargetRef.current = null;
          lockTimerRef.current = null;
          syncActiveSection();
        }, 160);
        return;
      }
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        syncActiveSection();
      });
    };
    const onScrollEnd = () => {
      if (!lockTargetRef.current) return;
      if (lockTimerRef.current) {
        window.clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
      lockTargetRef.current = null;
      syncActiveSection();
    };
    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(schedule, {
            rootMargin: "-96px 0px -55% 0px",
            threshold: [0, 0.1, 0.25, 0.5],
          })
        : null;
    if (observer) {
      for (const el of root.querySelectorAll<HTMLElement>("[data-rcm-page]")) {
        if (Number(el.dataset.rcmPage) > 1) observer.observe(el);
      }
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("scrollend", onScrollEnd, { passive: true });
    schedule();
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (lockTimerRef.current) {
        window.clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
      observer?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scrollend", onScrollEnd);
    };
  }, [syncActiveSection, toc.length]);
  const [mask, setMask] = useState(true);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [unmaskUntil, setUnmaskUntil] = useState(0);
  useEffect(() => {
    if (sample || !unmaskUntil) return;
    const id = window.setTimeout(
      () => {
        setMask(true);
        setUnmaskUntil(0);
      },
      Math.max(0, unmaskUntil - Date.now()),
    );
    return () => window.clearTimeout(id);
  }, [sample, unmaskUntil]);
  const unmask = async (hide: boolean) => {
    if (hide || sample) {
      setMask(hide);
      return;
    }
    try {
      await ensureStepUp();
      setMask(false);
      setUnmaskUntil(Date.now() + 5 * 60_000);
    } catch {
      setSecurityError("Identity verification is required to show patient names.");
    }
  };
  const print = async () => {
    try {
      if (!sample) await ensureStepUp();
      document.title = reportPrintTitle(report.practiceName, report.reportDate);
      window.print();
    } catch {
      setSecurityError("Identity verification is required to export this report.");
    }
  };
  const categories = useMemo(
    () =>
      [
        ...new Set(
          report.pages
            .filter((p) => p.nav === "Appendix")
            .slice(0, 3)
            .flatMap((p) =>
              p.blocks
                .filter((b) => b.kind === "row")
                .map((b) => b.cells?.[4])
                .filter((v): v is string => Boolean(v)),
            ),
        ),
      ].sort(),
    [report],
  );
  useEffect(() => {
    const previous = document.title;
    document.title = reportPrintTitle(report.practiceName, report.reportDate);
    return () => {
      document.title = previous;
    };
  }, [report]);
  function jump(v: string) {
    setSection(v);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    lockTargetRef.current = v;
    if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
    const target =
      rootRef.current?.querySelector<HTMLElement>(`#rcm-page-${v}`) ??
      document.getElementById(`rcm-page-${v}`);
    target?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    lockTimerRef.current = window.setTimeout(
      () => {
        lockTargetRef.current = null;
        lockTimerRef.current = null;
        syncActiveSection();
      },
      reduced ? 120 : 1800,
    );
  }
  return (
    <div className="rcm-report" ref={rootRef}>
      <div className="rcm-toolbar no-print">
        <div>
          <strong>{report.reportTitle}</strong>
          <small>{report.practiceName}</small>
        </div>
        <div className="rcm-toolbar-actions">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={mask} onChange={(e) => void unmask(e.target.checked)} />
            Hide patient names
          </label>
          <Button variant="secondary" aria-label="Print" title="Print" onClick={print}>
            <Printer size={16} />
            Print
          </Button>
          <Button aria-label="Download PDF" title="Download PDF" onClick={onDownload ?? print}>
            <Download size={16} />
            Download PDF
          </Button>
        </div>
      </div>
      {securityError && (
        <p role="alert" className="no-print">
          {securityError}
        </p>
      )}
      {sample && <div className="rcm-sample no-print">{report.banner}</div>}
      <div className="rcm-shell">
        <aside className="rcm-toc no-print">
          <div className="rcm-toc-title">CONTENTS</div>
          <nav aria-label="Report contents">
            {toc.map(({ nav, number }) => (
              <a
                key={number}
                href={`#rcm-page-${number}`}
                onClick={(e) => {
                  e.preventDefault();
                  jump(String(number));
                }}
                aria-current={section === String(number) ? "location" : undefined}
                className={section === String(number) ? "active" : ""}
              >
                {nav}
              </a>
            ))}
          </nav>
        </aside>
        <div className="rcm-pages">
          <div className="rcm-mobile-toc no-print">
            <label htmlFor="rcm-section">CONTENTS</label>
            <select id="rcm-section" value={section} onChange={(e) => jump(e.target.value)}>
              {toc.map(({ nav, number }) => (
                <option key={number} value={number}>
                  {nav}
                </option>
              ))}
            </select>
          </div>
          <div className="rcm-search no-print">
            <Search size={16} />
            <input
              aria-label="Search appendix"
              placeholder="Search appendix accounts, patients, categories…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Appendix category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          {report.pages.map((page) => (
            <Page
              key={page.number}
              report={report}
              page={page}
              search={search}
              category={category}
              mask={mask}
              brand={brand}
              onBook={onBook}
              isTest={isTest}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
