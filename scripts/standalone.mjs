// Also offer a portable single HTML copy that works without an HTTP server.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
const read = (name) => readFileSync('dist/' + name, 'utf8')
const asset = (prefix) => 'assets/' + readdirSync('dist/assets').find((n) => n.startsWith(prefix))
const svg = (name) => 'data:image/svg+xml;base64,' + Buffer.from(read(name)).toString('base64')
const css = read('assets/' + readdirSync('dist/assets').find((n) => n.endsWith('.css'))).replace(
  /\.\/lines-[\w-]+\.svg/,
  (s) => svg('assets/' + s.slice(2)),
)
const worker = JSON.stringify(read(asset('worker-')))
const js = read('assets/' + readdirSync('dist/assets').find((n) => /^index-.*\.js$/.test(n))).replace(
  /new Worker\(new URL\(.*?import\.meta\.url\),\{type:/,
  () => 'new Worker(URL.createObjectURL(new Blob([' + worker + '],{type:"text/javascript"})),{type:',
)
if (!js.includes('new Blob(') || js.includes('import.meta.url')) throw Error('Check worker bundling')
const html = read('index.html')
  .replaceAll('./badge.svg', svg('badge.svg'))
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module">' + js + '</script>')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace('</body>', () => '<!-- ' + read('Lucide-LICENSE.txt') + ' --></body>')
mkdirSync('target', { recursive: true })
writeFileSync('target/Junqi.html', html)
