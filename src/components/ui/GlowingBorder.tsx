import type { ReactNode } from "react";
import { cn } from "../../utils/cn";

interface GlowingBorderProps {
  children: ReactNode;
  className?: string;
  color?: string;
  active?: boolean;
}

export function GlowingBorder({
  children,
  className,
  color = "blue",
  active = false,
}: GlowingBorderProps) {
  const colorMap: Record<string, string> = {
    blue: "shadow-accent/30 border-accent/40",
    green: "shadow-green/30 border-green/40",
    purple: "shadow-purple/30 border-purple/40",
    amber: "shadow-amber/30 border-amber/40",
    red: "shadow-red/30 border-red/40",
    cyan: "shadow-cyan/30 border-cyan/40",
  };

  return (
    <div
      className={cn(
        "rounded-lg border transition-all duration-300",
        active
          ? cn("shadow-lg", colorMap[color] || colorMap.blue)
          : "border-white/5 shadow-none",
        className
      )}
    >
      {children}
    </div>
  );
}
