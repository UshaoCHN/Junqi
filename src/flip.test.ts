import { expect, it, describe, vi, beforeEach, afterEach } from 'vitest'
import { counts, create, legal, play, camps, replayOldFlip, type Game, type Side } from './game'
import { suggest, mask } from './ai'

// Tactical assertions compare fixed node budgets on fast and slow hosts.
beforeEach(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0)
})
afterEach(() => {
  vi.restoreAllMocks()
})
function sq(s: string) {
  return (Number(s.slice(1)) - 1) * 5 + 'ABCDE'.indexOf(s[0])
}
function step(a: string, b: string) {
  return { from: sq(a), to: sq(b) }
}
// Positive = Red, negative = Blue. Use -0 for Blue flag.
function puzzle(pieces: Record<string, number>, turn: Side = 0) {
  const g = create('flip')
  g.board.fill(null)
  g.turn = turn
  g.ply = 100 + turn
  g.captured = [counts.slice(), counts.slice()]
  for (const [s, r] of Object.entries(pieces)) {
    const side = r < 0 || Object.is(r, -0) ? 1 : 0
    g.board[sq(s)] = { rank: Math.abs(r), side, down: false }
    g.captured[side][Math.abs(r)]--
  }
  return g
}
function master(g: Game) {
  return suggest(mask(g), 3, () => 0.32).move
}
function cover(g: Game, ...coords: string[]) {
  for (const coord of coords) g.board[sq(coord)]!.down = true
  return g
}
const before174 = {
  A2: 4,
  B3: 6,
  D3: 7,
  B4: 3,
  C4: 5,
  B5: 10,
  D5: 9,
  A6: 2,
  B11: 1,
  A7: 0,
  B8: 8,
  C9: 6,
  D12: 11,
  E12: 11,
  A8: -6,
  A12: -5,
  E6: -9,
  C6: -11,
  B2: -0,
}
describe('第 177 手夺旗残局', () => {
  it('原棋谱最后四手均合法，第 174 手已无法同时拦下两条路线', () => {
    let g = puzzle(before174, 1)
    for (const m of legal(g)) {
      const after = play(g, m)
      const bomb = play(after, step('B5', 'C6'))
      expect(bomb.result).toBeNull()
      for (const defense of legal(bomb))
        expect(play(play(bomb, defense), step('B3', 'B2')).result).toBe(0)
    }
    for (const m of [step('E6', 'E2'), step('B11', 'C6'), step('A8', 'A11')]) g = play(g, m)
    expect(master(g).to).toBe(sq('B2'))
    expect(play(g, step('B3', 'B2')).reason).toBe('夺取军旗')
  })
  it('去掉 B5 炸弹后，蓝方封铁路阻止工兵排最后一雷', () => {
    const { B5, ...remaining } = before174
    const g = puzzle(remaining, 1)
    expect(legal(play(g, step('E6', 'E2')))).toContainEqual(step('B11', 'C6'))
    const m = master(g)
    expect(m.from).toBe(sq('E6'))
    expect(legal(play(g, m))).not.toContainEqual(step('B11', 'C6'))
  })
})
describe('翻棋策略', () => {
  it.each([
    ['炸弹贴身', 10, 'B2'],
    ['双方争营', 7, 'C3'],
    ['附近没有敌人', 3, 'E12'],
  ] as const)('%s 时司令优先抢营，不贪翻棋', (_, rank, square) => {
    let g = create('flip')
    for (const [side, r, i] of [
      [0, 9, sq('A2')],
      [1, rank, sq(square)],
    ]) {
      const j = g.board.findIndex((p) => p?.down && p.side === side && p.rank === r)
      ;[g.board[j], g.board[i]] = [g.board[i], g.board[j]]
      g = play(g, { from: i, to: i })
    }
    expect(master(g)).toEqual(step('A2', 'B3'))
  })
  it('小子换炸弹，不牺牲司令', () => {
    const g = puzzle({ A2: 9, B2: -10, C2: 2, A12: 0, E12: -0, E10: -3, D12: -11, A11: 11 })
    expect(master(g)).toEqual(step('C2', 'B2'))
  })
  it('工兵和炸弹都能排最后一颗雷时保留炸弹', () => {
    const g = puzzle({ A2: 1, B2: -11, C2: 10, C4: 7, A12: 0, E12: -0, E10: -3, A11: 11 })
    expect(master(g)).toEqual(step('A2', 'B2'))
  })
  it('军长遭司令威胁时不会为了吃小子送掉军长', () => {
    const g = cover(
      puzzle({ A2: 8, B2: -2, C2: -9, B3: -4, E10: 1, A12: 0, E12: -0, E11: -11, A11: 11 }),
      'E10',
    )
    expect(master(g)).not.toEqual(step('A2', 'B2'))
  })
  it('首翻选邻营位置，暗子身份互换不改变后续判断', () => {
    const g = create('flip')
    const pick = master(g)
    expect(pick.to).toBe(pick.from)
    expect(
      camps.filter(
        (c) =>
          Math.abs((c % 5) - (pick.to % 5)) <= 1 &&
          Math.abs(Math.floor(c / 5) - Math.floor(pick.to / 5)) <= 1,
      ).length,
    ).toBeGreaterThanOrEqual(2)
    const h = play(g, pick)
    const i = h.board.findIndex((p) => p?.down)
    const j = h.board.findIndex((p) => p?.down && p.side !== h.board[i]?.side)
    const a = master(h)
    ;[h.board[i], h.board[j]] = [h.board[j], h.board[i]]
    expect(master(h)).toEqual(a)
  })
  it('只余两枚敌方炸弹待翻时，避开紧贴司令的那一枚', () => {
    const g = cover(puzzle({ A1: 9, A2: 0, B1: -10, E12: -10, E1: -0, D1: 11 }), 'B1', 'E12')
    expect(legal(g)).toHaveLength(2)
    expect(master(g)).toEqual(step('E12', 'E12'))
  })
  it('看不见最后一枚雷的位置也不能越过它夺旗', () => {
    const g = cover(puzzle({ A2: 8, B2: -0, A11: 0, B11: -11, E11: 2, E12: -9 }), 'B11', 'E11')
    expect(legal(mask(g))).not.toContainEqual(step('A2', 'B2'))
    expect(legal(g)).toContainEqual(master(g))
  })
  it('原版存档可回放小子撞大子，新局禁止', () => {
    const g = puzzle({ A2: 2, B2: -7, A12: 0, E12: -0, C11: 3 })
    const m = step('A2', 'B2')
    expect(() => play(g, m)).toThrow()
    expect(replayOldFlip(g, m, false).board[m.from]).toBeNull()
  })
})
