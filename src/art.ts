import { roads, rails, camps, bases } from './game'
export const x = (i: number) => 58 + (i % 5) * 106
export const y = (i: number) => 44 + Math.floor(i / 5) * 58 + (i >= 30 ? 54 : 0)
const star = '<path d="M0-13 3.7-4.6 12.6-4 5.9 2.3 7.8 11 0 6.5-7.8 11-5.9 2.3-12.6-4-3.7-4.6Z"/>'
export const back = `<svg aria-hidden="true" viewBox="-36 -15 72 30" fill="currentColor">${star}<path id="wing" d="M-33-6h16l4 4h-17zm4 6h18l-1 3h-14zm5 5h12l-1 3h-8zM33-6H17l-4 4h17zm-4 6H11l1 3h14zm-5 5H12l1 3h8z"/></svg>`
function landscape() {
  let seed = 234
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let art = '<circle cx="312" cy="376" r="15" fill="#d97850"/>'
  for (let k = 0; k < 4; k++) {
    let d = 'M11 420'
    for (let j = 11; j < 534; j += 3) {
      const h =
        380 +
        k * 11 +
        Math.sin(j * 0.031 + k * 2) * 9 +
        Math.sin(j * 0.07 + k) * 3 +
        Math.sin(j * 0.12) * 1.5 +
        rand() * 4 -
        12 * Math.cos(j * 0.012)
      d += 'L' + j + ' ' + h.toFixed(1)
    }
    art += '<path fill="' + ['#ced2bb', '#acbfa8', '#83a290', '#527f72'][k] + '" d="' + d + 'V420Z"/>'
  }
  return (
    art +
    '<path d="M205 376q5-2 8 2q2-5 8-6m6-4q3 0 5 2q1-4 6-4m-50 5q3-1 5 2q2-4 5-3" fill="none" stroke="#415e52" stroke-width="1.6"/>'
  )
}
export function terrain() {
  const lines = (pairs: number[][]) => pairs.map(([a, b]) => `M${x(a)} ${y(a)}L${x(b)} ${y(b)}`).join('')
  return `<svg width="100%" height="100%" viewBox="0 0 540 780" aria-hidden="true">
 <defs><clipPath id="valley"><rect x="11" y="361" width="518" height="58"/></clipPath></defs>
 <rect x="11" y="11" width="518" height="758" rx="8" fill="none" stroke="#a597714f" stroke-width="2"/>
 <g clip-path="url(#valley)">${landscape()}</g>
 <path d="${lines(roads)}" stroke="#88896f" stroke-width="2.4"/>
 <path d="${lines(rails)}" stroke="#4f594c" stroke-width="9"/>
 <path d="${lines(rails)}" stroke="#fff6db" stroke-width="4.5" stroke-dasharray="6 5"/>
 ${Array.from(
   { length: 60 },
   (_, i) =>
     `<g transform="translate(${x(i)} ${y(i)})">${
       camps.includes(i)
         ? `
 <circle r="21.5" fill="#f4f1db" stroke="#79876a" stroke-width="2.3"/>
 <circle r="17.7" fill="#dfe4c9" stroke="#9ba589"/>
 <path fill="#778a65" d="M-12 8-2-6-5-10h3l2 2 2-2h3L2-6 12 8H3L0 1-3 8Z"/>`
         : `
 <rect x="-36" y="-19" width="72" height="38" rx="6" stroke="#aa9e79" stroke-width="2" fill="#f6efd8"/>
 ${bases.includes(i) ? '<path d="M-8 12V-11Q-4-14 2-11T11-11V2Q6 5 1 2T-8 2" stroke="#998554" stroke-width="2.5" fill="#b6a373"/>' : ''}`
     }</g>`,
 ).join('')}</svg>`
}
export function avatar(robot: boolean) {
  return `<svg viewBox="0 0 80 80" aria-hidden="true"><defs><clipPath id="c${+robot}"><circle cx="40" cy="40" r="40"/></clipPath></defs>
 <g clip-path="url(#c${+robot})"><rect width="80" height="80" fill="${robot ? '#dce9fb' : '#fae1d5'}"/>
 ${
   robot
     ? `<path d="M9 84Q10 57 40 57T71 84" fill="#416bad"/><path d="M40 24V11" stroke="#254678" stroke-width="4"/><circle cx="40" cy="12" r="5" fill="#4472bf"/>
 <rect x="9" y="34" width="62" height="19" rx="6" fill="#254678"/><rect x="15" y="20" width="50" height="43" rx="14" fill="#759ce0"/><rect x="15" y="20" width="50" height="38" rx="14" fill="#f4faff"/>
 <rect x="20" y="28" width="40" height="23" rx="10" fill="#203960"/><path stroke="#81f5f1" d="M31 37v5m18-5v5" stroke-width="5" stroke-linecap="round"/><g transform="translate(40 72) scale(.4)" fill="white">${star}</g>`
     : `
 <path d="M5 82Q8 61 40 58T75 82" fill="#943530"/><path d="M31 56v9l9 10 9-10V56" fill="#f2b38a"/><path d="M19 29h42v16Q40 68 19 45Z" fill="#4e342b"/>
 <rect x="17" y="39" width="46" height="12" rx="6" fill="#edad81"/><path d="M23 30h34v15q0 14-17 17-17-3-17-17" fill="#ffcf9f"/>
 <path d="M32 43v3m16-3v3" stroke="#51342c" stroke-linecap="round" stroke-width="3.6"/><path d="M36 53q4 3 8 0" stroke="#a56146" fill="none" stroke-width="2"/>
 <path d="M18 32 10 21Q40-1 70 21L62 32Z" fill="#c34636"/><path d="M18 31h44q-4 9-22 8t-22-8" fill="#56352d"/><path d="M18 30h44" stroke="#f4b356" stroke-width="3"/>
 <g transform="translate(40 20) scale(.54)" fill="#ffe197">${star}</g><path d="M13 68l14-6m26 0 14 6" stroke="#f9c861" stroke-width="4"/><path d="M30 60 40 75 25 66m25-6L40 75l15-9" fill="#da5541"/>`
 }
 </g></svg>`
}
