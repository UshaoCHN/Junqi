import './style.css'
import {
  BookOpen,
  Settings,
  Volume2,
  VolumeX,
  Lightbulb,
  Undo2,
  Flag,
  Plus,
  X,
  History,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Layers,
  Sun,
  Swords,
  RotateCw,
  List,
  Play,
  Pause,
  type IconNode,
} from 'lucide'
import {
  type Mode,
  type Game,
  type Piece,
  type Move,
  create,
  play,
  legal,
  canSwap,
  replayOldFlip,
  outmatched,
  minesLeft,
  counts,
  type Side,
  names,
  camps,
  bases,
} from './game'
import { mask, suggest, type Suggestion } from './ai'
import { x, y, terrain, back, avatar } from './art'
const $ = (s: string) => document.querySelector<HTMLElement>(s)!
const icon = (node: IconNode) =>
  `<svg aria-hidden="true" class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${node
    .map(
      ([tag, attrs]) =>
        `<${tag} ${Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ')}/>`,
    )
    .join('')}</svg>`
const btn = (key: string, label: string, i?: IconNode, cl = '', disabled = false, only = false) =>
  `<button data-key="${key}" class="${cl}" aria-label="${label}" title="${label}" ${disabled ? 'disabled' : ''}>${i ? icon(i) : ''}${only ? '' : '<span>' + label + '</span>'}</button>`
const modes = { flip: '翻棋', open: '全明棋', hidden: '布阵暗棋' }
const levels = ['新手', '普通', '困难', '大师']
type Config = { mode: Mode; local: boolean; level: number }
type RecordGame = {
  config: Config
  start: Game
  moves: Move[]
  resigned?: boolean
  legacyPlies?: number
}
const defaults = { classic: false, sound: true, motion: true, rotate: false }
const key = 'junqi-v1'
function load() {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as {
      settings: typeof defaults
      rec: RecordGame
      setup: boolean
    } | null
  } catch {
    return null
  }
}
const saved = load()
const prefs = saved?.settings ?? defaults
let rec: RecordGame = saved?.rec ?? {
  config: { mode: 'flip', local: false, level: 1 },
  start: create('flip'),
  moves: [],
}
let setup = saved?.setup ?? false
let states: Game[] = [],
  g: Game,
  sel = -1,
  hint: Move | undefined,
  replay = -1,
  task: { worker?: Worker } | undefined,
  thinking = false
let draft = { ...rec.config },
  dialog = '',
  timer = 0,
  auto = 0
function restore() {
  states = [rec.start]
  g = rec.start
  for (const [i, m] of rec.moves.entries()) {
    g =
      g.mode === 'flip' && i < (rec.legacyPlies ?? 0)
        ? replayOldFlip(g, m, i + 1 < rec.moves.length)
        : play(g, m)
    states.push(g)
  }
  if (rec.resigned) g = { ...g, result: g.turn === 0 ? 1 : 0, reason: '认输' }
}
rec.legacyPlies ??= rec.moves.length
restore()
function store() {
  try {
    localStorage.setItem(key, JSON.stringify({ rec, settings: prefs, setup }))
  } catch {
    notify('当前设备无法自动保存')
  }
}
function notify(msg = '') {
  clearTimeout(timer)
  $('#notice').textContent = msg
  if (msg) timer = window.setTimeout(() => notify(), 3800)
}
let audio: AudioContext | undefined
function sound(f = 470) {
  if (!prefs.sound) return
  try {
    audio ??= new AudioContext()
    void audio.resume()
    const o = audio.createOscillator(),
      v = audio.createGain(),
      t = audio.currentTime
    o.type = 'triangle'
    o.frequency.value = f
    o.frequency.exponentialRampToValueAtTime(f / 3, t + 0.07)
    o.connect(v)
    v.connect(audio.destination)
    v.gain.setValueAtTime(0.22, t)
    v.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
    o.start()
    o.stop(t + 0.13)
  } catch {}
}
const pos = (i: number) => 'ABCDE'[i % 5] + (Math.floor(i / 5) + 1)
const side = ['红方', '蓝方']
const hidden = (p: Piece) => g.mode === 'hidden' && p.side === 1 && !p.revealed
function label(p: Piece) {
  return p.down ? '暗子' : hidden(p) ? '蓝方暗子' : side[p.side] + names[p.rank]
}
function describe(i: number) {
  const { from, to } = rec.moves[i],
    a = states[i].board[from]!,
    b = states[i].board[to],
    end = states[i + 1].board[to]
  if (from === to) return '翻开 ' + pos(to) + '　' + label(end!)
  const who = hidden(a) ? '暗子' : names[a.rank]
  return (
    who +
    ' ' +
    pos(from) +
    ' → ' +
    pos(to) +
    (b ? (!end ? '　同归于尽' : end.side === a.side ? '　胜' : '　负') : '')
  )
}
$('#terrain').innerHTML = terrain()
const cells = Array.from({ length: 60 }, (_, i) => {
  const cell = document.createElement('button')
  cell.dataset.key = 'cell' + i
  $('#cells').append(cell)
  return cell
})
const current = () => (replay < 0 ? g : states[replay])
const human = () => rec.config.local || g.turn === 0
function board() {
  const game = current()
  const flip = rec.config.local && prefs.rotate && game.turn === 1 && replay < 0
  $('#terrain').classList.toggle('rotated', flip)
  const last = rec.moves[game.ply - 1]
  const targets = setup
    ? cells.map((_, i) => i).filter((i) => canSwap(game, sel, i))
    : legal(game)
        .filter((m) => m.from === sel)
        .map((m) => m.to)
  cells.forEach((el, i) => {
    const j = flip ? 59 - i : i,
      p = game.board[i],
      down = p && (p.down || hidden(p)),
      target = targets.includes(i)
    el.style.left = x(j) / 5.4 + '%'
    el.style.top = y(j) / 7.8 + '%'
    el.className = [
      'cell',
      i === sel ? 'selected' : '',
      target ? 'target' : '',
      hint && (hint.to === i || hint.from === i) ? 'hint' : '',
      last && (last.to === i || last.from === i) ? 'last' : '',
    ].join(' ')
    el.setAttribute(
      'aria-label',
      pos(i) + ' ' + (p ? label(p) : camps.includes(i) ? '行营' : bases.includes(i) ? '大本营' : '空位'),
    )
    const html = p
      ? `<div class="tile ${down ? 'back' : 'face'} ${!p.down ? 's' + p.side : ''}">${down ? back : names[p.rank]}</div>`
      : ''
    if (el.dataset.html !== html) {
      el.innerHTML = html
      el.dataset.html = html
    }
  })
}
const tabs = (active: Mode) =>
  '<div class="tabs">' +
  (Object.keys(modes) as Mode[])
    .map((m) => btn(m, modes[m], undefined, m === active ? 'active' : ''))
    .join('') +
  '</div>'
const result = () => (g.result === 'draw' ? '和棋' : side[g.result!] + '获胜')
function render() {
  document.body.classList.toggle('classic', prefs.classic)
  $('#tools').innerHTML =
    `<div class="theme">${btn('modern', '清简', Sun, !prefs.classic ? 'active' : '')}${btn('classic', '典藏', Layers, prefs.classic ? 'active' : '')}</div><i></i>${btn('rules', '玩法说明', BookOpen, 'rules')}${btn('sound', prefs.sound ? '关闭音效' : '开启音效', prefs.sound ? Volume2 : VolumeX, '', false, true)}${btn('settings', '设置', Settings, '', false, true)}`
  board()
  const { local, level } = rec.config,
    game = current(),
    past = replay >= 0,
    over = g.result !== null
  const player = (s: number) =>
    `<div class="player s${s}"><div class="avatar ${s && local ? 'blue' : ''} ${game.turn === s && !over ? 'live' : ''}">${avatar(!!s && !local)}<b>${side[s][0]}</b></div><strong>${local ? side[s] + '玩家' : s ? '电脑' : '我方'}</strong></div>`
  const status = past
    ? '棋局回放'
    : over
      ? result()
      : setup
        ? '调整布阵'
        : local
          ? '轮到' + side[g.turn]
          : thinking
            ? '分析中…'
            : g.turn
              ? '电脑思考中…'
              : '轮到你了'
  const undo = btn('undo', '悔棋', Undo2, '', !g.ply || over)
  const ops = past
    ? `${btn('prev', '上一步', ChevronLeft, '', !replay, true)}${btn('auto', auto ? '暂停' : '播放', auto ? Pause : Play, '', false, true)}${btn('next', '下一步', ChevronRight, '', replay === rec.moves.length, true)}${btn('end', '退出回放')}`
    : setup
      ? `${btn('shuffle', '随机布阵', Shuffle)}${btn('start', '开始对局', Swords, 'green')}`
      : over
        ? btn('replay', '回放棋局', History, '', !g.ply) + btn('again', '再来一局', RotateCw)
        : `${undo}${btn('hint', '提示', Lightbulb, '', !human() || thinking)}${btn('resign', '认输', Flag, '', !human())}`
  $('#panel').innerHTML =
    `${tabs(g.mode)}<div class="match"><div class="sub"><strong>${icon(Swords)}${local ? '面对面对弈' : '人机对弈'}</strong>${local ? btn('rotate', '换手旋转' + (prefs.rotate ? '开' : '关')) : `<button data-key="level">${levels[level]}${icon(ChevronDown)}</button>`}</div>
 <div class="duel">${player(0)}<em>VS</em>${player(1)}</div>
 <div class="status"><strong><i class="s${typeof game.result === 'number' ? game.result : game.turn}"></i>${status}</strong><small class="recent">${!past && game.ply ? describe(game.ply - 1).replace('　', ' ') : ''}</small><span>${past ? replay + ' / ' + rec.moves.length + ' 手' : '第 ' + (Math.floor(game.ply / 2) + 1) + ' 回合'}</span></div>
 <div class="ops">${ops}</div></div>`
  const logs = rec.moves
    .slice(0, game.ply)
    .map((_, i) => `<div><small>${i + 1}</small><i class="s${i % 2}"></i>${describe(i)}</div>`)
    .reverse()
    .join('')
  $('#log').innerHTML =
    `<div class="journal"><div class="sub"><strong>${icon(History)}行棋记录</strong><div>${btn('history', '回放与记录', Play, '', !game.ply, true)}${btn('stats', '战损统计', List, '', false, true)}</div></div><div class="entries">${logs || '<div><i class="s0"></i>' + (setup ? '选择两枚己方棋子交换位置' : game.mode === 'flip' ? '红方先手，请翻开一枚棋子' : '红方先手，请选择棋子') + '</div>'}</div></div>
 <div class="actions">${btn('new', '新对局', Plus, 'green')}${btn('history', '对局详情', History, 'mobile', false, true)}</div>`
}
function cancel() {
  task?.worker?.terminate()
  task = undefined
  thinking = false
  hint = undefined
  sel = -1
  notify()
}
function compute(isHint = false) {
  if (task || setup || g.result !== null || replay >= 0 || (!isHint && human())) return
  thinking = isHint
  render()
  const job: { worker?: Worker } = {}
  task = job
  const view = mask(g)
  const level = isHint ? Math.max(2, rec.config.level) : rec.config.level
  const then = Date.now()
  const finish = (data: Suggestion) => {
    setTimeout(
      () => {
        if (task !== job) return
        cancel()
        if (isHint) {
          hint = data.move
          sel = hint.from === hint.to ? -1 : hint.from
          render()
          notify(
            (sel < 0 ? '翻开 ' + pos(hint.to) : pos(sel) + ' → ' + pos(hint.to)) + ' · ' + data.reason,
          )
        } else apply(data.move)
      },
      Math.max(0, (isHint ? 0 : 620) - (Date.now() - then)),
    )
  }
  // Some Android WebViews cannot start a module worker. Still choose
  // tactically instead of blindly playing the first square in board order.
  function fallback() {
    if (task !== job) return
    job.worker?.terminate()
    notify('设备暂不支持后台计算，使用快速分析')
    finish(suggest(view, Math.min(level, 1)))
  }
  try {
    const w = (job.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    w.onmessage = ({ data }: { data: Suggestion }) => finish(data)
    w.onerror = fallback
    w.postMessage({ view, level })
  } catch {
    fallback()
  }
}
function apply(m: Move) {
  const { from, to } = m,
    flip = from === to
  const prev = cells[from].getBoundingClientRect(),
    capture = !flip && g.board[to]
  g = play(g, m)
  states.push(g)
  rec.legacyPlies = Math.min(rec.legacyPlies ?? 0, rec.moves.length)
  rec.moves.push(m)
  sel = -1
  hint = undefined
  store()
  render()
  const el = cells[to].firstElementChild,
    rect = cells[to].getBoundingClientRect()
  if (el && prefs.motion && !(rec.config.local && prefs.rotate)) {
    el.animate(
      flip
        ? [{ transform: 'rotateY(88deg)' }, { transform: 'rotateY(0)' }]
        : [
            { transform: 'translate(' + (prev.x - rect.x) + 'px,' + (prev.y - rect.y) + 'px)' },
            { transform: 'translate(0,0)' },
          ],
      { duration: 200, easing: 'ease-out' },
    )
  }
  sound(capture ? 240 : flip ? 770 : 480)
  if (g.result !== null) modal('over')
  else compute()
}
function clickCell(i: number) {
  if (replay >= 0 || !human() || g.result !== null) return
  if (thinking) {
    cancel()
    render()
  }
  hint = undefined
  notify()
  const p = g.board[i]
  if (sel === i) {
    sel = -1
    board()
    return
  }
  if (setup) {
    if (!p || (!rec.config.local && p.side)) return notify('请选择己方棋子')
    if (sel >= 0 && canSwap(g, sel, i)) {
      const b = g.board
      ;[b[i], b[sel]] = [
        { ...b[sel]!, id: i },
        { ...p, id: sel },
      ]
      sel = -1
      store()
      sound()
    } else {
      if (sel >= 0) notify('无法交换，请检查布阵规则')
      sel = i
    }
  } else {
    const moves = legal(g),
      m = moves.find((m) => m.to === i && (m.from === sel || m.from === i))
    if (m) return apply(m)
    if (moves.some((m) => m.from === i)) {
      sel = i
      sound(590)
    } else {
      const selected = g.board[sel]
      if (
        p &&
        selected &&
        g.mode === 'flip' &&
        p.side !== g.turn &&
        !p.down &&
        outmatched(selected, p)
      ) {
        board()
        return notify('翻棋不能用低阶子攻击高阶子')
      }
      sel = -1
      notify(!p ? '请先选中己方棋子' : p.side !== g.turn ? '请用己方棋子攻击' : '这枚棋子暂时无法移动')
    }
  }
  render()
}
function clearance(game: Game, side: Side) {
  const mines = minesLeft(game, side === 0 ? 1 : 0)
  const engineers = counts[1] - game.captured[side][1],
    bombs = counts[10] - game.captured[side][10]
  if (!mines) return '<p>敌雷已清，工兵至司令均可夺旗。</p>'
  return (
    '<p>敌方余雷 ' +
    mines +
    ' · 己方工兵 ' +
    engineers +
    ' · 炸弹 ' +
    bombs +
    (engineers ? '' : bombs >= mines ? '。仍能用炸弹排雷。' : '。排雷能力不足，可争取困住对手。') +
    '</p>'
  )
}
function modal(id: string) {
  dialog = id
  $('#shade').hidden = !id
  if (!id) {
    compute()
    return
  }
  if (auto) {
    stop()
    render()
  }
  const options = (labels: string[], active: number, prefix: string) =>
    '<div class="tabs">' +
    labels
      .map((s, i) =>
        btn(
          prefix + i,
          s,
          undefined,
          i === active ? 'active' : '',
          i === 1 && prefix === 'local' && draft.mode === 'hidden',
        ),
      )
      .join('') +
    '</div>'
  const diff = (c: Config) => options(levels, c.level, 'diff')
  const titles: Record<string, string> = {
    new: '新对局',
    settings: '设置',
    rules: '玩法说明',
    resign: '确认认输？',
    over: result(),
    history: '行棋记录',
    level: '电脑难度',
    stats: '战损统计',
  }
  const toggle = (k: keyof typeof prefs, name: string) =>
    `<button class="toggle" data-key="${k}">${name}<b>${prefs[k] ? '已开启' : '已关闭'}</b></button>`
  const rules = `<h4>翻棋</h4><p>首翻定色，先手统一显示为红方。每手翻开一枚暗子或走一步。暗子不可攻击或穿过，大本营可进出。小子不能攻击更高军阶，但可以与炸弹同归于尽。清掉敌方三颗地雷后，工兵至司令均可夺旗。</p><p>工兵排雷后存活，每枚炸弹只能排一雷。工兵全灭不直接判负。若炸弹不足以清掉余雷，仍可通过让对方无棋可走获胜，或争取和棋。</p>
 <h4>全明棋 · 布阵暗棋</h4><p>全明棋公开双方军阶，布阵暗棋隐藏敌方身份，由系统裁定胜负，司令阵亡后亮旗。军旗置于大本营，地雷限后两排，炸弹禁放第一排。进入大本营后不能再走。可以直接夺旗或炸旗，普通军官触雷阵亡。</p>
 <h4>走棋与交战</h4><p>公路沿线走一步，铁路沿直线走任意距离，工兵可沿铁路转弯。不可越子，行营中的棋子受保护。点击棋子查看落点。军旗与地雷不可动。</p><p>司令 ＞ 军长 ＞ 师长 ＞ 旅长 ＞ 团长 ＞ 营长 ＞ 连长 ＞ 排长 ＞ 工兵。同级同归于尽，工兵排雷后存活。炸弹与目标同归于尽。</p>
 <h4>胜负与回放</h4><p>夺旗或使对方无棋可走即获胜。三次重复局面或连续 100 手无交战、无翻棋判和。悔棋保留原布局，已知信息无法撤回。坐标从左到右 A–E，从上到下 1–12，以红方视角为准。</p>`
  let html = ''
  switch (id) {
    case 'rules':
      html = rules
      break
    case 'new':
      html =
        '<h4>玩法</h4>' +
        tabs(draft.mode) +
        '<h4>对战方式</h4>' +
        options(['人机对弈', '面对面'], +draft.local, 'local') +
        (draft.mode === 'hidden' ? '<p>隐藏对方军阶，仅支持人机对弈。</p>' : '') +
        (draft.local ? '' : '<h4>电脑难度</h4>' + diff(draft)) +
        (g.ply ? '<p>开始后将替换当前棋局和记录。</p>' : '') +
        btn('confirm', draft.mode === 'flip' ? '开始对局' : '进入布阵', Swords, 'green wide')
      break
    case 'level':
      html = diff(rec.config)
      break
    case 'settings':
      html =
        toggle('sound', '落子音效') +
        toggle('motion', '棋子动画') +
        toggle('rotate', '面对面换手旋转') +
        '<p>对局自动保存在本机。清除应用数据会删除记录。</p>'
      break
    case 'resign':
      html = '<p>' + side[g.turn] + '将结束本局。</p>' + btn('giveup', '确认认输', Flag, 'wide green')
      break
    case 'over':
      html =
        '<p>' +
        g.reason +
        ' · 共 ' +
        g.ply +
        ' 手</p>' +
        btn('again', '再来一局', RotateCw, 'wide green') +
        btn('close', '查看棋盘', undefined, 'wide')
      break
    case 'history':
      html =
        $('.entries').outerHTML +
        btn('stats', '战损统计', List, 'wide') +
        btn('replay', '回放棋局', History, 'wide green', !g.ply)
      break
    case 'stats':
      html =
        side
          .map(
            (s, i) =>
              '<h4>' +
              s +
              '损失</h4><p>' +
              (i && g.mode === 'hidden'
                ? '敌方损失军阶保密'
                : current()
                    .captured[i].map((n, r) => (n ? names[r] + ' × ' + n : ''))
                    .filter(Boolean)
                    .join('　') || '暂无损失') +
              '</p>' +
              (current().mode === 'flip' ? clearance(current(), i as Side) : ''),
          )
          .join('') + btn('history', '行棋记录', History, 'wide')
      break
  }
  $('article').innerHTML =
    '<div class="sub"><strong>' +
    titles[id] +
    '</strong>' +
    btn('close', '关闭', X, '', false, true) +
    '</div>' +
    html
  $('article').scrollTop = 0
}
function start() {
  cancel()
  stop()
  replay = -1
  rec = { config: { ...draft }, start: create(draft.mode), moves: [] }
  setup = draft.mode !== 'flip'
  restore()
  store()
  modal('')
  render()
}
function stop() {
  clearInterval(auto)
  auto = 0
}
function step(d: number) {
  replay = Math.max(0, Math.min(replay + d, rec.moves.length))
  if (replay === rec.moves.length) stop()
  render()
}
function dispatch(k: string) {
  if (k.startsWith('cell')) return clickCell(+k.slice(4))
  if (k in modes || k === 'new') {
    if (dialog !== 'new') draft = { ...rec.config }
    if (k in modes) draft.mode = k as Mode
    if (draft.mode === 'hidden') draft.local = false
    return modal('new')
  }
  if (k.startsWith('local')) {
    draft.local = k === 'local1'
    return modal('new')
  }
  if (k.startsWith('diff')) {
    if (dialog === 'level') {
      rec.config.level = +k.slice(4)
      cancel()
      store()
      modal('')
      return render()
    }
    draft.level = +k.slice(4)
    return modal('new')
  }
  switch (k) {
    case 'modern':
    case 'classic':
      prefs.classic = k === 'classic'
      break
    case 'motion':
    case 'sound':
    case 'rotate':
      prefs[k] = !prefs[k]
      sound()
      if (dialog) modal(dialog)
      break
    case 'confirm':
      return start()
    case 'again':
      draft = { ...rec.config }
      return start()
    case 'start':
      sel = -1
      setup = false
      break
    case 'shuffle': {
      const fresh = create(g.mode)
      fresh.board.forEach((p, i) => {
        if (p && (rec.config.local || !p.side)) g.board[i] = p
      })
      sel = -1
      break
    }
    case 'close':
      return modal('')
    case 'giveup':
      cancel()
      rec.resigned = true
      restore()
      modal('over')
      break
    case 'undo':
      cancel()
      rec.moves.pop()
      if (!rec.config.local && rec.moves.length % 2) rec.moves.pop()
      restore()
      break
    case 'hint':
      cancel()
      return compute(true)
    case 'replay':
      cancel()
      replay = 0
      modal('')
      break
    case 'prev':
      stop()
      return step(-1)
    case 'next':
      stop()
      return step(1)
    case 'auto':
      if (auto) stop()
      else {
        if (replay === rec.moves.length) replay = 0
        auto = window.setInterval(() => step(1), 900)
      }
      break
    case 'end':
      stop()
      replay = -1
      compute()
      break
    default:
      return modal(k)
  }
  store()
  render()
}
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement
  if (t === $('#shade')) return modal('')
  const k = t.closest('button')?.dataset.key
  if (k && (!dialog || t.closest('article'))) dispatch(k)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (dialog) modal('')
    else if (replay >= 0) dispatch('end')
    else {
      sel = -1
      hint = undefined
      board()
    }
  }
})
new ResizeObserver(([{ contentRect }]) =>
  $('#frame').style.setProperty('--u', contentRect.width / 540 + 'px'),
).observe($('#frame'))
render()
compute()
