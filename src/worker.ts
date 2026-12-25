import { suggest } from './ai'
import type { Game } from './game'

self.onmessage = ({ data }: MessageEvent<{ view: Game; level: number }>) => {
  self.postMessage(suggest(data.view, data.level))
}
