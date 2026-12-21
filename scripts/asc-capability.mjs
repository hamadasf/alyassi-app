// Turns on «Sign in with Apple» for the app's identifier in the Apple Developer account, with the App Store Connect
// API key the iPhone build already uses (nothing to click on the website). Run before signing; safe to run every time.
import { createSign, createPrivateKey } from 'node:crypto';
const { KID, ISS, P8 } = process.env, BUNDLE = 'com.omaralyassi.realestate', CAP = 'APPLE_ID_AUTH';
const b64u = (b) => Buffer.from(b).toString('base64url');
function jwt() {
  const h = b64u(JSON.stringify({ alg: 'ES256', kid: KID, typ: 'JWT' })), now = Math.floor(Date.now() / 1000);
  const p = b64u(JSON.stringify({ iss: ISS, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }));
  const s = createSign('SHA256').update(`${h}.${p}`).sign({ key: createPrivateKey(P8), dsaEncoding: 'ieee-p1363' });
  return `${h}.${p}.${b64u(s)}`;
}
const api = async (path, opt = {}) => {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + path, { ...opt, headers: { Authorization: 'Bearer ' + jwt(), 'Content-Type': 'application/json' } });
  const t = await r.text(); if (!r.ok) throw new Error(`${r.status} ${path}: ${t.slice(0, 400)}`); return t ? JSON.parse(t) : {};
};
const ids = await api(`bundleIds?filter[identifier]=${BUNDLE}&limit=5`);
const b = (ids.data || []).find((x) => x.attributes.identifier === BUNDLE);
if (!b) { console.log(`::warning::App identifier ${BUNDLE} not found`); process.exit(0); }
const caps = await api(`bundleIds/${b.id}/bundleIdCapabilities`);
if ((caps.data || []).some((c) => c.attributes.capabilityType === CAP)) { console.log('Sign in with Apple: already on'); process.exit(0); }
await api('bundleIdCapabilities', { method: 'POST', body: JSON.stringify({ data: { type: 'bundleIdCapabilities',
  attributes: { capabilityType: CAP, settings: [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT' }] }] },
  relationships: { bundleId: { data: { type: 'bundleIds', id: b.id } } } } }) });
console.log('Sign in with Apple: turned on');
