import type { ClientModule, ClientPointerEvent, RenderElement } from 'claude-code'

// Lengths are in rows, except x, which is in columns. `aspect` is how many
// columns are as long as one row, so that a ball comes out round.
type Ball = { id: number; x: number; y: number; r: number; on: number | null }
type Flake = { x: number; y: number; v: number; sway: number; size: number }
type World = {
  columns: number
  rows: number
  aspect: number
  snow: number[]
  balls: Ball[]
  flakes: Flake[]
  held: number | null
  nextId: number
  ticks: number
}
type Props = { aspect: number }

const PER_COLUMN = 2
const RESIDUE = 0.05
const DEEPEST = 0.75
const MOST_BALLS = 8
// The app refuses a drawing of more than 100,000 characters, and a Box is
// about 130 of them. These keep the fullest field well under that.
const MOST_SLOPES = 120
const MOST_SLICES = 150
const LIGHT = '#f6f9fd'
const SHADE = '#c9d6e6'

const round = (n: number) => Math.round(n * 100) / 100
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

const makeWorld = (columns: number, rows: number, aspect: number): World => ({
  columns,
  rows,
  aspect,
  snow: Array.from({ length: Math.ceil(columns * PER_COLUMN) }, (_, i) =>
    0.42 + 0.07 * Math.sin(i / 9) + 0.05 * Math.sin(i / 3.7 + 1),
  ),
  balls: [],
  flakes: Array.from({ length: clamp(Math.round(columns / 7), 6, 18) }, () => ({
    x: Math.random() * columns,
    y: Math.random() * rows,
    v: 0.05 + Math.random() * 0.06,
    sway: Math.random() * 6,
    size: 0.1 + Math.random() * 0.08,
  })),
  held: null,
  nextId: 1,
  ticks: 0,
})

const biggest = (w: World) => Math.min(1.05, (w.rows - 0.6) / 3.6)
const depthAt = (w: World, x: number) =>
  w.snow[clamp(Math.floor(x * PER_COLUMN), 0, w.snow.length - 1)] ?? 0
const riderOf = (w: World, id: number) => w.balls.find(b => b.on === id)
const groundFor = (w: World, b: Ball) => w.rows - depthAt(w, b.x) * 0.5 - b.r

const resize = (w: World, columns: number, rows: number) => {
  const old = w.snow
  const length = Math.ceil(columns * PER_COLUMN)
  w.snow = Array.from({ length }, (_, i) => old[Math.floor((i / length) * old.length)] ?? 0.3)
  for (const b of w.balls) {
    b.x *= columns / w.columns
    b.y += rows - w.rows
  }
  w.columns = columns
  w.rows = rows
}

const gather = (w: World, b: Ball) => {
  const reach = Math.max(0.6, b.r * w.aspect * 0.75)
  const from = Math.max(0, Math.floor((b.x - reach) * PER_COLUMN))
  const to = Math.min(w.snow.length - 1, Math.ceil((b.x + reach) * PER_COLUMN))
  const most = biggest(w)
  for (let i = from; i <= to && b.r < most; i += 1) {
    const taken = Math.max(0, (w.snow[i] ?? 0) - RESIDUE)
    if (taken === 0) continue
    w.snow[i] = RESIDUE
    const area = taken / PER_COLUMN / w.aspect
    b.r = Math.min(most, Math.sqrt(b.r * b.r + (area * 0.6) / Math.PI))
  }
}

const moveHeld = (w: World, x: number, y: number) => {
  const b = w.balls.find(one => one.id === w.held)
  if (!b) return
  const target = clamp(x, b.r * w.aspect, w.columns - b.r * w.aspect)
  // Roll in short steps, so that a fast drag leaves no snow behind.
  const steps = Math.min(200, Math.max(1, Math.ceil(Math.abs(target - b.x))))
  const start = b.x
  const isRolling = y > groundFor(w, b) - 0.45
  for (let i = 1; i <= steps; i += 1) {
    b.x = start + ((target - start) * i) / steps
    if (isRolling) gather(w, b)
  }
  const ground = groundFor(w, b)
  b.y = isRolling ? ground : clamp(y, b.r, ground)
}

const press = (w: World, x: number, y: number) => {
  const hit = [...w.balls].reverse().find(b => {
    const dx = (x - b.x) / w.aspect
    return Math.hypot(dx, y - b.y) <= b.r + 0.12
  })
  if (hit) {
    hit.on = null
    w.held = hit.id
    return
  }
  const isOnSnow = y >= w.rows - depthAt(w, x) - 0.5
  if (!isOnSnow || w.balls.length >= MOST_BALLS) return
  const b: Ball = { id: w.nextId, x, y: w.rows - 0.3, r: 0.16, on: null }
  w.nextId += 1
  w.balls.push(b)
  w.held = b.id
  moveHeld(w, x, y)
}

const release = (w: World) => {
  const b = w.balls.find(one => one.id === w.held)
  w.held = null
  if (!b) return
  if (b.r < 0.22 && !riderOf(w, b.id)) {
    w.balls = w.balls.filter(one => one !== b)
    return
  }
  const below = w.balls.find(
    s =>
      s !== b &&
      s.on !== b.id &&
      !riderOf(w, s.id) &&
      Math.abs(s.x - b.x) < (s.r + b.r * 0.4) * w.aspect &&
      b.y < s.y - s.r * 0.35 &&
      s.y - (s.r + b.r) * 0.86 - b.r > -0.25,
  )
  if (below) b.on = below.id
}

const step = (w: World, isStill: boolean) => {
  w.ticks += 1
  if (isStill) {
    if (w.ticks % 15 === 0) w.snow = w.snow.map(d => Math.min(DEEPEST, d + 0.004))
  } else {
    for (const f of w.flakes) {
      f.y += f.v
      f.x += Math.sin(w.ticks / 14 + f.sway) * 0.05
      if (f.y < w.rows - depthAt(w, f.x)) continue
      const at = Math.floor(f.x * PER_COLUMN)
      for (let k = -3; k <= 3; k += 1) {
        const d = w.snow[at + k]
        if (d !== undefined) w.snow[at + k] = Math.min(DEEPEST, d + 0.05 * (1 - Math.abs(k) / 4))
      }
      f.x = Math.random() * w.columns
      f.y = -0.2
    }
  }
  // Steep edges slump until they are gentle slopes.
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 1; i < w.snow.length; i += 1) {
      const a = w.snow[i - 1] ?? 0
      const b = w.snow[i] ?? 0
      const over = Math.abs(a - b) - 0.07
      if (over <= 0) continue
      const slip = (Math.sign(a - b) * over) / 3
      w.snow[i - 1] = a - slip
      w.snow[i] = b + slip
    }
  }
  let isMoving = false
  for (const b of w.balls) {
    if (b.id === w.held) continue
    const under = w.balls.find(s => s.id === b.on)
    const y = under ? under.y - (under.r + b.r) * 0.86 : groundFor(w, b)
    const x = under ? under.x : b.x
    if (Math.abs(y - b.y) + Math.abs(x - b.x) > 0.02) isMoving = true
    b.y += (y - b.y) * 0.45
    b.x += (x - b.x) * 0.55
  }
  return isMoving || !isStill || w.ticks % 15 === 0
}

const Snow: ClientModule<Props, { w: World }> = (props, surface) => {
  const { Box } = surface.elements
  const { columns, rows } = surface

  if (columns < 4 || rows < 2) return <Box width="100%" height="100%" />

  let state = surface.state
  if (!state) {
    const w = makeWorld(columns, rows, props.aspect)
    state = { w }
    surface.setState(state)
    const redraw = () => surface.setState({ w })
    surface.onPointer((e: ClientPointerEvent) => {
      const x = e.fine?.x ?? e.x + 0.5
      const y = e.fine?.y ?? e.y + 0.5
      if (e.type === 'down' && (e.button ?? 'left') === 'left') press(w, x, y)
      else if (e.type === 'move' && w.held !== null) moveHeld(w, x, y)
      else if (e.type === 'up') release(w)
      else return
      redraw()
    })
    surface.every(66, () => {
      if (!surface.isWindowFocused && w.held === null) return
      if (step(w, surface.isMotionReduced)) redraw()
    })
  }

  const { w } = state
  if (w.columns !== columns || w.rows !== rows) resize(w, columns, rows)
  w.aspect = props.aspect

  const bit = (x: number, y: number, width: number, height: number, color: string): RenderElement => (
    <Box position="absolute" left={round(x)} top={round(y)} width={round(width)} height={round(height)} backgroundColor={color} />
  )

  const finest = clamp(Math.floor(MOST_SLICES / Math.max(1, w.balls.length)), 12, 22)
  const disc = (x: number, y: number, r: number, color: string) => {
    const n = clamp(Math.ceil(r * 20), 4, finest)
    const tall = (2 * r) / n
    return Array.from({ length: n }, (_, i) => {
      const dy = -r + tall * (i + 0.5)
      const half = Math.sqrt(Math.max(0, r * r - dy * dy)) * w.aspect
      return bit(x - half, y - r + tall * i, half * 2, tall + 0.015, color)
    })
  }

  // At most MOST_SLOPES pieces however wide the window is, equal neighbors as one.
  const ground: RenderElement[] = []
  const each = Math.max(1, Math.ceil(w.snow.length / MOST_SLOPES))
  const depthOf = (i: number) => {
    const part = w.snow.slice(i, i + each)
    return Math.round((part.reduce((sum, d) => sum + d, 0) / part.length) * 25) / 25
  }
  for (let i = 0; i < w.snow.length; ) {
    const depth = depthOf(i)
    let end = i + each
    while (end < w.snow.length && depthOf(end) === depth) end += each
    const left = i / PER_COLUMN
    if (depth > 0) ground.push(bit(left, rows - depth, Math.min(columns, end / PER_COLUMN) - left, depth, LIGHT))
    i = end
  }
  ground.push(bit(0, rows - 0.07, columns, 0.07, SHADE))

  // The top ball of a stack is the head; the one it sits on has the arms.
  const dressed = w.balls.flatMap(b => {
    const isHead = b.on !== null && !riderOf(w, b.id)
    const rider = riderOf(w, b.id)
    const a = w.aspect
    const parts: RenderElement[] = []
    if (rider && !riderOf(w, rider.id)) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i += 1) {
          const out = b.r * 0.85 + i * 0.09
          parts.push(bit(b.x + side * out * a - 0.1, b.y - b.r * 0.15 - i * 0.075, 0.32, 0.12, '#8a5a3c'))
        }
        parts.push(bit(b.x + side * (b.r * 0.85 + 0.6) * a - 0.1, b.y - b.r * 0.15 - 0.72, 0.2, 0.24, '#8a5a3c'))
      }
    }
    parts.push(...disc(b.x, b.y, b.r, SHADE))
    parts.push(...disc(b.x - b.r * 0.07 * a, b.y - b.r * 0.08, b.r * 0.9, LIGHT))
    if (rider) {
      parts.push(...disc(b.x, b.y - b.r * 0.05, 0.075, '#2b2b30'))
      parts.push(...disc(b.x, b.y + b.r * 0.4, 0.075, '#2b2b30'))
    }
    if (isHead) {
      const eye = Math.max(0.06, b.r * 0.12)
      parts.push(...disc(b.x - b.r * 0.34 * a, b.y - b.r * 0.2, eye, '#2b2b30'))
      parts.push(...disc(b.x + b.r * 0.34 * a, b.y - b.r * 0.2, eye, '#2b2b30'))
      for (let i = 0; i < 6; i += 1) {
        const thick = b.r * 0.26 * (1 - i / 6.5)
        parts.push(bit(b.x + i * b.r * 0.11 * a, b.y + b.r * 0.1 - thick / 2, b.r * 0.12 * a, thick, '#ee7d3b'))
      }
    }
    return parts
  })

  return (
    <Box width="100%" height="100%" overflow="hidden">
      {surface.isMotionReduced
        ? []
        : w.flakes.map(f => bit(f.x, f.y, f.size * w.aspect, f.size, SHADE))}
      {ground}
      {dressed}
    </Box>
  )
}

export default Snow
