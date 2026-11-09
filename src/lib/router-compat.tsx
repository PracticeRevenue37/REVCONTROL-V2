/**
 * Small adapter that gives the app's pages the same navigation API they were
 * written against (Link, NavLink, Navigate, useNavigate, useParams,
 * useLocation, useSearchParams, Outlet) on top of TanStack Router.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  Outlet,
  useNavigate as useTsNavigate,
  useParams as useTsParams,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";

export { Outlet };

type NavOpts = { replace?: boolean; state?: unknown };

// Return values are memoized so pages that list them as effect dependencies
// (as react-router-dom allowed) don't re-run those effects on every render.
export function useNavigate() {
  const nav = useTsNavigate();
  const router = useRouter();
  return useCallback(
    (to: string | number, opts?: NavOpts) => {
      if (typeof to === "number") return router.history.go(to);
      void nav({ href: to, replace: opts?.replace });
    },
    [nav, router],
  );
}

export function useLocation() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const searchStr = useRouterState({ select: (s) => s.location.searchStr });
  const hashRaw = useRouterState({ select: (s) => s.location.hash });
  const href = useRouterState({ select: (s) => s.location.href });
  const search = searchStr ?? "";
  return useMemo(
    () => ({
      pathname,
      search,
      hash: hashRaw ? `#${hashRaw}` : "",
      state: null as unknown,
      key: href,
    }),
    [pathname, search, hashRaw, href],
  );
}

export function useParams<
  T extends Record<string, string | undefined> = Record<string, string | undefined>,
>(): Readonly<Partial<T>> {
  return useTsParams({ strict: false } as never) as Partial<T>;
}

type SearchInit = URLSearchParams | string | Record<string, string>;
export function useSearchParams(): [
  URLSearchParams,
  (next: SearchInit | ((prev: URLSearchParams) => SearchInit), opts?: NavOpts) => void,
] {
  const { pathname, search } = useLocation();
  const nav = useNavigate();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const set = useCallback(
    (next: SearchInit | ((prev: URLSearchParams) => SearchInit), opts?: NavOpts) => {
      const v = typeof next === "function" ? next(new URLSearchParams(search)) : next;
      const qs = new URLSearchParams(v as never).toString();
      nav(pathname + (qs ? `?${qs}` : ""), opts);
    },
    [search, pathname, nav],
  );
  return [params, set];
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  replace?: boolean;
  state?: unknown;
};

export function Link({ to, replace, state: _state, onClick, target, ...rest }: LinkProps) {
  const nav = useNavigate();
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      (target && target !== "_self")
    )
      return;
    e.preventDefault();
    nav(to, { replace });
  };
  return <a href={to} target={target} onClick={handle} {...rest} />;
}

type Active = { isActive: boolean; isPending: boolean };
type NavLinkProps = Omit<LinkProps, "className" | "children" | "style"> & {
  end?: boolean;
  className?: string | ((a: Active) => string | undefined);
  style?: React.CSSProperties | ((a: Active) => React.CSSProperties | undefined);
  children?: ReactNode | ((a: Active) => ReactNode);
};

export function NavLink({ to, end, className, style, children, ...rest }: NavLinkProps) {
  const { pathname } = useLocation();
  const path = to.split("?")[0].replace(/\/$/, "") || "/";
  const cur = pathname.replace(/\/$/, "") || "/";
  const isActive = end
    ? cur === path
    : cur === path || cur.startsWith(path === "/" ? "/" : path + "/");
  const a = { isActive, isPending: false };
  return (
    <Link
      to={to}
      aria-current={isActive ? "page" : undefined}
      className={
        typeof className === "function"
          ? className(a)
          : [className, isActive ? "active" : ""].filter(Boolean).join(" ")
      }
      style={typeof style === "function" ? style(a) : style}
      {...rest}
    >
      {typeof children === "function" ? children(a) : children}
    </Link>
  );
}

export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const nav = useNavigate();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    nav(to, { replace });
  }, [to]);
  return null;
}
