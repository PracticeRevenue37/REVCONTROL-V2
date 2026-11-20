import { useEffect, useRef } from "react";
import { MeshDrift } from "@/components/marketing/MeshDrift";

/** Pinned horizontal journey: the track slides sideways while the line grows and each step rises in. */
export function HowItWorksTimeline({ steps }: { steps: string[][] }) {
  const sec = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = sec.current,
      t = track.current;
    if (!s || !t) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const run = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = s.getBoundingClientRect();
        // Fluid zoom: the page content is scaled with CSS zoom, so convert the
        // physical viewport width into the track's local (unscaled) units.
        const z = parseFloat(getComputedStyle(s).getPropertyValue("--uh-zoom")) || 1;
        const pin = s.querySelector<HTMLElement>(".hw-pin");
        const pinH = pin ? pin.getBoundingClientRect().height : innerHeight;
        const span = Math.max(1, r.height - pinH);
        const p = reduce ? 1 : Math.min(1, Math.max(0, -r.top / span));
        const shift = Math.max(0, t.scrollWidth - innerWidth / z);
        t.style.transform = reduce ? "" : `translate3d(${-p * shift}px,0,0)`;
        s.style.setProperty("--hw-line", String(Math.min(1, p * 1.08)));
        const n = steps.length;
        s.querySelectorAll<HTMLElement>(".hw-item").forEach((el, i) => {
          const start = 0.08 + (i / n) * 0.78;
          const q = reduce ? 1 : Math.min(1, Math.max(0, (p - start) / 0.14));
          el.style.setProperty("--q", q.toFixed(3));
          el.classList.toggle("is-on", q > 0.98);
        });
      });
    };
    addEventListener("scroll", run, { passive: true });
    addEventListener("resize", run);
    run();
    return () => {
      removeEventListener("scroll", run);
      removeEventListener("resize", run);
      cancelAnimationFrame(raf);
    };
  }, [steps.length]);

  return (
    <section ref={sec} id="how-it-works" className="hw-sec scroll-mt-24" aria-labelledby="hw-title">
      <div className="hw-pin" tabIndex={0} role="region" aria-label="Audit setup steps">
        <MeshDrift />
        <div ref={track} className="hw-track">
          <div className="hw-intro">
            <p className="uh-eyebrow">[ How it works ]</p>
            <h2 id="hw-title" className="hw-title">
              From billing reports to a clear plan
            </h2>
            <p className="hw-period">4 steps · Signed BAA first</p>
          </div>
          <ol className="hw-rail">
            <div className="hw-line" aria-hidden>
              <span className="hw-cap" />
              <span className="hw-fill" />
              <span className="hw-cap" />
            </div>
            {steps.map(([title, desc], i) => (
              <li
                key={title}
                className={`hw-item ${i % 2 ? "hw-bottom" : "hw-top"}`}
                style={{ left: `${4 + i * 24}%` }}
              >
                <span className="hw-stem" aria-hidden>
                  <span className="hw-node" />
                </span>
                <div className="hw-copy">
                  <span className="hw-mask">
                    <span className="hw-num">Step {String(i + 1).padStart(2, "0")}</span>
                  </span>
                  <span className="hw-mask">
                    <h3>{title}</h3>
                  </span>
                  <span className="hw-mask">
                    <p>{desc}</p>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
