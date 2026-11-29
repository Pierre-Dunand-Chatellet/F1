import { motion } from 'framer-motion'
import { CIRCUIT_TRACES } from '../data/circuits.generated.ts'

export function TrackMap({
  circuitId,
  colour = 'var(--color-accent)',
  showCorners = false,
  className,
}: {
  circuitId: string
  colour?: string
  showCorners?: boolean
  className?: string
}) {
  const trace = CIRCUIT_TRACES[circuitId]

  if (!trace) {
    return (
      <div
        className={`grid place-items-center border border-dashed border-carbon-700 ${className ?? ''}`}
      >
        <p className="tech max-w-[18ch] text-center text-carbon-500">
          Tracé vectoriel non publié pour ce circuit
        </p>
      </div>
    )
  }

  return (
    <svg viewBox="0 0 1000 1000" className={className} role="img" aria-label={`Tracé, ${trace.name}`}>
      <path d={trace.path} fill="none" stroke="var(--grid-line)" strokeWidth={14} strokeLinejoin="round" />

      <motion.path
        d={trace.path}
        fill="none"
        stroke={colour}
        strokeWidth={14}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 1.4, ease: [0.77, 0, 0.175, 1] }}
      />

      {showCorners &&
        trace.corners.map((c) => (
          <g key={c.n}>
            <circle cx={c.x} cy={c.y} r={8} fill="var(--color-void)" stroke={colour} strokeWidth={4} />
            <text
              x={c.x}
              y={c.y - 26}
              textAnchor="middle"
              className="tabular"
              fill="var(--color-ink)"
              stroke="var(--color-void)"
              strokeWidth={8}
              paintOrder="stroke"
              fontSize={42}
              fontWeight={500}
              fontFamily="var(--font-tech)"
            >
              {c.n}
            </text>
          </g>
        ))}
    </svg>
  )
}
