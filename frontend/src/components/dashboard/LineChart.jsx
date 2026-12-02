import { useState } from 'react'

// Multi-series line chart in plain SVG. Lines are 2px with round joins, one dot per point,
// recessive gridlines, a legend above, and a hover read-out of every series at the nearest month.
// `labels` = ['Jan 26', ...]; `series` = [{ name, color, values: [n, ...] }]. Same length as labels.
const W = 640
const H = 220
const PAD = { top: 12, right: 16, bottom: 28, left: 52 }

export default function LineChart({ labels, series, format = (v) => v, ariaLabel }) {
  const [hover, setHover] = useState(null)
  const all = series.flatMap((s) => s.values)
  const max = Math.max(...all, 1)
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const x = (i) => PAD.left + (labels.length === 1 ? innerW / 2 : (i / (labels.length - 1)) * innerW)
  const y = (v) => PAD.top + innerH - (v / max) * innerH
  const ticks = [0, 0.5, 1].map((t) => t * max)
  const step = Math.ceil(labels.length / 8) // keep month labels from colliding

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    const i = Math.round(((px - PAD.left) / innerW) * (labels.length - 1))
    setHover(Math.min(Math.max(i, 0), labels.length - 1))
  }

  return (
    <figure aria-label={ariaLabel} className="relative">
      <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-soft">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-2">
            <span className="h-[3px] w-4 rounded-full" style={{ background: s.color }} /> {s.name}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="w-full" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#e4e8f0" strokeWidth="1" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#3d4555">{format(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % step === 0 || i === labels.length - 1) && (
          <text key={l + i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#3d4555">{l}</text>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="#c4cbd8" strokeWidth="1" />}
        {series.map((s) => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            {s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 4.5 : 3} fill="#fff" stroke={s.color} strokeWidth="2" />)}
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-8 right-2 rounded-lg bg-ink px-3 py-2 text-xs text-white shadow-lg">
          <p className="mb-1 font-semibold">{labels[hover]}</p>
          {series.map((s) => (
            <p key={s.name} className="flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              <span className="text-white/70">{s.name}</span> <span className="font-semibold">{format(series.find((q) => q.name === s.name).values[hover])}</span>
            </p>
          ))}
        </div>
      )}
    </figure>
  )
}
