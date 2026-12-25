// Indices run left to right, from Blue's back row (0..4) to Red's (55..59).
export type Side = 0 | 1
export type Mode = 'flip' | 'open' | 'hidden'
export type Piece = {
  side: Side
  rank: number
  down: boolean
  moved?: boolean
  id?: number
  revealed?: boolean
}
export type Move = { from: number; to: number } // from === to turns over a tile
export type Game = {
  mode: Mode
  turn: Side
  board: (Piece | null)[]
  result: Side | 'draw' | null
  reason?: string
  ply: number
  quiet: number
  history: string[]
  captured: number[][]
}
export const names = [
  '军旗',
  '工兵',
  '排长',
  '连长',
  '营长',
  '团长',
  '旅长',
  '师长',
  '军长',
  '司令',
  '炸弹',
  '地雷',
]
export const counts = [1, 3, 3, 3, 2, 2, 2, 2, 1, 1, 2, 3]
export const camps = [11, 13, 17, 21, 23, 36, 38, 42, 46, 48]
export const bases = [1, 3, 56, 58]
export const roads: [number, number][] = []
export const rails: [number, number][] = []
const nodes = Array.from({ length: 60 }, (_, i) => i)
const stations = nodes.filter((i) => !camps.includes(i))
const links = nodes.map((): number[] => [])
const tracks = nodes.map((): number[] => [])

function connect(a: number, b: number, rail: boolean) {
  const graph = rail ? tracks : links
  graph[a].push(b)
  graph[b].push(a)
  const lines = rail ? rails : roads
  lines.push([a, b])
}
for (const i of nodes) {
  const row = Math.floor(i / 5),
    col = i % 5
  if (col < 4) connect(i, i + 1, [1, 5, 6, 10].includes(row))
  if (row === 5) {
    if (col % 2 === 0) connect(i, i + 5, true)
  } else if (row < 11) {
    connect(i, i + 5, row > 0 && row < 10 && (col === 0 || col === 4))
  }
  if (camps.includes(i))
    for (const d of [-6, -4, 4, 6]) {
      if (d > 0 || !camps.includes(i + d)) connect(i, i + d, false)
    }
}

// A non-engineer may follow a straight track only. Precompute rays up to switches.
const rays = tracks.map((neighbors, start) =>
  neighbors.map((first) => {
    const ray = [first],
      delta = first - start
    for (let k = first; tracks[k].includes(k + delta); k += delta) ray.push(k + delta)
    return ray
  }),
)

export function canPlace(rank: number, i: number, side: Side): boolean {
  const local = side === 1 ? i : 59 - i
  if (local < 0 || local >= 30 || camps.includes(i)) return false
  if (rank === 0) return bases.includes(i)
  if (rank === 11) return local < 10
  return rank !== 10 || local < 25
}
export function canSwap(g: Game, a: number, b: number): boolean {
  const x = g.board[a],
    y = g.board[b]
  return !!(
    g.mode !== 'flip' &&
    g.ply === 0 &&
    x &&
    y &&
    x.side === y.side &&
    a !== b &&
    canPlace(x.rank, b, x.side) &&
    canPlace(y.rank, a, y.side)
  )
}

const ranks = [0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].flatMap((rank) =>
  Array<number>(counts[rank]).fill(rank),
)
export function create(mode: Mode, random = Math.random): Game {
  const board: Game['board'] = Array(60).fill(null)
  const down = mode === 'flip'
  for (const side of [0, 1] as const) {
    // Place the constrained ranks first. In flip mode every empty station is eligible.
    for (const rank of ranks) {
      const slots = stations.filter((i) => !board[i] && (down || canPlace(rank, i, side)))
      const id = slots[Math.floor(random() * slots.length)]
      board[id] = { side, rank, down, id }
    }
  }
  return {
    board,
    mode,
    turn: 0,
    ply: 0,
    quiet: 0,
    result: null,
    history: [],
    captured: [counts.map(() => 0), counts.map(() => 0)],
  }
}

// The referee sees the board. A masked board has no hidden mine locations,
// but a side's total number of cleared mines is always public in flip mode.
export function minesLeft(g: Game, side: Side) {
  return counts[11] - g.captured[side][11]
}
export function outmatched(a: Piece, b: Piece) {
  return a.rank >= 1 && a.rank < b.rank && b.rank <= 9
}
function reachable(g: Game, attacker: Piece, to: number) {
  const target = g.board[to]
  if (!target) return true
  if (target.down || target.side === attacker.side || camps.includes(to)) return false
  // Never expose the identity of opposing deployed pieces through highlighted moves.
  if (g.mode !== 'flip') return true
  if (target.rank === 11) return attacker.rank === 1 || attacker.rank === 10
  if (target.rank === 0)
    return (
      attacker.rank !== 10 &&
      !g.board.some(
        (p) =>
          p &&
          ((p.side === target.side && p.rank === 11) ||
            (p.down && p.rank < 0 && minesLeft(g, target.side) > 0)),
      )
    )
  return !outmatched(attacker, target)
}

// Passing a sink allows a fast early exit for terminal-position checks.
function visit(g: Game, accept: (a: number, b: number) => boolean) {
  for (const from of nodes) {
    const p = g.board[from]
    if (!p) continue
    if (p.down) {
      if (accept(from, from)) return true
      continue
    }
    if (
      p.side !== g.turn ||
      p.rank === 0 ||
      p.rank === 11 ||
      (g.mode !== 'flip' && bases.includes(from))
    )
      continue
    for (const to of links[from]) {
      if (reachable(g, p, to) && accept(from, to)) return true
    }
    if (!tracks[from].length) continue
    if (p.rank === 1) {
      const queue = [from],
        seen = new Uint8Array(60)
      seen[from] = 1
      for (let i = 0; i < queue.length; i++) {
        for (const to of tracks[queue[i]]) {
          if (seen[to]) continue
          seen[to] = 1
          if (reachable(g, p, to) && accept(from, to)) return true
          if (!g.board[to]) queue.push(to)
        }
      }
    } else {
      for (const ray of rays[from])
        for (const to of ray) {
          if (reachable(g, p, to) && accept(from, to)) return true
          if (g.board[to]) break
        }
    }
  }
  return false
}

export function legal(g: Game, includeFlips = true): Move[] {
  const moves: Move[] = []
  if (g.result === null)
    visit(g, (from, to) => {
      if (from !== to || includeFlips) moves.push({ from, to })
      return false
    })
  return moves
}

// 1 attacker survives, -1 defender survives, 0 both removed.
function fight(a: number, b: number) {
  if (a === 10 || b === 10 || a === b) return 0
  if (b === 11) return a === 1 ? 1 : -1
  return a > b ? 1 : -1
}
export function position(g: Game) {
  let key = String(g.turn)
  for (const p of g.board)
    key += p ? (p.down ? '?' : String.fromCharCode(65 + p.side * 12 + p.rank)) : '.'
  return key
}

export function play(g: Game, { from, to }: Move, unchecked = false): Game {
  if (g.result !== null || (!unchecked && !visit(g, (a, b) => a === from && b === to)))
    throw new Error('不合法的走法')
  return resolve(g, { from, to })
}

// Reproduce a pre-1.1 move from the saved log only. Old games could include
// deliberate losing attacks even when they were the only move available.
export function replayOldFlip(g: Game, move: Move, hasNext: boolean) {
  const next = resolve(g, move)
  if (hasNext && next.reason === '对方无棋可走') {
    next.result = null
    delete next.reason
  }
  return next
}
function resolve(g: Game, { from, to }: Move): Game {
  const board = g.board.slice()
  const next: Game = { ...g, board, turn: g.turn === 0 ? 1 : 0, ply: g.ply + 1, quiet: 0, history: [] }
  const a = board[from]!,
    b = board[to]
  if (from === to) {
    // Side labels are interchangeable before the first reveal. Seat 0 is always Red.
    if (g.ply === 0 && a.side === 1) {
      for (const i of nodes) {
        const p = board[i]
        if (p) board[i] = { ...p, side: p.side === 1 ? 0 : 1 }
      }
    }
    board[to] = { ...board[to]!, down: false }
  } else {
    board[from] = null
    if (!b) {
      board[to] = { ...a, moved: true }
      next.quiet = g.quiet + 1
      next.history = [...g.history, position(g)]
    } else {
      const outcome = fight(a.rank, b.rank)
      board[to] = outcome > 0 ? { ...a, moved: true } : outcome < 0 ? b : null
      next.captured = g.captured.map((side) => side.slice())
      function lose(p: Piece) {
        next.captured[p.side][p.rank]++
        if (p.rank === 9 && g.mode === 'hidden') {
          const flag = board.findIndex((x) => x?.rank === 0 && x.side === p.side)
          if (flag !== -1) board[flag] = { ...board[flag]!, revealed: true }
        }
        if (p.rank === 0) {
          next.result = g.turn
          next.reason = '夺取军旗'
        }
      }
      if (outcome <= 0) lose(a)
      if (outcome >= 0) lose(b)
    }
  }
  if (next.result === null && !visit(next, () => true)) {
    next.result = g.turn
    next.reason = '对方无棋可走'
  }
  if (next.result === null && next.quiet >= 8) {
    const key = position(next)
    if (next.history.indexOf(key) !== next.history.lastIndexOf(key)) {
      next.result = 'draw'
      next.reason = '三次重复局面'
    } else if (next.quiet >= 100) {
      next.result = 'draw'
      next.reason = '连续 100 手无翻棋或交战'
    }
  }
  return next
}
