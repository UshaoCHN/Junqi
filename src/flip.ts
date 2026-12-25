// Public-information search. Down tiles block lines; their identities enter only
// through the remaining multiset. No probability is inferred from the deal order.
import {
  camps,
  counts,
  legal,
  play,
  rails,
  roads,
  position,
  minesLeft,
  names,
  type Game,
  type Move,
  type Piece,
  type Side,
} from './game.ts'

const win = 100000
const values = [0, 65, 34, 42, 52, 68, 90, 125, 179, 245, 151, 60]
const sides = [0, 1] as const
const other = (s: Side): Side => (s === 0 ? 1 : 0)
const camp = new Set(camps),
  rail = new Set(rails.flat())
const near = Array.from({ length: 60 }, (): number[] => [])
for (const [a, b] of [...roads, ...rails]) {
  near[a].push(b)
  near[b].push(a)
}

// Lower bound in moves, including rail runs and diagonals through camps.
// Blockers and turns are checked by the referee during search.
function distances(engineer: boolean) {
  const d: number[][] = near.map((adj, i) =>
    near.map((_, j) => (i === j ? 0 : adj.includes(j) ? 1 : 99)),
  )
  for (const i of rail)
    for (const j of rail) {
      const sameTrack = i % 5 === j % 5 || Math.floor(i / 5) === Math.floor(j / 5)
      if (
        i !== j &&
        (engineer ||
          (sameTrack &&
            (i % 5 === j % 5 ? [0, 4].includes(i % 5) : [1, 5, 6, 10].includes(Math.floor(i / 5)))))
      )
        d[i][j] = 1
    }
  for (let k = 0; k < 60; k++)
    for (let i = 0; i < 60; i++)
      for (let j = 0; j < 60; j++) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j])
  return d
}
const paths = distances(false),
  engineerPaths = distances(true)
const left = (g: Game, s: Side, r: number) => counts[r] - g.captured[s][r]
const flagReady = (g: Game, s: Side) => minesLeft(g, other(s)) === 0

// Value a capture at the point of exchange. An expendable platoon and a
// last engineer are not equivalent even though the platoon outranks it.
function unit(g: Game, p: Piece) {
  const r = p.rank,
    s = p.side
  if (r === 1) return flagReady(g, s) ? 48 : left(g, s, 1) === 1 ? 165 : 86
  if (r === 11) return minesLeft(g, s) === 1 ? 168 : 73
  if (r === 10 && left(g, s, 1) === 0 && left(g, s, 10) === minesLeft(g, other(s))) return 218
  return values[r]
}
function gain(g: Game, m: Move) {
  const b = g.board[m.to]!
  if (b.rank === 0) return win
  const a = g.board[m.from]!
  return unit(g, b) - (a.rank === b.rank || a.rank === 10 || b.rank === 10 ? unit(g, a) : 0)
}

function force(g: Game, s: Side) {
  const enemy = other(s),
    mines = minesLeft(g, enemy),
    engineers = left(g, s, 1),
    bombs = left(g, s, 10)
  let v = 0
  for (let r = 1; r <= 10; r++) v += left(g, s, r) * values[r]
  // The last mine is a lock on the flag, and an engineer can clear several.
  v -= mines * 72
  if (!mines) v += 125
  else if (engineers) v += 85
  else if (bombs < mines) v -= 190
  return v
}

function evaluate(g: Game, ours: Move[]) {
  const us = g.turn,
    them = other(us),
    board = g.board
  const enemyMoves = legal({ ...g, turn: them }, false)
  const flags = [-1, -1],
    mines: number[][] = [[], []]
  for (let i = 0; i < 60; i++) {
    const p = board[i]
    if (!p || p.down) continue
    if (p.rank === 0) flags[p.side] = i
    if (p.rank === 11) mines[p.side].push(i)
  }
  let score = force(g, us) - force(g, them)
  // Static evaluations are from the point of view of the player to move.
  // Opposing threats are discounted because we can still escape or trade.
  for (const s of sides) {
    const foe = other(s),
      moves = s === us ? ours : enemyMoves,
      flag = flags[foe]
    let v = 0,
      strike = 0,
      second = 0,
      lastTarget = -1,
      route = 99,
      coverage = 0
    const unlocked = flagReady(g, s),
      lastMine = minesLeft(g, foe) === 1
    let encroaching = false
    for (const m of moves) {
      const victim = board[m.to]
      if (!victim) {
        if (camp.has(m.to)) coverage += 1.5
        else if (rail.has(m.to)) coverage += 0.6
        continue
      }
      if (victim.rank === 0) {
        if (s === us) return win - 100
        v += 420
        continue
      }
      const value = gain(g, m)
      if (value > strike) {
        if (m.to !== lastTarget) second = strike
        strike = value
        lastTarget = m.to
      } else if (m.to !== lastTarget && value > second) second = value
      if (victim.rank === 11 && lastMine) encroaching = true
    }
    v += Math.min(coverage, 24) + Math.min(24, moves.length) * 0.85
    v += strike * (s === us ? 0.82 : 0.19) + second * 0.12
    for (let i = 0; i < 60; i++) {
      const p = board[i]
      if (!p || p.side !== s || p.down || p.rank === 0 || p.rank === 11) continue
      const r = p.rank
      const dist = r === 1 ? engineerPaths[i] : paths[i]
      if (camp.has(i)) {
        // A camp is an invulnerable launch point. A powerful piece also
        // denies the same shelter to nearby opponents.
        v += 17 + unit(g, p) * 0.099
        for (const j of near[i]) {
          const q = board[j]
          if (q && !q.down && q.side === foe) v += q.rank === 0 ? 12 : 3
        }
      } else {
        if (rail.has(i)) v += r === 1 ? 9 : 3
        // An uncovered high piece near an unturned tile may be ambushed.
        for (const j of near[i]) if (board[j]?.down) v -= unit(g, p) * 0.009
      }
      if (!unlocked && (r === 1 || r === 10)) {
        let d = 99
        for (const j of mines[foe]) d = Math.min(d, dist[j])
        if (d < 99) v += Math.max(0, 7 - d) * (r === 1 ? 3.5 : 1.8)
      }
      if (flag !== -1 && r !== 10) {
        route = Math.min(route, dist[flag])
        if (unlocked) v += Math.max(0, 6 - dist[flag]) * 2
      }
    }
    if (route < 99) {
      if (unlocked) v += Math.max(0, 10 - route) * 18
      else if (lastMine) {
        v += Math.max(0, 5 - route) * 5
        if (encroaching && route <= 1) v += 145
      }
    }
    score += s === us ? v : -v
  }
  return score
}
function order(g: Game, m: Move) {
  if (g.board[m.to]) return 300 + gain(g, m)
  if (camp.has(m.to)) return 45 + unit(g, g.board[m.from]!) * 0.08
  return rail.has(m.to) ? 9 : 0
}
const limit = Symbol('search complete')
type Budget = { nodes: number; deadline: number; dark: boolean }
function search(g: Game, depth: number, alpha: number, beta: number, b: Budget, passed = false): number {
  if (--b.nodes < 0 || (b.nodes % 64 === 0 && performance.now() > b.deadline)) throw limit
  if (g.result !== null) return g.result === 'draw' ? 0 : (g.result === g.turn ? 1 : -1) * (win + depth)
  const moves = legal(g, false)
  if (depth <= 0) return evaluate(g, moves)
  let best = -Infinity
  if (b.dark && !passed) {
    // A future unknown reveal spends a tempo. Neither side gets to pick
    // a face after seeing a roll. Root reveals are evaluated explicitly below.
    best = -search(
      { ...g, turn: other(g.turn), history: [], quiet: 0 },
      depth - 1,
      -beta,
      -alpha,
      b,
      true,
    )
    if (best >= beta) return best
    alpha = Math.max(alpha, best)
  }
  if (!moves.length) return Number.isFinite(best) ? best : evaluate(g, moves)
  const sorted = moves.map((m) => ({ m, value: order(g, m) })).sort((a, b) => b.value - a.value)
  for (const { m } of sorted) {
    const v = -search(play(g, m, true), depth - 1, -beta, -alpha, b)
    if (v > best) best = v
    if (best >= beta) break
    alpha = Math.max(alpha, best)
  }
  return best
}

type Action = { m: Move; child: Game; bonus: number; score: number }
function reveal(g: Game, holes: number[], pass: Game, random: () => number): Action {
  const bag = g.captured.map((row) => counts.map((n, i) => n - row[i]))
  for (const p of g.board) if (p && !p.down) bag[p.side][p.rank]--
  const outcomes: { p: Piece; n: number }[] = []
  for (const side of sides)
    bag[side].forEach((n, rank) => {
      if (n > 0) outcomes.push({ p: { side, rank, down: false }, n })
    })
  const base = evaluate(pass, legal(pass, false))
  let best = -Infinity,
    square = holes[0]
  // Enumerate every remaining identity with its multiplicity. In particular,
  // revealing an enemy bomb gives the enemy the very next move.
  const board = pass.board.slice(),
    trial = { ...pass, board }
  for (const to of holes) {
    let sum = 0,
      mass = 0
    for (const { p, n } of outcomes) {
      board[to] = p
      const moves = legal(trial, false)
      const score = holes.length === 1 && !moves.length ? -win : evaluate(trial, moves)
      const delta = base - score
      sum += n * (delta < 0 ? delta * 1.14 : delta)
      mass += n
    }
    board[to] = pass.board[to]
    const v = sum / Math.max(1, mass) + random() * 0.25
    if (v > best) {
      square = to
      best = v
    }
  }
  return { m: { from: square, to: square }, child: pass, bonus: best, score: -base + best }
}

const limits = [
  { depth: 2, nodes: 1200, ms: 190, noise: 16 },
  { depth: 3, nodes: 4200, ms: 470, noise: 4 },
  { depth: 5, nodes: 14000, ms: 1050, noise: 0.35 },
]
export function chooseFlip(g: Game, level: number, random: () => number) {
  const config = limits[level - 1] ?? limits[2]
  const moves = legal(g, false)
  const flag = moves.find((m) => g.board[m.to]?.rank === 0)
  if (flag) return flag
  const holes: number[] = []
  g.board.forEach((p, i) => {
    if (p?.down) holes.push(i)
  })
  if (!g.ply && holes.length) {
    // The first turn always claims the revealed color. Prefer a square with
    // access to several camps over an isolated edge.
    const options = holes.filter((i) => near[i].filter((j) => camp.has(j)).length >= 2)
    const pool = options.length ? options : holes
    const i = pool[Math.floor(random() * pool.length)]
    return { from: i, to: i }
  }
  const b = { deadline: performance.now() + config.ms, nodes: config.nodes, dark: !!holes.length }
  const actions: Action[] = []
  for (const m of moves) {
    const child = play(g, m, true)
    if (child.result === g.turn) return m
    const repeated = child.quiet > 0 && g.history.includes(position(child))
    actions.push({ m, child, bonus: random() * config.noise - (repeated ? 23 : 0), score: order(g, m) })
  }
  if (holes.length) {
    const pass = { ...g, turn: other(g.turn), quiet: 0, history: [] }
    const flip = reveal(g, holes, pass, random)
    // Prefer useful development to a blind reveal, but break shuffling loops.
    flip.bonus += Math.min(14, g.quiet * 1.7) - 2 + random() * config.noise
    actions.push(flip)
  }
  if (!actions.length) throw Error('没有可执行的操作')
  // Complete iterations only, keeping the best action first for pruning.
  actions.sort((a, b) => b.score - a.score)
  for (let depth = 1; actions.length > 1 && depth <= config.depth; depth++) {
    let best = -Infinity
    const batch: number[] = []
    try {
      for (const { m, child, bonus } of actions) {
        const v = bonus - search(child, depth - 1, -Infinity, bonus - best, b, m.from === m.to)
        batch.push(v)
        if (v > best) best = v
      }
    } catch (e) {
      if (e === limit) break
      throw e
    }
    actions.forEach((a, i) => {
      a.score = batch[i]
    })
    actions.sort((a, b) => b.score - a.score)
    if (best >= win - 100) break
  }
  return actions[0].m
}

export function flipReason(g: Game, m: Move) {
  const p = g.board[m.from]!
  if (m.from === m.to)
    return !g.ply
      ? '首翻定色。这里靠近多个行营，翻出动子后有更多落脚点。'
      : '综合剩余棋种与周围威胁，优先从这里翻棋。'
  const target = g.board[m.to]
  if (target?.rank === 10 && p.rank !== 10) return '用' + names[p.rank] + '换掉炸弹，双方同时出局。'
  if (target) return
  const attacks = legal({ ...g, turn: other(g.turn) }, false)
  const after = play(g, m, true)
  if (
    attacks.some((a) => g.board[a.to]?.rank === 11) &&
    !legal(after, false).some((a) => after.board[a.to]?.rank === 11)
  )
    return '封住对方的排雷路线，保护军旗。'
  if (camp.has(m.to))
    return attacks.some((a) => a.to === m.from)
      ? '撤入行营，避开对手下一手的攻击。'
      : '占住行营，既能避战，也能限制对方落脚。'
  if (attacks.some((a) => a.to === m.from)) return '调离受威胁的' + names[p.rank] + '，避免直接损失。'
}
