// Each enquiry about a land (WhatsApp or a call) goes to the next sales line in turn — the website counts: the 1st enquiry
// the 1st number, the 2nd the 2nd, the 3rd the 3rd, then from the start — so the chances are shared equally among the staff,
// even when the same person comes back. The next line is fetched ahead, since a call must leave at once on the tap.
import { api } from './owner.js';

const KEY = 'oay:line3';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || ''; } catch { return ''; } };
let asking = null;
/** the line the next enquiry goes to, as 05XXXXXXXX ('' until known) */
export const lineNum = () => read();
/** fetch the next line in turn (after each use, and at start) */
export function ensureLine(fresh = false) {
  if ((!fresh && read()) || asking) return asking || Promise.resolve();
  asking = api('line').then((j) => { if (j && j.line) try { localStorage.setItem(KEY, JSON.stringify(j.line)); } catch { /* full */ } })
    .catch(() => {}).finally(() => { asking = null; });
  return asking;
}
/** this enquiry took the line: the next one gets the next line */
export function useLine() { try { localStorage.removeItem(KEY); } catch { /* */ } ensureLine(true); }
const intl = (n) => '971' + String(n).replace(/\D/g, '').replace(/^0/, '');
/** a call / WhatsApp link to the company's own numbers → the current sales line (other numbers: as they are) */
export function routeHref(href, company) {
  const n = lineNum(); if (!n) return href;
  const d = intl(n);
  if (/^tel:/.test(href) && company.some((c) => href.replace(/\D/g, '').endsWith(c.slice(-9)))) return 'tel:+' + d;
  const m = /wa\.me\/(\d+)/.exec(href);
  if (m && company.some((c) => m[1].endsWith(c.slice(-9)))) return href.replace(/wa\.me\/\d+/, 'wa.me/' + d);
  return href;
}
