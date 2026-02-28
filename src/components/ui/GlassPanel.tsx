import type { ReactNode } from "react";
import { cn } from "../../utils/cn";

interface GlassPanelProps {
  children: ReactNode;
  className?: string;
  title?: string;
  titleColor?: string;
  compact?: boolean;
}

export function GlassPanel({
  children,
  className,
  title,
  titleColor = "text-gray-400",
  compact = false,
}: GlassPanelProps) {
  return (
    <div
      className={cn(
        "glass-panel rounded-xl",
        compact ? "p-2" : "p-3",
        className
      )}
    >
      {title && (
        <h3
          className={cn(
            "text-[10px] font-semibold uppercase tracking-widest mb-2",
            titleColor
          )}
        >
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}
