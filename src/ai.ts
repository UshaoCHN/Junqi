import { chooseFlip, flipReason } from './flip.ts'
import {
  bases,
  camps,
  canPlace,
  counts,
  legal,
  play,
  rails,
  roads,
  type Game,
  type Move,
  type Piece,
  type Side,
} from './game.ts'

export interface Suggestion {
  move: Move
  reason: string
}
type RNG = () => number
const unknown = -1
const other = (side: Side): Side => (side ? 0 : 1)

// Rebuild the public state explicitly. Never send private histories, id, or future
// fields from the referee to a worker. A face-down tile has no public color.
export function mask(g: Game): Game {
  return {
    mode: g.mode,
    turn: g.turn,
    ply: g.ply,
    quiet: g.quiet,
    result: g.result,
    // Only flip history is public. The referee's flip position format
    // substitutes '?' for every face-down piece. Never expose deployment history.
    history: g.mode === 'flip' && g.quiet ? g.history.filter((h) => /^[01][A-X?.]{60}$/.test(h)) : [],
    captured: g.captured.map((ranks, side) =>
      g.mode === 'hidden' && side !== g.turn ? ranks.map(() => 0) : ranks.slice(),
    ),
    board: g.board.map((p) => {
      if (!p) return null
      if (p.down) return { rank: unknown, side: 0, down: true }
      const concealed = g.mode === 'hidden' && p.side !== g.turn && !p.revealed
      return {
        rank: concealed ? unknown : p.rank,
        side: p.side,
        down: false,
        moved: !!p.moved,
        revealed: !!p.revealed,
      }
    }),
  }
}

function shuffle<T>(items: T[], random: RNG) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

// Generate a hypothesis from public information only. In deployment mode
// unknown losses are sampled as well, by leaving tiles in the bag.
function sample(view: Game, random: RNG, holes: number[]): Game {
  if (!holes.length) return view
  const board = view.board.slice()
  const left = view.captured.map((cas) => counts.map((n, i) => n - cas[i]))
  for (const p of board) if (p && p.rank !== unknown) left[p.side][p.rank]--
  if (view.mode === 'flip') {
    const bag: Piece[] = []
    for (const side of [0, 1] as const)
      left[side].forEach((n, rank) => {
        for (let i = 0; i < n; i++) bag.push({ side, rank, down: true })
      })
    shuffle(bag, random)
    holes.forEach((pos, i) => {
      board[pos] = bag[i]
    })
  } else {
    const side = other(view.turn)
    if (board.some((p) => p?.side === side && p.revealed && p.rank === 0)) left[side][9] = 0
    // Negative slots represent unobserved losses. Fill these alongside board
    // squares, so even late-game samples respect the complete original roster.
    const total = left[side].reduce((a, b) => a + b, 0)
    const slots = shuffle(
      [...holes, ...Array.from({ length: total - holes.length }, (_, k) => -k - 1)],
      random,
    )
    // The flag must still exist. Mines can't have moved. Bombs may advance
    // to the front after deployment. Apply these restrictions before troops.
    for (const rank of [0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]) {
      for (let k = 0; k < left[side][rank]; k++) {
        const index = slots.findIndex((i) => {
          if (rank >= 1 && rank <= 9) return true
          if (i < 0) return rank !== 0
          return board[i]!.moved ? rank === 10 : canPlace(rank, i, side)
        })
        if (index < 0) throw Error('布阵信息与棋子数量不符')
        const i = slots.splice(index, 1)[0]
        if (i >= 0) board[i] = { ...board[i]!, rank }
      }
    }
  }
  return { ...view, board }
}

const value = [0, 85, 35, 45, 62, 85, 111, 150, 202, 270, 168, 48]
const win = 100_000
const rail = new Set(rails.flat())
const neighbors = Array.from({ length: 60 }, () => new Set<number>())
for (const [i, j] of [...roads, ...rails]) {
  neighbors[i].add(j)
  neighbors[j].add(i)
}
function distance(i: number, j: number) {
  return Math.abs((i % 5) - (j % 5)) + Math.abs(Math.floor(i / 5) - Math.floor(j / 5))
}
function score(g: Game): number {
  if (g.result !== null) return g.result === 'draw' ? 0 : g.result === g.turn ? win : -win
  let balance = 0
  const flags = [-1, -1],
    mines = [0, 0],
    targets: number[][] = [[], []]
  for (let i = 0; i < 60; i++) {
    const p = g.board[i]
    if (p?.rank === 0 && !p.down) flags[p.side] = i
    if (p?.rank === 11) {
      mines[p.side]++
      if (!p.down) targets[p.side].push(i)
    }
  }
  for (let i = 0; i < 60; i++) {
    const p = g.board[i]
    if (!p) continue
    const r = p.rank,
      opponent = other(p.side)
    let worth = value[r]
    if (r === 1 && !mines[opponent]) worth = 26
    if (p.down) worth *= 0.96
    else if (r > 0 && r < 11) {
      if (g.mode !== 'flip' && bases.includes(i)) worth *= 0.25
      else {
        if (g.mode === 'flip' && (r === 1 || r === 10) && targets[opponent].length) {
          let closest = 15
          for (const t of targets[opponent]) closest = Math.min(closest, distance(i, t))
          worth += (15 - closest) * 1.75
        }
        if (camps.includes(i)) worth += 9
        if (rail.has(i)) worth += r === 1 ? 11 : 5
        const y = Math.floor(i / 5)
        worth += (p.side ? y : 11 - y) * 0.65
        if (flags[opponent] !== -1 && (g.mode !== 'flip' || !mines[opponent]))
          worth += (15 - distance(i, flags[opponent])) * (g.ply > 80 ? 4 : 1.5)
        if (flags[p.side] !== -1 && neighbors[i].has(flags[p.side])) worth += 4
      }
    }
    balance += p.side === g.turn ? worth : -worth
  }
  return balance
}

function priority(g: Game, m: Move) {
  const victim = g.board[m.to]
  if (!victim) return camps.includes(m.to) ? 4 : rail.has(m.to) ? 2 : 0
  if (m.from === m.to) return -1
  if (victim.rank === 0) return win
  const attacker = g.board[m.from]!.rank
  return (
    (attacker === 10 || attacker === victim.rank || victim.rank === 10
      ? value[victim.rank] - value[attacker]
      : attacker > victim.rank || (attacker === 1 && victim.rank === 11)
        ? value[victim.rank]
        : -value[attacker]) + 20
  )
}

const expired = Symbol('search timeout')
interface Search {
  nodes: number
  deadline: number
}
function negamax(g: Game, depth: number, alpha: number, beta: number, ctx: Search): number {
  if ((++ctx.nodes & 63) === 0 && performance.now() > ctx.deadline) throw expired
  if (g.result !== null || depth <= 0) return score(g)
  // Treat an available flip as the option to hold position. Deeper plies
  // cannot select a flip after seeing the sampled tile's identity.
  let best = -Infinity
  const replies = legal(g).filter((m) => {
    if (m.from !== m.to) return true
    if (best === -Infinity) best = score(g)
    return false
  })
  alpha = Math.max(alpha, best)
  if (alpha >= beta) return best
  if (depth >= 2) replies.sort((a, b) => priority(g, b) - priority(g, a))
  for (const m of replies) {
    const x = -negamax(play(g, m, true), depth - 1, -beta, -alpha, ctx)
    if (x > best) best = x
    if (best >= beta) break
    alpha = Math.max(alpha, best)
  }
  return Number.isFinite(best) ? best : score(g)
}

const tuning = [
  { depth: 1, samples: 3, ms: 80, noise: 95 },
  { depth: 2, samples: 6, ms: 260, noise: 14 },
  { depth: 3, samples: 20, ms: 850, noise: 4 },
  { depth: 5, samples: 64, ms: 1850, noise: 1 },
]
export function suggest(view: Game, level: number, random: RNG = Math.random): Suggestion {
  if (view.mode === 'flip' && level > 0) {
    const move = chooseFlip(view, level, random)
    return { move, reason: flipReason(view, move) ?? explain(view, move) }
  }
  const config = tuning[level] ?? tuning[1]
  const ctx = { nodes: 0, deadline: performance.now() + config.ms }
  const holes: number[] = []
  view.board.forEach((p, i) => {
    if (p?.rank === unknown) holes.push(i)
  })
  let g = sample(view, random, holes)
  const moves = shuffle(legal(g), random)
  if (!moves.length) throw Error('没有可执行的操作')
  if (view.mode === 'flip' && view.ply === 0)
    return { move: moves[0], reason: '首翻决定阵营，每个位置翻出各类棋子的机会相同。' }
  const capture = moves.find((m) => m.from !== m.to && view.board[m.to]?.rank === 0)
  if (capture) return { move: capture, reason: explain(view, capture) }
  const scores = moves.map(() => 0)
  let candidates = moves.map((_, i) => i)
  let rounds = 0
  const imperfect = holes.length > 0
  // Finish every root candidate before accepting a round. First do a cheap
  // scan so even a slow phone always has a legal, evaluated fallback.
  const limit = imperfect ? config.samples : config.depth
  for (let k = 0; k < limit; k++) {
    if (k && performance.now() > ctx.deadline) break
    if (k && imperfect) g = sample(view, random, holes)
    // Narrow only after multiple complete rounds. Deeper simulations of
    // promising alternatives then fit in the same worker time budget.
    const focus = level === 3 ? 10 : 6
    if (imperfect && level >= 2 && k === focus) {
      candidates.sort((a, b) => scores[b] - scores[a])
      candidates = candidates.slice(0, level === 3 ? 8 : 5)
    }
    const depth = imperfect ? Math.min(k + 1, config.depth, k >= focus ? 3 : 2) : k + 1
    const batch: number[] = []
    let alpha = -Infinity
    try {
      for (const i of candidates) {
        const m = moves[i]
        let world = g
        if (m.from === m.to) {
          // Compare flip locations with the same random outcome to avoid
          // rewarding a location just because it drew a lucky sample.
          const board = g.board.slice(),
            pivot = holes[0]
          ;[board[pivot], board[m.to]] = [board[m.to], board[pivot]]
          world = { ...g, board }
        }
        const child = play(world, m, true)
        const result = -negamax(
          child,
          depth - 1,
          -Infinity,
          imperfect ? Infinity : -alpha + config.noise,
          ctx,
        )
        alpha = Math.max(alpha, result)
        batch.push(result)
      }
    } catch (e) {
      if (e === expired) break
      throw e
    }
    // Discard the initial one-ply fallback once full rounds are available.
    if (k === 1 || !imperfect) {
      scores.fill(0)
      rounds = 0
    }
    batch.forEach((v, i) => {
      scores[candidates[i]] += v
    })
    rounds++
  }
  let best = -Infinity,
    move = moves[0]
  for (const i of candidates) {
    const explore = moves[i].from === moves[i].to ? Math.min(view.quiet * 2, 20) : 0
    const x = scores[i] / Math.max(rounds, 1) + random() * config.noise + explore
    if (x > best) {
      best = x
      move = moves[i]
    }
  }
  return { move, reason: explain(view, move) }
}

function explain(view: Game, { from, to }: Move) {
  if (from === to) return '翻开这里，争取增加可调动的棋子。暗子身份仍然未知。'
  const rank = view.board[from]!.rank
  const target = view.board[to]
  if (target) {
    if (target.rank === unknown) return '试探敌方阵地。对方军阶未知，交战有风险。'
    if (target.rank === 0) return '可以直接夺取军旗，结束对局。'
    if (target.rank === 11 && rank === 1) return '用工兵排雷，可保留工兵。'
    if (target.rank === 11 && rank === 10) return '用炸弹清除地雷，双方同时出局。'
    if (rank === 10 || target.rank === 10 || rank === target.rank)
      return '用交换消除对方威胁，双方棋子会同时出局。'
    if (rank < target.rank) return '尝试牵制对方。军阶较低，进攻方会损失棋子。'
    return '利用军阶优势吃掉对方棋子，扩大子力优势。'
  }
  if (camps.includes(to)) return '进入行营，获得保护，避免被直接攻击。'
  if (bases.includes(to) && view.mode !== 'flip') return '占住大本营，进入后这枚棋子将不能再移动。'
  if (rail.has(to))
    return rank === 1 ? '让工兵占据铁路，便于转弯机动或排雷。' : '控制铁路，保留长距离调动的机会。'
  return '调整位置，准备下一步进攻或防守。'
}
