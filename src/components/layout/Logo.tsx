import logo from "../../../public/brand/revcontrol-logo.png.asset.json";
import icon from "../../../public/brand/revcontrol-icon.png.asset.json";

export function Logo({ variant = "full", size = "lg", className = "", src, alt = "RevControl" }: {
  variant?: "full" | "icon";
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  src?: string;
  alt?: string;
}) {
  return <img src={src ?? (variant === "icon" ? icon.url : logo.url)} alt={alt}
    width={variant === "icon" ? 142 : 800} height={100}
    className={`revcontrol-logo revcontrol-logo-${size} ${className}`} decoding="async" />;
}