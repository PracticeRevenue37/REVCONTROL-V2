import { useEffect, useRef, type HTMLAttributes } from "react";
import "./reveal.css";

/** Keep SSR/initial-viewport content visible; animate only newly reached content. */
export function Reveal(props: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (
      !node ||
      node.getBoundingClientRect().top < window.innerHeight ||
      !window.IntersectionObserver
    )
      return;
    let visible = false;
    const pause = () => {
      node.style.animationPlayState = visible && !document.hidden ? "running" : "paused";
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      if (visible) node.classList.add("public-reveal-enter");
      pause();
    });
    const finish = () => {
      observer.disconnect();
      node.classList.remove("public-reveal-enter");
      node.style.removeProperty("animation-play-state");
      document.removeEventListener("visibilitychange", pause);
    };
    observer.observe(node);
    node.addEventListener("animationend", finish, { once: true });
    document.addEventListener("visibilitychange", pause);
    return () => {
      finish();
      node.removeEventListener("animationend", finish);
    };
  }, []);
  return <div {...props} ref={ref} />;
}
