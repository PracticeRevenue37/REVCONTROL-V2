import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button, LinkButton } from "@/components/ui";
import { TextReveal } from "@/components/ui/cascade-text";
import { HyperText } from "@/components/ui/hyper-text";
import { MeshDrift } from "@/components/marketing/MeshDrift";
import heroEmblem from "@/assets/revlens-hero-3d-cut.webp";

export function HomeHero() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(scrollY > 20);
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  return (
    <section className="uh-frame" aria-labelledby="home-hero-title">
      <MeshDrift className="uh-shader-hero" variant="ember" />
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
          <LinkButton to="/free-audit" className="uh-btn uh-btn-cream">
            <span >Start free audit</span>
            <ArrowRight className="uh-arrow" aria-hidden />
          </LinkButton>
          <LinkButton to="/sample-report/hearing" variant="secondary" className="uh-btn">
            <span >View sample report</span>
            <ArrowRight className="uh-arrow" aria-hidden />
          </LinkButton>
        </div>
        <p className="hero-trust">BAA signed before any upload · HIPAA-aligned handling · Non-client data deleted after 90 days</p>
      </div>

      <Button variant="ghost"
        className={`uh-scroll ${scrolled ? "gone" : ""}`}
        onClick={() => document.getElementById("home-next")?.scrollIntoView({ behavior: "smooth" })}
      >
        <span className="uh-mouse">
          <span />
        </span>
        Scroll for more
      </Button>
      <p className="uh-est">BAA signed before any upload</p>
    </section>
  );
}
