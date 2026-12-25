// Node 24+, from a git checkout containing tag v1.0.0.
// Both engines play under the current rules, at their actual master settings.
// Every pair shares a deal and first reveal and swaps which engine plays red.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { create, play, camps } from '../src/game.ts'
import * as current from '../src/ai.ts'
const old = execFileSync('git', ['show', 'v1.0.0:src/ai.ts'], { encoding: 'utf8' })
mkdirSync('target/compare', { recursive: true })
writeFileSync('target/compare/v1.ts', old.replace("'./game'", "'../../src/game.ts'"))
const previous = await import('../target/compare/v1.ts')
const rng = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const n = Number(process.argv[2] || 2),
  offset = Number(process.argv[3] || 1)
for (let seed = offset; seed < offset + n; seed++) {
  for (const side of [0, 1]) {
    const random = rng(seed * 99391),
      bots = [previous, current],
      noise = [rng(seed * 8009), rng(seed * 34213)]
    let g = create('flip', random)
    const first = g.board.flatMap((p, i) => (p ? [i] : []))[Math.floor(random() * 50)]
    g = play(g, { from: first, to: first })
    const stats = bots.map(() => ({ ms: 0, max: 0, turns: 0, flips: 0, camps: 0, captures: 0 }))
    const moves = []
    while (g.result === null) {
      const b = Number(g.turn === side),
        s = stats[b],
        start = performance.now()
      const { move } = bots[b].suggest(bots[b].mask(g), 3, noise[b])
      const ms = performance.now() - start
      s.ms += ms
      s.max = Math.max(s.max, ms)
      s.turns++
      if (move.from === move.to) s.flips++
      else if (camps.includes(move.to)) s.camps++
      else if (g.board[move.to]) s.captures++
      g = play(g, move)
      moves.push(move)
    }
    for (const s of stats) {
      s.ms = Math.round(s.ms)
      s.max = Math.round(s.max)
    }
    const summary = {
      seed,
      side,
      first,
      result: g.result === 'draw' ? 'draw' : g.result === side ? 'win' : 'loss',
      reason: g.reason,
      ply: g.ply,
      stats,
    }
    writeFileSync('target/compare/' + seed + '-' + side + '.json', JSON.stringify({ ...summary, moves }))
    console.log(JSON.stringify(summary))
  }
}
