import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { useAuth } from "@/lib/auth";
import { TextReveal } from "@/components/ui/cascade-text";
import { HyperText } from "@/components/ui/hyper-text";
import { MeshDrift } from "@/components/marketing/MeshDrift";
import revcontrolLogo from "@/assets/revcontrol-logo.png.asset.json";
import heroEmblem from "@/assets/revlens-hero-3d-cut.webp";

const links: [string, string][] = [
  ["/#how-it-works", "How it works"],
  ["/sample-report", "Sample report"],
  ["/security", "Security"],
  ["/#faq", "FAQ"],
];

export function HomeHero() {
  const { session } = useAuth();
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let last = scrollY;
    const on = () => {
      const y = scrollY;
      setHidden(y > 80 && y > last);
      setSolid(y > 60);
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
    return () => {
      document.body.style.overflow = "";
      removeEventListener("keydown", esc);
    };
  }, [menu]);

  return (
    <section className="uh-frame" aria-labelledby="home-hero-title">
      <MeshDrift className="uh-shader-hero" variant="ember" />
      <header className={`uh-nav ${hidden && !menu ? "is-hidden" : ""} ${solid ? "is-solid" : ""}`}>
        <Link to="/" className="uh-logo" aria-label="REVCONTROL home">
          <img src={revcontrolLogo.url} alt="REVCONTROL" />
        </Link>
        <nav className="uh-links" aria-label="Main">
          {links.map(([to, l]) => (
            <Link key={to} to={to} className="uh-link">
              {l}
            </Link>
          ))}
        </nav>
        <div className="uh-nav-right">
          <Link to="/login" className="uh-pill">
            Log in
          </Link>
          <Link to="/free-audit" className="uh-btn uh-btn-cream uh-hide-sm">
            Free audit <ArrowRight className="uh-arrow" />
          </Link>
          <button
            className={`uh-burger ${menu ? "open" : ""}`}
            aria-label={menu ? "Close menu" : "Open menu"}
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <span />
            <span />
          </button>
        </div>
      </header>
      <div className={`uh-menu ${menu ? "open" : ""}`} aria-hidden={!menu}>
        {[
          ...links,
          [session ? "/app" : "/login", session ? "My portal" : "Log in"],
          ["/free-audit", "Get your free audit"],
        ].map(([to, l], i) => (
          <Link
            key={to}
            to={to}
            className="uh-menu-link"
            style={{ transitionDelay: menu ? `${0.1 + i * 0.06}s` : "0s" }}
            onClick={() => setMenu(false)}
            tabIndex={menu ? 0 : -1}
          >
            {l}
          </Link>
        ))}
      </div>

      <div className="uh-art" aria-hidden="true">
        <img src={heroEmblem} alt="" className="uh-art-img" />
      </div>

      <div className="uh-copy">
        <p className="uh-eyebrow uh-in" style={{ ["--i" as string]: 0 }}>
          [ For dermatology &amp; hearing-care practices ] <ArrowRight className="h-3 w-3" />
        </p>
        <h1 id="home-hero-title" className="uh-h1">
          <span className="uh-heading-mobile">Find the revenue your claims leave behind</span>
          <span className="uh-line uh-heading-desktop">
            <TextReveal
              text="Find the revenue"
              style={{ ["--i" as string]: 1 }}
              hoverColor="var(--uh-accent)"
            />
          </span>
          <span className="uh-line uh-heading-desktop">
            <TextReveal
              text="your claims leave behind"
              style={{ ["--i" as string]: 2 }}
              hoverColor="var(--uh-accent)"
            />
          </span>
        </h1>
        <p className="uh-sub uh-in" style={{ ["--i" as string]: 4 }}>
          <HyperText text="A rule-based audit of your 837P/835 data, most reports ready in about 30 minutes (up to 1 business day if our team does a final quality check), and chart-level review by certified coders." />
        </p>
        <div className="uh-actions uh-in" style={{ ["--i" as string]: 5 }}>
          <Link to="/free-audit" className="uh-btn uh-btn-cream uh-flow">
            <ArrowRight className="uh-flow-a1" aria-hidden />
            <span className="uh-flow-t">Start free audit</span>
            <span className="uh-flow-c" aria-hidden />
            <ArrowRight className="uh-flow-a2" aria-hidden />
          </Link>
          <Link to="/sample-report/hearing" className="uh-btn uh-btn-ink uh-flow">
            <ArrowRight className="uh-flow-a1" aria-hidden />
            <span className="uh-flow-t">View sample report</span>
            <span className="uh-flow-c" aria-hidden />
            <ArrowRight className="uh-flow-a2" aria-hidden />
          </Link>
        </div>
      </div>

      <button
        className={`uh-scroll ${scrolled ? "gone" : ""}`}
        onClick={() => document.getElementById("home-next")?.scrollIntoView({ behavior: "smooth" })}
      >
        <span className="uh-mouse">
          <span />
        </span>
        Scroll for more
      </button>
      <p className="uh-est">BAA signed before any upload</p>
    </section>
  );
}
