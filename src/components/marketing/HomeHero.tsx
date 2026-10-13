import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { useAuth } from "@/lib/auth";
import urevLogo from "@/assets/urev-logo.png";
import heroArt from "@/assets/urev-hero.jpg";

const links: [string, string][] = [["/#how-it-works", "How it works"], ["/sample-report", "Sample report"], ["/security", "Security"], ["/#faq", "FAQ"]];

export function HomeHero() {
  const { session } = useAuth();
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const art = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let last = scrollY;
    const on = () => {
      const y = scrollY;
      setHidden(y > 80 && y > last);
      setSolid(y > innerHeight * 0.8);
      setScrolled(y > 20);
      last = y;
    };
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menu ? "hidden" : "";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    addEventListener("keydown", esc);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", esc); };
  }, [menu]);

  const tilt = (e: React.MouseEvent) => {
    if (!art.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    art.current.style.transform = `perspective(1200px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`;
  };

  return (
    <section className="uh-frame" aria-labelledby="home-hero-title" onMouseMove={tilt}>
      <header className={`uh-nav ${hidden && !menu ? "is-hidden" : ""} ${solid ? "is-solid" : ""}`}>
        <Link to="/" className="uh-logo" aria-label="UREV home"><img src={urevLogo} alt="UREV" /></Link>
        <nav className="uh-links" aria-label="Main">{links.map(([to, l]) => <Link key={to} to={to} className="uh-link">{l}</Link>)}</nav>
        <div className="uh-nav-right">
          <Link to={session ? "/app" : "/login"} className="uh-pill">{session ? "My portal" : "Log in"}</Link>
          <Link to="/free-audit" className="uh-btn uh-btn-cream uh-hide-sm">Free audit <ArrowRight className="uh-arrow" /></Link>
          <button className={`uh-burger ${menu ? "open" : ""}`} aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu(!menu)}><span /><span /></button>
        </div>
      </header>
      <div className={`uh-menu ${menu ? "open" : ""}`} aria-hidden={!menu}>
        {[...links, [session ? "/app" : "/login", session ? "My portal" : "Log in"], ["/free-audit", "Get your free audit"]].map(([to, l], i) => (
          <Link key={to} to={to} className="uh-menu-link" style={{ transitionDelay: menu ? `${0.1 + i * 0.06}s` : "0s" }} onClick={() => setMenu(false)} tabIndex={menu ? 0 : -1}>{l}</Link>
        ))}
      </div>

      <div className="uh-art" aria-hidden="true"><div ref={art} className="uh-art-tilt"><img src={heroArt} alt="" width={1600} height={1200} className="uh-art-img" /></div></div>

      <div className="uh-copy">
        <p className="uh-eyebrow uh-in" style={{ ["--i" as string]: 0 }}>[ For dermatology &amp; hearing-care practices ] <ArrowRight className="h-3 w-3" /></p>
        <h1 id="home-hero-title" className="uh-h1">
          <span className="uh-line"><span style={{ ["--i" as string]: 1 }}>Find the revenue</span></span>
          <span className="uh-line"><span style={{ ["--i" as string]: 2 }}>your claims leave</span></span>
          <span className="uh-line"><span style={{ ["--i" as string]: 3 }}>behind</span></span>
        </h1>
        <p className="uh-sub uh-in" style={{ ["--i" as string]: 4 }}>A rule-based audit of your 837P/835 data, findings in days, and chart-level review by certified coders.</p>
        <div className="uh-actions uh-in" style={{ ["--i" as string]: 5 }}>
          <Link to="/free-audit" className="uh-btn uh-btn-cream">Start free audit <ArrowRight className="uh-arrow" /></Link>
          <Link to="/sample-report/hearing" className="uh-btn uh-btn-ink">View sample report <ArrowRight className="uh-arrow" /></Link>
        </div>
      </div>

      <button className={`uh-scroll ${scrolled ? "gone" : ""}`} onClick={() => document.getElementById("home-next")?.scrollIntoView({ behavior: "smooth" })}><span className="uh-mouse"><span /></span>Scroll for more</button>
      <p className="uh-est">BAA signed before any upload</p>
    </section>
  );
}
