import { describe, expect, it } from 'vitest'
import { bases, camps, canPlace, canSwap, counts, create, legal, play, rails, roads } from './game'
import type { Mode, Side } from './game'

function scenario(mode: Mode, ...pieces: [number, Side, number, boolean?][]) {
  const g = create(mode)
  g.board.fill(null)
  for (const [i, side, rank, down = false] of pieces) g.board[i] = { side, rank, down }
  return g
}

describe('棋盘与开局', () => {
  it('两山界隔开中央，只留三条铁路', () => {
    const crossings = [...rails, ...roads].filter(([a, b]) => a < 30 && b >= 30)
    expect(crossings).toEqual([
      [25, 30],
      [27, 32],
      [29, 34],
    ])
    for (const pair of crossings) expect(rails).toContainEqual(pair)
    for (const i of camps) expect(roads.filter((pair) => pair.includes(i))).toHaveLength(8)
  })
  for (const mode of ['open', 'flip', 'hidden'] as const) {
    it(mode + ' 各 25 枚，行营留空', () => {
      const g = create(mode)
      for (const i of camps) expect(g.board[i]).toBeNull()
      for (const side of [0, 1]) {
        counts.forEach((n, rank) => {
          expect(g.board.filter((p) => p?.rank === rank && p.side === side)).toHaveLength(n)
        })
      }
      g.board.forEach((p, i) => {
        if (!p) return
        if (mode !== 'flip') expect(canPlace(p.rank, i, p.side)).toBe(true)
        expect(p.down).toBe(mode === 'flip')
      })
      const moves = legal(g)
      expect(new Set(moves.map((m) => m.from * 60 + m.to)).size).toBe(moves.length)
    })
  }
  it('布阵不可非法交换', () => {
    const g = scenario('hidden', [56, 0, 0], [58, 0, 2], [59, 0, 11], [30, 0, 4], [50, 0, 10], [1, 1, 0])
    expect(canSwap(g, 56, 58)).toBe(true)
    expect(canSwap(g, 50, 59)).toBe(true)
    for (const i of [56, 59, 50, 1, 36]) expect(canSwap(g, i, 30)).toBe(false)
    expect(canSwap(g, 1, 56)).toBe(false)
    expect(bases).toEqual([1, 3, 56, 58])
  })
  it('翻棋每格均可选，首翻定红，原局面不可变', () => {
    const g = create('flip')
    expect(legal(g)).toHaveLength(50)
    const i = g.board.findIndex((p) => p?.side === 1)
    const next = play(g, { from: i, to: i })
    expect(g.board[i]).toMatchObject({ down: true, side: 1 })
    expect(next.board[i]).toMatchObject({ down: false, side: 0 })
    expect(next.turn).toBe(1)
    expect(legal(next)).toHaveLength(49)
    expect(() => play(next, { from: i, to: i })).toThrow()
  })
})

describe('路径', () => {
  it('铁路直行与转弯，暗子、同伴、敌方阻挡', () => {
    const moves = (rank: number) => {
      const g = scenario('flip', [5, 0, rank], [8, 1, 1], [15, 1, 3, true], [27, 0, 1])
      return legal(g)
        .filter((m) => m.from === 5)
        .map((m) => m.to)
    }
    for (const rank of [1, 2]) {
      expect(moves(rank)).toContain(8)
      for (const i of [9, 15, 20]) expect(moves(rank)).not.toContain(i)
    }
    const turn = (rank: number) => legal(scenario('open', [5, 0, rank], [15, 0, 3]))
    expect(turn(1)).toContainEqual({ from: 5, to: 54 })
    expect(turn(2)).not.toContainEqual({ from: 5, to: 54 })
    expect(turn(1)).not.toContainEqual({ from: 5, to: 15 })
    expect(turn(2)).toContainEqual({ from: 5, to: 10 })
  })
  it('行营许可斜进，营内不可攻击', () => {
    expect(legal(scenario('open', [5, 0, 1]))).toContainEqual({ from: 5, to: 11 })
    expect(legal(scenario('open', [5, 0, 9], [11, 1, 2]))).not.toContainEqual({ from: 5, to: 11 })
  })
  it('仅翻棋可出本营', () => {
    for (const mode of ['open', 'hidden', 'flip'] as const) {
      expect(legal(scenario(mode, [1, 0, 1])).length > 0).toBe(mode === 'flip')
    }
  })
})

describe('交战与结局', () => {
  it('全明棋所有动子对阵所有防守棋子', () => {
    for (let a = 1; a <= 10; a++)
      for (let b = 0; b <= 11; b++) {
        const g = scenario('open', [30, 0, a], [25, 1, b], [9, 1, 3])
        const next = play(g, { from: 30, to: 25 })
        const result =
          a === 10 || b === 10 || a === b ? null : b === 11 ? (a === 1 ? 0 : 1) : a > b ? 0 : 1
        expect(next.board[25]?.side ?? null).toBe(result)
        expect(next.captured[0][a]).toBe(Number(result !== 0))
        expect(next.captured[1][b]).toBe(Number(result !== 1))
        expect(next.result).toBe(b === 0 ? 0 : null)
      }
  })
  it('翻棋排光地雷后军阶棋子方可夺旗', () => {
    const m = { from: 30, to: 25 }
    for (let rank = 1; rank <= 10; rank++) {
      const g = scenario('flip', [30, 0, rank], [25, 1, 0], [5, 1, 11, true])
      expect(legal(g)).not.toContainEqual(m)
      g.board[5] = null
      if (rank === 10) expect(legal(g)).not.toContainEqual(m)
      else expect(play(g, m).result).toBe(0)
      g.board[25]!.rank = 11
      expect(legal(g).some((x) => x.to === 25)).toBe(rank === 1 || rank === 10)
    }
  })
  it('暗棋不泄露雷、旗，司令阵亡才亮旗', () => {
    const terrain = [0, 11, 9].map((rank) =>
      scenario('hidden', [5, 0, 10], [6, 1, rank], [1, 1, 0], [20, 1, 3]),
    )
    expect(legal(terrain[0])).toEqual(legal(terrain[1]))
    expect(legal(terrain[1])).toEqual(legal(terrain[2]))
    const next = play(terrain[2], { from: 5, to: 6 })
    expect(next.board[1]?.revealed).toBe(true)
    expect(terrain[2].board[1]?.revealed).toBeUndefined()
  })
  it('无棋可动即负，尚有暗子可翻则继续', () => {
    const m = { from: 30, to: 31 }
    const g = scenario('flip', [30, 0, 3], [5, 1, 0])
    expect(play(g, m).result).toBe(0)
    g.board[5]!.down = true
    expect(play(g, m).result).toBeNull()
  })
  it('三次重复判和，终局不可再走', () => {
    let g = scenario('open', [30, 0, 5], [9, 1, 2])
    for (let i = 0; i < 2; i++)
      for (const [from, to] of [
        [30, 31],
        [9, 8],
        [31, 30],
        [8, 9],
      ]) {
        g = play(g, { from, to })
      }
    expect(g.result).toBe('draw')
    expect(legal(g)).toEqual([])
    expect(() => play(g, { from: 30, to: 31 })).toThrow()
  })
  it('连续 100 手无进展判和，交战重置计数', () => {
    const g = scenario('hidden', [30, 0, 5], [9, 1, 2], [25, 1, 4])
    g.quiet = 99
    expect(play(g, { from: 30, to: 31 }).result).toBe('draw')
    expect(play(g, { from: 30, to: 25 }).quiet).toBe(0)
  })
})

describe('翻棋交战边界', () => {
  it('低阶不能撞高阶，不可越过高阶子。保留同级互吃及小子换炸弹', () => {
    for (let a = 1; a <= 9; a++)
      for (let b = 1; b <= 10; b++) {
        const g = scenario('flip', [5, 0, a], [6, 1, b], [9, 1, 1])
        const move = { from: 5, to: 6 }
        expect(legal(g)).not.toContainEqual({ from: 5, to: 7 })
        if (a < b && b !== 10) {
          expect(legal(g)).not.toContainEqual(move)
          expect(() => play(g, move)).toThrow()
        } else {
          const next = play(g, move)
          expect(next.board[6]?.rank ?? null).toBe(b === 10 || a === b ? null : a)
        }
      }
  })
  it('工兵阵亡后仍能用最后一枚炸弹排雷，再用军阶子夺旗', () => {
    const g = scenario(
      'flip',
      [5, 0, 1],
      [6, 1, 1],
      [10, 0, 10],
      [15, 1, 11],
      [0, 0, 2],
      [1, 1, 0],
      [59, 1, 3],
    )
    g.captured[0][1] = 2
    g.captured[0][10] = 1
    g.captured[1][11] = 2
    let h = play(g, { from: 5, to: 6 })
    expect(h.result).toBeNull()
    expect(h.captured[0][1]).toBe(3)
    h = play(h, { from: 59, to: 58 })
    expect(legal(h)).not.toContainEqual({ from: 0, to: 1 })
    h = play(h, { from: 10, to: 15 })
    expect(h.board[15]).toBeNull()
    h = play(h, { from: 58, to: 59 })
    expect(play(h, { from: 0, to: 1 }).result).toBe(0)
  })
  it('余雷无法清完，仍可通过困住对方获胜', () => {
    const g = scenario('flip', [0, 0, 7], [1, 1, 0], [5, 1, 6], [10, 1, 11])
    g.captured[0][1] = 3
    g.captured[0][10] = 2
    expect(legal(g)).toEqual([{ from: 0, to: 5 }])
    expect(play(g, { from: 0, to: 5 }).reason).toBe('对方无棋可走')
  })
})
