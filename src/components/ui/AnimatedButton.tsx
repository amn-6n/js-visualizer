import type { ReactNode, ButtonHTMLAttributes } from "react";
import { cn } from "../../utils/cn";

interface AnimatedButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
}

export function AnimatedButton({
  children,
  variant = "primary",
  size = "md",
  className,
  ...props
}: AnimatedButtonProps) {
  const variants = {
    primary:
      "bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 hover:scale-[1.02] active:scale-[0.98]",
    secondary:
      "bg-surface-light text-gray-300 border border-white/10 hover:bg-surface-lighter hover:border-white/20 active:scale-[0.98]",
    ghost:
      "text-gray-400 hover:text-gray-200 hover:bg-white/5 active:scale-[0.98]",
  };

  const sizes = {
    sm: "px-2.5 py-1 text-xs rounded-md gap-1",
    md: "px-4 py-2 text-sm rounded-lg gap-1.5",
    lg: "px-6 py-2.5 text-base rounded-lg gap-2",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
