// Node 24+. Deterministic property checks across three variants, not an AI benchmark.
import assert from 'node:assert/strict'
import { create, legal, play, counts, canPlace, camps } from '../src/game.ts'
const n = Number(process.argv[2] ?? 10000)
assert(Number.isSafeInteger(n) && n > 0)
let seed = 20261223
function random() {
  seed ^= seed << 13
  seed ^= seed >>> 17
  seed ^= seed << 5
  return (seed >>> 0) / 4294967296
}
const variants = ['flip', 'hidden', 'open']
for (let v = 0; v < 3; v++) {
  const mode = variants[v]
  const stats = { mode, games: 0, plies: 0, red: 0, blue: 0, draw: 0 }
  for (let k = v; k < n; k += 3) {
    let g = create(mode, random)
    for (let i = 0; i < 60; i++) {
      const p = g.board[i]
      if (camps.includes(i)) assert(p === null)
      else if (mode !== 'flip') assert(canPlace(p.rank, i, p.side))
      else assert(p.down)
    }
    let leftDown = mode === 'flip' ? 50 : 0
    while (g.result === null) {
      const moves = legal(g)
      assert(moves.length > 0 && g.ply <= 10000)
      const move = moves[Math.floor(random() * moves.length)]
      if (move.from === move.to) {
        assert(g.board[move.to].down)
        leftDown--
      } else {
        const src = g.board[move.from],
          dst = g.board[move.to]
        assert(!src.down && src.side === g.turn && src.rank > 0 && src.rank < 11)
        if (dst) assert(!dst.down && dst.side !== g.turn && !camps.includes(move.to))
      }
      g = play(g, move)
      let down = 0
      const balance = g.captured.map((row) => row.slice())
      for (const p of g.board)
        if (p) {
          balance[p.side][p.rank]++
          if (p.down) down++
        }
      assert(down === leftDown)
      for (const side of balance) for (let r = 0; r < 12; r++) assert(side[r] === counts[r])
    }
    assert(!legal(g).length && g.reason)
    stats.games++
    stats.plies += g.ply
    stats[g.result === 'draw' ? 'draw' : g.result ? 'blue' : 'red']++
  }
  console.log(stats)
}
