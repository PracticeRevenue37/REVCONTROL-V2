import React, { useMemo, useState } from "react";

/**
 * Hover text-roll effect: each letter slides up with a stagger,
 * revealing a duplicate below (text-shadow trick). Self-contained,
 * no Tailwind dependency; styling lives in .cascade-text CSS.
 */
export function CascadeText({
  text,
  className = "",
  hoverColor,
  staggerDelay = 22,
  duration = 260,
}: {
  text: string;
  className?: string;
  hoverColor?: string;
  staggerDelay?: number;
  duration?: number;
}) {
  const [hovered, setHovered] = useState(false);

  const chars = useMemo(() => {
    if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
      const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
      return Array.from(segmenter.segment(text), (s) => s.segment);
    }
    return [...text];
  }, [text]);

  return (
    <span
      className={`cascade-text ${hovered ? "is-hover" : ""} ${className}`.trim()}
      style={hoverColor ? ({ ["--cascade-hover" as string]: hoverColor } as React.CSSProperties) : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label={text}
    >
      <span className="cascade-row" aria-hidden="true">
        {chars.map((char, i) => (
          <span
            key={i}
            className="cascade-char"
            style={{
              transitionDuration: `${duration}ms`,
              transitionDelay: `${i * staggerDelay}ms`,
            }}
          >
            {char === " " ? " " : char}
          </span>
        ))}
      </span>
    </span>
  );
}
