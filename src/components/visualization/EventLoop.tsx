import { useMemo } from "react";
import { motion } from "framer-motion";
import { useVisualizationStore } from "../../store/useVisualizationStore";
import type { EventLoopPhase } from "../../engine/types";

const PHASES: { key: EventLoopPhase; label: string; color: string; angle: number }[] = [
  { key: "executing_sync", label: "Sync", color: "#3b82f6", angle: 0 },
  { key: "checking_microtasks", label: "Micro", color: "#a855f7", angle: 72 },
  { key: "executing_microtask", label: "Run Micro", color: "#c084fc", angle: 144 },
  { key: "checking_tasks", label: "Tasks", color: "#22c55e", angle: 216 },
  { key: "executing_task", label: "Run Task", color: "#4ade80", angle: 288 },
];

export function EventLoop() {
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const step = executionSteps[currentStepIndex];
  const phase = step?.eventLoopPhase ?? "idle";

  const activeIdx = PHASES.findIndex((p) => p.key === phase);

  const indicatorAngle = useMemo(() => {
    if (activeIdx < 0) return 0;
    return PHASES[activeIdx].angle;
  }, [activeIdx]);

  const size = 130;
  const cx = size / 2;
  const cy = size / 2;
  const r = 48;

  return (
    <div className="glass-panel rounded-xl p-3">
      <h3 className="text-[10px] font-semibold uppercase tracking-widest text-cyan-glow mb-1">
        Event Loop
      </h3>
      <div className="flex items-center justify-center">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Background circle */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="16"
          />

          {/* Phase arcs */}
          {PHASES.map((p, i) => {
            const isActive = phase === p.key;
            const startAngle = ((p.angle - 36) * Math.PI) / 180;
            const endAngle = ((p.angle + 36) * Math.PI) / 180;
            const x1 = cx + r * Math.cos(startAngle);
            const y1 = cy + r * Math.sin(startAngle);
            const x2 = cx + r * Math.cos(endAngle);
            const y2 = cy + r * Math.sin(endAngle);

            return (
              <g key={i}>
                <path
                  d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`}
                  fill="none"
                  stroke={isActive ? p.color : "rgba(255,255,255,0.08)"}
                  strokeWidth={isActive ? "16" : "14"}
                  strokeLinecap="round"
                  opacity={isActive ? 1 : 0.4}
                  style={{
                    transition: "all 0.4s ease",
                    filter: isActive
                      ? `drop-shadow(0 0 6px ${p.color}80)`
                      : "none",
                  }}
                />
                {/* Label */}
                {(() => {
                  const labelR = r + 20;
                  const midAngle = (p.angle * Math.PI) / 180;
                  const lx = cx + labelR * Math.cos(midAngle);
                  const ly = cy + labelR * Math.sin(midAngle);
                  return (
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={isActive ? p.color : "#666"}
                      fontSize="7"
                      fontWeight={isActive ? "600" : "400"}
                      style={{ transition: "all 0.3s" }}
                    >
                      {p.label}
                    </text>
                  );
                })()}
              </g>
            );
          })}

          {/* Center dot */}
          <circle cx={cx} cy={cy} r="4" fill="#1e293b" stroke="#334155" strokeWidth="1" />

          {/* Rotating indicator */}
          <motion.g
            animate={{ rotate: indicatorAngle }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
            style={{ transformOrigin: `${cx}px ${cy}px` }}
          >
            <circle
              cx={cx + r}
              cy={cy}
              r="5"
              fill={phase === "idle" ? "#334155" : PHASES[Math.max(0, activeIdx)]?.color || "#3b82f6"}
              style={{
                filter:
                  phase !== "idle"
                    ? `drop-shadow(0 0 4px ${PHASES[Math.max(0, activeIdx)]?.color || "#3b82f6"})`
                    : "none",
                transition: "fill 0.3s, filter 0.3s",
              }}
            />
          </motion.g>

          {/* Center text */}
          <text
            x={cx}
            y={cy}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={phase === "idle" ? "#555" : "#e5e7eb"}
            fontSize="7"
            fontWeight="600"
          >
            {phase === "idle"
              ? "IDLE"
              : phase
                  .replace(/_/g, " ")
                  .replace(/\b\w/g, (c) => c.toUpperCase())
                  .replace("Executing", "Exec")}
          </text>
        </svg>
      </div>
    </div>
  );
}
