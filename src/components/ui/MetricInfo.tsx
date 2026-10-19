import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

export function MetricInfo({ text }: { text: string }) {
  return <TooltipProvider delayDuration={150}><Tooltip><TooltipTrigger asChild><span tabIndex={0} role="img" aria-label={text} className="metric-info"><Info size={14} aria-hidden /></span></TooltipTrigger><TooltipContent className="max-w-64">{text}</TooltipContent></Tooltip></TooltipProvider>;
}