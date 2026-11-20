import { useEffect, useRef } from "react";
import { FileSignature, Upload, ScanLine, ClipboardCheck } from "lucide-react";

const icons = [FileSignature, Upload, ScanLine, ClipboardCheck];

/** All steps stay visible; only the connecting line animates. */
export function HowItWorksTimeline({ steps }: { steps: string[][] }) {
  const sec = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sec.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        section.classList.add("is-in");
        observer.disconnect();
      }
    }, { threshold: 0.2 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sec} id="how-it-works" className="uh-sec audit-journey scroll-mt-24" aria-labelledby="hw-title">
      <div className="uh-wrap">
          <div>
            <p className="uh-eyebrow">[ How it works ]</p>
            <h2 id="hw-title" className="uh-h2">
              From billing reports to a clear plan
            </h2>
            <p className="uh-body">4 steps · Signed BAA first</p>
          </div>
          <ol className="journey-steps">
            {steps.map(([title, desc], i) => {
              const Icon = icons[i] ?? ClipboardCheck;
              return <li key={title}>
                <div className="journey-marker"><span>{String(i + 1).padStart(2, "0")}</span><Icon size={20} aria-hidden="true" /></div>
                    <h3>{title}</h3>
                    <p>{desc}</p>
              </li>;
            })}
          </ol>
      </div>
    </section>
  );
}
