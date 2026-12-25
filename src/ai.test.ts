import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest'
import { mask, suggest } from './ai'
import { create, legal, play, type Game } from './game'

function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
describe('只依据公开信息决策', () => {
  // Compare the same search effort, independent of runtime contention.
  beforeEach(() => {
    vi.spyOn(performance, 'now').mockReturnValue(0)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })
  test('翻棋的颜色、军阶、开局位置标识及裁判哈希均不可见', () => {
    const g = create('flip', seeded(1))
    const h = create('flip', seeded(2))
    g.history = ['secret']
    const publicGame = mask(g)
    expect(publicGame).toEqual(mask(h))
    expect(publicGame.board[0]).toEqual({ rank: -1, side: 0, down: true })
    expect(publicGame.history).toEqual([])
    expect(suggest(publicGame, 3, seeded(10))).toEqual(suggest(mask(h), 3, seeded(10)))
  })
  test('调换敌方未揭示棋子的身份不影响判断', () => {
    const g = create('hidden', seeded(1))
    const h = create('hidden', seeded(2))
    g.history = ['secret']
    g.captured[1][9] = 1
    h.board.splice(30, 30, ...g.board.slice(30))
    expect(mask(g)).toEqual(mask(h))
    expect(suggest(mask(g), 1, seeded(2))).toEqual(suggest(mask(h), 1, seeded(2)))
    const flag = g.board.find((p) => p?.side === 1 && p.rank === 0)!
    flag.revealed = true
    expect(mask(g).board.some((p) => p?.side === 1 && p.rank === 0)).toBe(true)
  })
  test('翻出部分棋子后，即使暗子位置互换，走法仍一致', () => {
    let g = create('flip', seeded(5))
    for (let i = 0; i < 12; i++) g = play(g, legal(g).find((m) => m.from === m.to)!)
    const h = structuredClone(g)
    const i = h.board.findIndex((p) => p?.down)
    ;[h.board[i], h.board[59]] = [h.board[59], h.board[i]]
    expect(mask(g)).toEqual(mask(h))
    expect(suggest(mask(g), 1, seeded(3))).toEqual(suggest(mask(h), 1, seeded(3)))
  })
})

describe('战术及走法', () => {
  function tactical(): Game {
    const g = create('open')
    g.board.fill(null)
    g.board[0] = { side: 1, rank: 7, down: false }
    g.board[1] = { side: 1, rank: 0, down: false }
    g.board[6] = { side: 0, rank: 8, down: false }
    g.board[56] = { side: 0, rank: 0, down: false }
    return g
  }
  test('所有级别优先夺旗', () => {
    const g = tactical()
    for (const n of [0, 1, 2, 3]) expect(suggest(mask(g), n, seeded(n)).move).toEqual({ from: 6, to: 1 })
  })
  test('避免无谓损失高阶子', () => {
    const g = tactical()
    g.board[3] = g.board[1]
    g.board[1] = { side: 1, rank: 10, down: false }
    g.board[0] = null
    g.board[5] = { side: 1, rank: 2, down: false }
    g.board[4] = { side: 1, rank: 1, down: false }
    expect(suggest(mask(g), 1, seeded(1)).move).toEqual({ from: 6, to: 5 })
  })
  test.each(['flip', 'open', 'hidden'] as const)('%s 连续对局合法，不改变输入', (mode) => {
    const random = seeded(351)
    let g = create(mode, random)
    for (let i = 0; i < 50 && g.result === null; i++) {
      const view = mask(g),
        copy = structuredClone(view)
      const decision = suggest(view, i % 10 === 0 ? 1 : 0, random)
      expect(legal(g)).toContainEqual(decision.move)
      expect(view).toEqual(copy)
      g = play(g, decision.move)
    }
  })
})
