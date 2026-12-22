// A visitor asking about a land is given one of the sales lines, in turn (the website counts): the 1st visitor the 1st
// number, the 2nd the 2nd, the 3rd the 3rd, then from the start — the chances shared equally among the staff. The same
// visitor keeps his line, so his later calls reach the same person. The office team itself is not given a line.
import { api, session } from './owner.js';

const KEY = 'oay:line2', KEEP = 30 * 864e5;
const team = () => { const u = session.user(); return !!(u && (u.admin || (u.staff && u.staff.length))); };
const read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && x.n && Date.now() - x.t < KEEP ? x.n : ''; } catch { return ''; } };
let asking = null;
/** the visitor's line, as 05XXXXXXXX ('' until known, and for the office team) */
export const lineNum = () => (team() ? '' : read());
export function ensureLine() {
  if (team() || read() || asking) return asking || Promise.resolve();
  asking = api('line').then((j) => { if (j && j.line) try { localStorage.setItem(KEY, JSON.stringify({ n: j.line, t: Date.now() })); } catch { /* full */ } })
    .catch(() => {}).finally(() => { asking = null; });
  return asking;
}
const intl = (n) => '971' + String(n).replace(/\D/g, '').replace(/^0/, '');
/** a call / WhatsApp link to the company's own numbers → the visitor's line (other numbers: as they are) */
export function routeHref(href, company) {
  const n = lineNum(); if (!n) return href;
  const d = intl(n);
  if (/^tel:/.test(href) && company.some((c) => href.replace(/\D/g, '').endsWith(c.slice(-9)))) return 'tel:+' + d;
  const m = /wa\.me\/(\d+)/.exec(href);
  if (m && company.some((c) => m[1].endsWith(c.slice(-9)))) return href.replace(/wa\.me\/\d+/, 'wa.me/' + d);
  return href;
}
