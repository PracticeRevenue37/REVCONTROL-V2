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
 * paragraph wrapping is preserved.
 */
export function HyperText({ text, className = "", duration = 800 }: HyperTextProps) {
  const [display, setDisplay] = useState<string[]>(() => text.split(""));
  const [trigger, setTrigger] = useState(false);
  const iterations = useRef(0);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  }, []);

  useEffect(() => {
    if (!trigger || reduced.current) return;
    iterations.current = 0;
    if (typeof window !== "undefined") {
      const w = window as unknown as Record<string, unknown>;
      w.__hyperStarts = ((w.__hyperStarts as number) ?? 0) + 1;
      w.__hyperLen = text.length;
    }
    const interval = setInterval(() => {
      if (iterations.current < text.length) {
        setDisplay((t) =>
          t.map((l, i) =>
            l === " " ? l : i <= iterations.current ? text[i] ?? "" : alphabets[Math.floor(Math.random() * alphabets.length)]
          )
        );
        iterations.current += 0.1;
        if (typeof window !== "undefined") (window as unknown as Record<string, unknown>).__hyperIter = iterations.current;
      } else {
        setDisplay(text.split(""));
        setTrigger(false);
        clearInterval(interval);
      }
    }, duration / (text.length * 10));
    return () => clearInterval(interval);
  }, [text, duration, trigger]);

  let offset = 0;
  const words = text.split(" ").map((w) => {
    const start = offset;
    offset += w.length + 1;
    return { w, start };
  });

  return (
    <span
      className={`hyper-text inline ${className}`.trim()}
      onMouseEnter={() => {
        if (!reduced.current) setTrigger(true);
      }}
      aria-label={text}
    >
      {words.map(({ w, start }, wi) => (
        <span key={wi} className="inline-block whitespace-nowrap">
          {w.split("").map((_, ci) => (
            <span key={ci} className="inline-block min-w-[0.1em]">{display[start + ci]}</span>
          ))}
        </span>
      )).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " ", el] : [el]), [])}
    </span>
  );
}

export default HyperText;
