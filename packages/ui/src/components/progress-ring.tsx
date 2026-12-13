import type { ReactNode } from "react";
import { cn } from "../cn";

export interface ProgressRingProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  label: string;
  tone?: "action" | "accent";
  className?: string;
  children?: ReactNode;
}

export function ProgressRing({
  value,
  size = 96,
  strokeWidth = 10,
  label,
  tone = "action",
  className,
  children,
}: ProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn("relative inline-grid place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={strokeWidth} className="stroke-line" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn("transition-[stroke-dashoffset] duration-500", tone === "action" ? "stroke-action" : "stroke-accent")}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-fg">{children}</div>
    </div>
  );
}
