import { useEffect } from "react";

/** Scroll reveals, counters, progress bar and timeline fill for the homepage. Content stays visible without JS. */
export function useHomeMotion(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.classList.add("motion-ready");
    const reveal = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const t = e.target as HTMLElement;
        t.classList.add("is-in");
        if (t.dataset.count && !reduce) countUp(t); 
        reveal.unobserve(t);
      }
    }, { threshold: 0.15 });
    el.querySelectorAll("[data-reveal],[data-stagger] > *,[data-count]").forEach((n, i, all) => {
      const p = n.parentElement;
      if (p?.hasAttribute("data-stagger")) (n as HTMLElement).style.setProperty("--d", `${Array.from(p.children).indexOf(n) * 0.1}s`);
      reveal.observe(n);
      void all; void i;
    });
    const bar = el.querySelector<HTMLElement>(".uh-progress");
    const line = el.querySelector<HTMLElement>(".uh-timeline");
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - innerHeight;
        if (bar) bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
        if (line) {
          const r = line.getBoundingClientRect();
          const p = Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top) / r.height));
          line.style.setProperty("--fill", String(p));
          const lis = line.querySelectorAll<HTMLElement>("li");
          const now = Math.min(lis.length - 1, Math.max(0, Math.floor(p * lis.length)));
          lis.forEach((li, i) => { li.classList.toggle("lit", i < now || p >= 0.999); li.classList.toggle("now", i === now); });
        }
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { reveal.disconnect(); removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [root]);
}

function countUp(t: HTMLElement) {
  const target = Number(t.dataset.count);
  const suffix = t.dataset.suffix ?? "";
  const start = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / 1600);
    t.textContent = `${Math.round(target * (1 - Math.pow(1 - k, 3)))}${suffix}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
