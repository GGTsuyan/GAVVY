// Cybersigil ornaments: sharp, thorny, mirrored linework.
// Every piece draws its left half once and mirrors it, so it stays symmetric.
import { useId } from 'react'

const mirror = (w) => `matrix(-1 0 0 1 ${w} 0)`

function Chrome({ id }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset=".45" stopColor="#A8A19E" />
        <stop offset=".55" stopColor="#EFEBEA" />
        <stop offset="1" stopColor="#645C5A" />
      </linearGradient>
    </defs>
  )
}

// Horizontal thorn line with a four-point star in the middle
const DIVIDER_HALF = [
  'M146 24C124 21 80 22.6 4 24C80 25.4 124 27 146 24Z',
  'M124 22.6C118 16 110 11 98 8C106 13 112 18 117 23.2Z',
  'M92 25.3C86 30.5 79 34.5 68 37C76 32.5 81 28.5 85 25Z',
  'M58 23.5C54 20 49 17.5 41 16.5C46 18.5 49 21 51 23.8Z',
  'M151 20C147 13 146 8 148 2C150.5 9 153 14 156 18.5Z',
  'M151 28C147 35 146 40 148 46C150.5 39 153 34 156 29.5Z',
]
export function SigilDivider({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <div className={`sigil-divider ${className}`} aria-hidden="true">
      <svg viewBox="0 0 320 48" preserveAspectRatio="xMidYMid meet">
        <Chrome id={id} />
        <g fill={`url(#${id})`}>
          {DIVIDER_HALF.map((d) => <path key={d} d={d} />)}
          <g transform={mirror(320)}>{DIVIDER_HALF.map((d) => <path key={d} d={d} />)}</g>
          <path d="M160 0C161.6 15 163.5 20 176 24C163.5 28 161.6 33 160 48C158.4 33 156.5 28 144 24C156.5 20 158.4 15 160 0Z" />
        </g>
        <circle cx="160" cy="24" r="2.4" fill="var(--accent-hi)" />
      </svg>
    </div>
  )
}

// Thorn crown that frames the day counter on Home
const CROWN_HALF = [
  // main sweeping blade
  'M180 294C138 270 80 238 66 176C54 122 76 78 114 36C86 82 70 124 78 172C90 230 146 262 180 284Z',
  // long outward thorns
  'M70 134C50 126 32 106 16 74C36 98 54 112 74 122Z',
  'M88 222C62 224 36 240 10 270C38 248 64 238 96 234Z',
  'M66 96C54 82 48 64 48 40C54 62 62 76 72 88Z',
  // curl at the tip
  'M114 36C122 22 138 10 160 4C142 16 128 28 118 46Z',
  // small spires either side of the top
  'M152 34C148 24 148 14 152 4C154 14 156 24 158 34Z',
  // barbs along the blade
  'M62 160L44 162L64 152Z',
  'M100 248L86 266L106 252Z',
  'M76 202L58 212L80 196Z',
]
export function SigilCrown({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={`sigil-crown ${className}`} viewBox="0 0 360 300" aria-hidden="true">
      <Chrome id={id} />
      <g fill={`url(#${id})`}>
        {CROWN_HALF.map((d) => <path key={d} d={d} />)}
        <g transform={mirror(360)}>{CROWN_HALF.map((d) => <path key={d} d={d} />)}</g>
        <path d="M180 0C182 18 184 28 194 36C184 39 182 44 180 64C178 44 176 39 166 36C176 28 178 18 180 0Z" />
      </g>
      <circle cx="180" cy="36" r="2.6" fill="var(--accent-hi)" />
    </svg>
  )
}

// Moth with a crescent moon, drawn in chrome
const MOTH_HALF = [
  'M31 23C24 11 12 6 4 10C1 20 10 30 30 33Z',
  'M30.5 35C20 36 11 43 12 55C19 58 27 49 31.5 39Z',
  'M30.5 17C28 10 24 7 19 6.5C23 8.5 26.5 11.5 29.5 18Z',
]
export function Moth({ size = 64, className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={`moth ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <Chrome id={id} />
      <g fill={`url(#${id})`}>
        {MOTH_HALF.map((d) => <path key={d} d={d} />)}
        <g transform={mirror(64)}>{MOTH_HALF.map((d) => <path key={d} d={d} />)}</g>
        <path d="M32 15C34.5 22 34.5 42 32 54C29.5 42 29.5 22 32 15Z" />
      </g>
      <g fill="#0A0808">
        <circle cx="18" cy="21" r="3" />
        <circle cx="46" cy="21" r="3" />
      </g>
    </svg>
  )
}

// Small four-point star used as a bullet / marker
export function Spark({ size = 12, className = '' }) {
  return (
    <svg className={`spark ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 0C12.8 7 14 10.5 24 12C14 13.5 12.8 17 12 24C11.2 17 10 13.5 0 12C10 10.5 11.2 7 12 0Z" />
    </svg>
  )
}
