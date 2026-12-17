import { useState, type CSSProperties } from "react";

// One engraving split across all cards. The only inputs are public counts.
const lines = Array.from({ length: 49 }, (_, i) => {
  const t = i / 48;
  return (
    <path
      key={i}
      d={`M-20 ${30 + 125 * t} C65 ${-90 + 350 * t} 108 ${246 - 335 * t} 183 ${74 + 22 * t} S305 ${-60 + 350 * t} 395 ${128 - 110 * t}`}
    />
  );
});

export default function ShardPrint({ total, required }: { total: number; required: number }) {
  const [picked, setPicked] = useState(() => Array.from({ length: required }, (_, i) => i));
  const width = 360 / total;

  function choose(index: number) {
    // Replace the oldest example so every selection stays at the threshold.
    if (!picked.includes(index)) setPicked([...picked.slice(1), index]);
  }

  return (
    <div className="print" role="group" aria-label="Example recovery combination" data-compact={total > 5}>
      {Array.from({ length: total }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Shard ${i + 1}`}
          aria-pressed={picked.includes(i)}
          onClick={() => choose(i)}
          disabled={total === required}
          style={
            {
              "--angle": `${((i - (total - 1) / 2) * 12) / total}deg`,
              "--rise": `${(Math.abs(i - (total - 1) / 2) * 34) / total}px`,
            } as CSSProperties
          }
        >
          <span>{String(i + 1).padStart(2, "0")}</span>
          <svg
            aria-hidden="true"
            viewBox={`${width * i} -20 ${width} 220`}
            preserveAspectRatio="none"
            fill="none"
            stroke="currentColor"
            strokeWidth=".72"
          >
            {lines}
          </svg>
          <i aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
