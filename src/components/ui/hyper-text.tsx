import { useEffect, useRef, useState } from "react";

const alphabets = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

interface HyperTextProps {
  text: string;
  className?: string;
  duration?: number;
}

/**
 * Scramble/decode body-text effect: on hover the letters cycle through random
 * characters and settle left to right. Words stay unbreakable so normal
 * paragraph wrapping is preserved. Progress is time-based, so the animation
 * always completes in `duration` ms even when frames are slow.
 */
export function HyperText({ text, className = "", duration = 800 }: HyperTextProps) {
  const [display, setDisplay] = useState<string[]>(() => text.split(""));
  const raf = useRef(0);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    return () => cancelAnimationFrame(raf.current);
  }, []);

  const start = () => {
    if (reduced.current) return;
    cancelAnimationFrame(raf.current);
    const chars = text.split("");
    const t0 = performance.now();
    const step = () => {
      const progress = ((performance.now() - t0) / duration) * text.length;
      if (progress >= text.length) {
        setDisplay(chars);
        return;
      }
      setDisplay(
        chars.map((c, i) =>
          c === " "
            ? c
            : i <= progress
              ? c
              : alphabets[Math.floor(Math.random() * alphabets.length)],
        ),
      );
      raf.current = requestAnimationFrame(step);
    };
    step();
  };

  let offset = 0;
  const words = text.split(" ").map((w) => {
    const start2 = offset;
    offset += w.length + 1;
    return { w, start: start2 };
  });

  return (
    <span
      className={`hyper-text inline ${className}`.trim()}
      onMouseEnter={start}
      aria-label={text}
    >
      {words
        .map(({ w, start }, wi) => (
          <span key={wi} className="inline-block whitespace-nowrap">
            {w.split("").map((_, ci) => (
              <span key={ci} className="inline-block min-w-[0.1em]">
                {display[start + ci]}
              </span>
            ))}
          </span>
        ))
        .reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " ", el] : [el]), [])}
    </span>
  );
}

export default HyperText;
