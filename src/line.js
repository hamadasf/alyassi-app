// Each enquiry (WhatsApp or a call to the company) goes to the next sales line in turn, so the chances are shared equally.
// The website gives every phone its place in the turn once; from there this phone moves on by itself, at once and also with no
// connection: two enquiries in a row never go to the same employee.
import { api } from './owner.js';

const KEY = 'oay:line4', DEF = ['0564090004', '0564080004', '0568080655'];
let S = null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* full */ } };
function state() {
  if (S) return S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || !Array.isArray(S.lines) || !S.lines.length) S = { lines: DEF, i: Math.floor(Math.random() * DEF.length), t: 0 };   // until the website answers
  return S;
}
/** the line the next enquiry goes to, as 05XXXXXXXX */
export const lineNum = () => { const s = state(); return s.lines[s.i % s.lines.length]; };
let asking = null;
/** the place in the turn (first time), and once a day the list of lines, from the website */
export function ensureLine() {
  const s = state(); if (asking || Date.now() - s.t < 864e5) return asking || Promise.resolve();
  asking = api('line').then((j) => {
    if (!j || !Array.isArray(j.lines) || !j.lines.length) return;
    const first = !s.t, now = lineNum(); s.lines = j.lines.map(String);
    s.i = Math.max(0, s.lines.indexOf(first ? String(j.line) : now)); s.t = Date.now(); save();
  }).catch(() => {}).finally(() => { asking = null; });
  return asking;
}
/** this enquiry took the line: the next one gets the next line */
export function useLine() { const s = state(); s.i = (s.i + 1) % s.lines.length; save(); }
const intl = (n) => '971' + String(n).replace(/\D/g, '').replace(/^0/, '');
/** a call / WhatsApp link to the company's own numbers → the current sales line; '' when the link is to someone else */
export function routeHref(href, company) {
  const d = intl(lineNum());
  if (/^tel:/.test(href)) return company.some((c) => href.replace(/\D/g, '').endsWith(c.slice(-9))) ? 'tel:+' + d : '';
  const m = /wa\.me\/(\d+)/.exec(href);
  return m && company.some((c) => m[1].endsWith(c.slice(-9))) ? href.replace(/wa\.me\/\d+/, 'wa.me/' + d) : '';
}
