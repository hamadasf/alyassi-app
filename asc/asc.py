"""App Store Connect API helper for the App Review resubmission.
Prints only non-secret facts: states, versions, ids, which fields are set (never their values)."""
import os, sys, json, time, hashlib, subprocess, pathlib
import jwt, requests

BUNDLE = 'com.omaralyassi.realestate'
API = 'https://api.appstoreconnect.apple.com'
KID, ISS, P8 = os.environ['KID'], os.environ['ISS'], os.environ['P8']
OUT = pathlib.Path('out')
EDITABLE = {'PREPARE_FOR_SUBMISSION', 'REJECTED', 'METADATA_REJECTED', 'DEVELOPER_REJECTED',
            'INVALID_BINARY', 'WAITING_FOR_REVIEW'}

def token():
    now = int(time.time())
    return jwt.encode({'iss': ISS, 'iat': now, 'exp': now + 1000, 'aud': 'appstoreconnect-v1'},
                      P8.strip() + '\n', algorithm='ES256', headers={'kid': KID, 'typ': 'JWT'})

def api(method, path, body=None, params=None, ok=(200, 201, 204)):
    r = requests.request(method, path if path.startswith('http') else API + path, params=params,
                         headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'},
                         data=json.dumps(body) if body is not None else None, timeout=60)
    if r.status_code not in ok:
        errs = []
        try:
            errs = [(e.get('code'), e.get('title'), e.get('detail')) for e in r.json().get('errors', [])]
            for e in r.json().get('errors', []):
                for k, lst in ((e.get('meta') or {}).get('associatedErrors') or {}).items():
                    for ae in lst:
                        print('   associated:', k.split('/')[-2:] if '/' in k else k, ae.get('code'), '|', ae.get('detail'))
        except Exception:
            pass
        print(f'!! {method} {path.split("?")[0]} -> {r.status_code} {errs}')
        return None
    return r.json() if r.content else {}

def find_app():
    d = api('GET', '/v1/apps', params={'filter[bundleId]': BUNDLE})
    app = d['data'][0]
    print('app:', app['id'], app['attributes'].get('name'))
    return app['id']

def versions(app):
    d = api('GET', f'/v1/apps/{app}/appStoreVersions',
            params={'filter[platform]': 'IOS', 'limit': 10})
    vs = d['data']
    for v in vs:
        a = v['attributes']
        print('version:', v['id'], a.get('versionString'), a.get('appStoreState'), a.get('appVersionState'), a.get('createdDate'))
    return vs

def editable_version(vs):
    for v in vs:
        a = v['attributes']
        if a.get('appVersionState') in EDITABLE or a.get('appStoreState') in EDITABLE:
            return v
    return None

def review_detail(vid):
    d = api('GET', f'/v1/appStoreVersions/{vid}/appStoreReviewDetail', ok=(200,))
    if not d or not d.get('data'):
        print('review detail: none')
        return None
    rd = d['data']
    a = rd['attributes']
    print('review detail:', rd['id'], {k: (bool(v) if k != 'demoAccountRequired' else v) for k, v in a.items()})
    att = api('GET', f'/v1/appStoreReviewDetails/{rd["id"]}/appStoreReviewAttachments')
    for x in (att or {}).get('data', []):
        xa = x['attributes']
        print('  attachment:', x['id'], xa.get('fileName'), xa.get('fileSize'), (xa.get('assetDeliveryState') or {}).get('state'))
    return rd

def builds(app):
    d = api('GET', '/v1/builds', params={'filter[app]': app, 'sort': '-uploadedDate', 'limit': 5,
                                          'include': 'preReleaseVersion', 'filter[preReleaseVersion.platform]': 'IOS'})
    pre = {x['id']: x['attributes'].get('version') for x in d.get('included', [])}
    out = []
    for b in d['data']:
        a = b['attributes']
        pv = pre.get(((b.get('relationships') or {}).get('preReleaseVersion') or {}).get('data', {}).get('id'))
        print('build:', b['id'], 'short', pv, 'build', a.get('version'), a.get('processingState'),
              'expired' if a.get('expired') else '', a.get('uploadedDate'))
        out.append((b, pv))
    return out

def submissions(app):
    d = api('GET', '/v1/reviewSubmissions', params={'filter[app]': app, 'filter[platform]': 'IOS', 'limit': 10,
                                                    'include': 'items'})
    for s in (d or {}).get('data', []):
        a = s['attributes']
        print('submission:', s['id'], a.get('state'), a.get('submittedDate'))
        items = api('GET', f'/v1/reviewSubmissions/{s["id"]}/items', params={'include': 'appStoreVersion'})
        for it in (items or {}).get('data', []):
            rel = (it.get('relationships') or {}).get('appStoreVersion', {}).get('data') or {}
            print('   item:', it['id'], it['attributes'].get('state'), 'version', rel.get('id'))
    return (d or {}).get('data', [])

def current_build(vid):
    d = api('GET', f'/v1/appStoreVersions/{vid}/build', ok=(200,))
    b = (d or {}).get('data')
    print('version build:', b['id'] if b else None, b['attributes'].get('version') if b else '')
    return b

def upload_attachment(rd_id, path, name):
    data = pathlib.Path(path).read_bytes()
    d = api('POST', '/v1/appStoreReviewAttachments', {'data': {'type': 'appStoreReviewAttachments',
            'attributes': {'fileName': name, 'fileSize': len(data)},
            'relationships': {'appStoreReviewDetail': {'data': {'type': 'appStoreReviewDetails', 'id': rd_id}}}}})
    if not d:
        return False
    aid = d['data']['id']
    for op in d['data']['attributes']['uploadOperations']:
        h = {x['name']: x['value'] for x in op.get('requestHeaders', [])}
        chunk = data[op['offset']: op['offset'] + op['length']]
        r = requests.request(op['method'], op['url'], headers=h, data=chunk, timeout=120)
        if r.status_code >= 300:
            print('!! chunk upload failed', r.status_code)
            return False
    api('PATCH', f'/v1/appStoreReviewAttachments/{aid}', {'data': {'type': 'appStoreReviewAttachments', 'id': aid,
        'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}}})
    for _ in range(30):
        g = api('GET', f'/v1/appStoreReviewAttachments/{aid}')
        st = ((g or {}).get('data', {}).get('attributes', {}).get('assetDeliveryState') or {}).get('state')
        if st in ('COMPLETE', 'FAILED'):
            break
        time.sleep(5)
    print('attachment uploaded:', name, len(data), st)
    return st == 'COMPLETE'

def fetch_licence():
    """Get the encrypted licence from branch asc-inbox: publish a fresh public key, wait for the file, decrypt."""
    key = pathlib.Path(os.environ['RUNNER_TEMP']) / 'k.pem'
    subprocess.run(['openssl', 'genrsa', '-out', str(key), '3072'], check=True, capture_output=True)
    subprocess.run(['openssl', 'rsa', '-in', str(key), '-pubout', '-out', 'out/pubkey.pem'], check=True, capture_output=True)
    run_id = os.environ.get('GITHUB_RUN_ID', '')
    pathlib.Path('out/waiting').write_text(run_id)
    url = f'https://x-access-token:{os.environ["GH_TOKEN"]}@github.com/{os.environ["REPO"]}.git'
    subprocess.run(f'cd out && git init -q -b asc-output && git add -A && git -c user.name=gh -c user.email=gh@x commit -qm key '
                   f'&& git push -qf {url} asc-output && rm -rf .git', shell=True, check=True)
    print('public key published, waiting for the licence')
    inbox = pathlib.Path(os.environ['RUNNER_TEMP']) / 'inbox'
    for _ in range(100):
        time.sleep(15)
        subprocess.run(f'rm -rf {inbox} && git clone -q --depth 1 -b asc-inbox {url} {inbox}', shell=True, capture_output=True)
        if (inbox / 'licence.enc').exists() and (inbox / 'for-run').exists() and (inbox / 'for-run').read_text().strip() == run_id:
            break
    else:
        print('!! licence never arrived')
        return None
    k = pathlib.Path(os.environ['RUNNER_TEMP']) / 'aes'
    subprocess.run(['openssl', 'pkeyutl', '-decrypt', '-inkey', str(key), '-pkeyopt', 'rsa_padding_mode:oaep',
                    '-in', str(inbox / 'licence.key.enc'), '-out', str(k)], check=True)
    pdf = pathlib.Path(os.environ['RUNNER_TEMP']) / 'received.bin'
    subprocess.run(['openssl', 'enc', '-d', '-aes-256-cbc', '-pbkdf2', '-in', str(inbox / 'licence.enc'),
                    '-out', str(pdf), '-pass', f'file:{k}'], check=True)
    pathlib.Path('out/waiting').unlink()
    print('licence received:', pdf.stat().st_size, 'bytes, sha256', hashlib.sha256(pdf.read_bytes()).hexdigest()[:16])
    return pdf

def inspect():
    app = find_app()
    vs = versions(app)
    v = editable_version(vs)
    print('editable version:', v['id'] if v else None)
    if v:
        current_build(v['id'])
        review_detail(v['id'])
    builds(app)
    submissions(app)

def prepare():
    cfg = json.loads(pathlib.Path('asc/plan.json').read_text())
    app = find_app()
    v = editable_version(versions(app))
    if not v:
        print('!! no editable version'); return 1
    vid = v['id']
    bl = [x for x in builds(app) if x[0]['attributes'].get('version') == cfg['build']]
    if not bl:
        print('!! build not found'); return 1
    b, short = bl[0]
    if v['attributes']['versionString'] != short:
        r = api('PATCH', f'/v1/appStoreVersions/{vid}', {'data': {'type': 'appStoreVersions', 'id': vid,
                'attributes': {'versionString': short}}})
        print('version string ->', short, 'ok' if r else 'FAILED')
    r = api('PATCH', f'/v1/appStoreVersions/{vid}/relationships/build', {'data': {'type': 'builds', 'id': b['id']}})
    print('build attached:', cfg['build'], 'ok' if r is not None else 'FAILED')
    rd = review_detail(vid)
    attrs = {'demoAccountName': os.environ['DEMO_EMAIL'].strip(), 'demoAccountPassword': os.environ['DEMO_PASSWORD'],
             'demoAccountRequired': True, 'notes': pathlib.Path('asc/notes.txt').read_text().strip()}
    if rd:
        r = api('PATCH', f'/v1/appStoreReviewDetails/{rd["id"]}', {'data': {'type': 'appStoreReviewDetails', 'id': rd['id'], 'attributes': attrs}})
    else:
        r = api('POST', '/v1/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
                'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': vid}}}}})
    print('review detail saved:', 'ok' if r else 'FAILED')
    rd = review_detail(vid)
    have = set()
    att = api('GET', f'/v1/appStoreReviewDetails/{rd["id"]}/appStoreReviewAttachments')
    for x in (att or {}).get('data', []):
        have.add(x['attributes'].get('fileName'))
    if 'OmarAlYassi-App-Review-iPhone.mp4' not in have:
        upload_attachment(rd['id'], 'asc/OmarAlYassi-App-Review-iPhone.mp4', 'OmarAlYassi-App-Review-iPhone.mp4')
    if 'OmarAlYassi-Trade-License.pdf' not in have:
        pdf = fetch_licence()
        if pdf:
            upload_attachment(rd['id'], pdf, 'OmarAlYassi-Trade-License.pdf')
    print('--- after prepare')
    current_build(vid)
    review_detail(vid)
    return 0

def attach():
    app = find_app()
    v = editable_version(versions(app))
    vid = v['id']
    rd = review_detail(vid)
    r = api('PATCH', f'/v1/appStoreReviewDetails/{rd["id"]}', {'data': {'type': 'appStoreReviewDetails', 'id': rd['id'],
            'attributes': {'notes': pathlib.Path('asc/notes.txt').read_text().strip()}}})
    print('notes saved:', 'ok' if r else 'FAILED')
    f = fetch_licence()
    if not f:
        return 1
    att = api('GET', f'/v1/appStoreReviewDetails/{rd["id"]}/appStoreReviewAttachments')
    for x in (att or {}).get('data', []):
        d = api('DELETE', f'/v1/appStoreReviewAttachments/{x["id"]}')
        print('removed attachment:', x['attributes'].get('fileName'), 'ok' if d is not None else 'FAILED')
    upload_attachment(rd['id'], f, json.loads(pathlib.Path('asc/plan.json').read_text()).get('video', 'OmarAlYassi-App-Review-Video-and-License.mp4'))
    print('--- after attach')
    current_build(vid)
    review_detail(vid)
    return 0

def submit():
    app = find_app()
    v = editable_version(versions(app))
    if not v:
        print('!! no editable version'); return 1
    vid = v['id']
    b = current_build(vid)
    if not b or b['attributes'].get('version') != '159':
        print('!! build 159 is not attached'); return 1
    subs = submissions(app)
    target = None
    for s in subs:
        if s['attributes'].get('state') in ('UNRESOLVED_ISSUES', 'READY_FOR_REVIEW'):
            target = s; break
    if target:
        r = api('PATCH', f'/v1/reviewSubmissions/{target["id"]}', {'data': {'type': 'reviewSubmissions', 'id': target['id'],
                'attributes': {'submitted': True}}})
        print('resubmit existing:', target['id'], 'ok' if r else 'FAILED')
        if r:
            print('--- after submit'); versions(app); submissions(app); return 0
    d = api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
            'relationships': {'app': {'data': {'type': 'apps', 'id': app}}}}})
    if not d:
        return 1
    sid = d['data']['id']
    it = api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems',
             'relationships': {'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': sid}},
                               'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': vid}}}}})
    print('new submission item:', 'ok' if it else 'FAILED')
    r = api('PATCH', f'/v1/reviewSubmissions/{sid}', {'data': {'type': 'reviewSubmissions', 'id': sid,
            'attributes': {'submitted': True}}})
    print('submit new:', sid, 'ok' if r else 'FAILED')
    print('--- after submit'); versions(app); submissions(app)
    return 0 if r else 1

def diagnose():
    app = find_app()
    v = editable_version(versions(app))
    vid = v['id']
    b = current_build(vid)
    ba = api('GET', f'/v1/builds/{b["id"]}')['data']['attributes']
    print('build 159 usesNonExemptEncryption:', ba.get('usesNonExemptEncryption'), 'processing', ba.get('processingState'))
    for s in submissions(app):
        if s['attributes'].get('state') == 'READY_FOR_REVIEW' and not s['attributes'].get('submittedDate'):
            items = api('GET', f'/v1/reviewSubmissions/{s["id"]}/items')
            if not (items or {}).get('data'):
                r = api('PATCH', f'/v1/reviewSubmissions/{s["id"]}', {'data': {'type': 'reviewSubmissions', 'id': s['id'], 'attributes': {'canceled': True}}})
                print('canceled empty submission', s['id'], 'ok' if r else 'FAILED')
    old = [s for s in submissions(app) if s['attributes'].get('state') == 'UNRESOLVED_ISSUES']
    if old:
        api('PATCH', f'/v1/reviewSubmissions/{old[0]["id"]}', {'data': {'type': 'reviewSubmissions', 'id': old[0]['id'], 'attributes': {'submitted': True}}})
    return 0

def retry():
    app = find_app()
    v = editable_version(versions(app))
    vid = v['id']
    for i in (api('GET', f'/v1/apps/{app}/appInfos') or {}).get('data', []):
        ar = api('GET', f'/v1/appInfos/{i["id"]}/ageRatingDeclaration', ok=(200,))
        if ar and ar.get('data'):
            print('age rating unanswered:', [k for k, x in ar['data']['attributes'].items() if x is None], 'rating', i['attributes'].get('appStoreAgeRating'))
    loc = api('GET', f'/v1/appStoreVersions/{vid}/appStoreVersionLocalizations')
    for l in (loc or {}).get('data', []):
        print('localization:', l['attributes'].get('locale'), {k: bool(x) for k, x in l['attributes'].items() if k != 'locale'})
    for attempt in range(3):
        subs = submissions(app)
        old = [s for s in subs if s['attributes'].get('state') == 'UNRESOLVED_ISSUES']
        if old:
            r = api('PATCH', f'/v1/reviewSubmissions/{old[0]["id"]}', {'data': {'type': 'reviewSubmissions', 'id': old[0]['id'], 'attributes': {'submitted': True}}})
            if r:
                print('RESUBMITTED', old[0]['id']); break
        else:
            break
        print('attempt', attempt + 1, 'not yet; waiting 2 minutes')
        time.sleep(120)
    print('--- after'); versions(app); submissions(app)
    return 0

def check():
    app = find_app()
    a = api('GET', f'/v1/apps/{app}')['data']['attributes']
    print('app fields:', {k: a.get(k) for k in ('contentRightsDeclaration', 'primaryLocale', 'isOrEverWasMadeForKids')})
    infos = api('GET', f'/v1/apps/{app}/appInfos')
    for i in (infos or {}).get('data', []):
        ia = i['attributes']
        print('appInfo:', i['id'], ia.get('appStoreState'), ia.get('state'), 'ageRating', ia.get('appStoreAgeRating'))
        ar = api('GET', f'/v1/appInfos/{i["id"]}/ageRatingDeclaration', ok=(200,))
        if ar and ar.get('data'):
            print('   age rating unanswered:', [k for k, x in ar['data']['attributes'].items() if x is None])
        pc = api('GET', f'/v1/appInfos/{i["id"]}/primaryCategory', ok=(200,))
        print('   primary category:', ((pc or {}).get('data') or {}).get('id'))
    v = editable_version(versions(app))
    va = api('GET', f'/v1/appStoreVersions/{v["id"]}')['data']['attributes']
    print('version fields:', {k: va.get(k) for k in ('copyright', 'releaseType', 'usesIdfa', 'downloadable')})
    return 0

def setbuild():
    cfg = json.loads(pathlib.Path('asc/plan.json').read_text())
    app = find_app()
    v = editable_version(versions(app))
    if not v:
        print('!! no editable version'); return 1
    vid = v['id']
    bl = [x for x in builds(app) if x[0]['attributes'].get('version') == cfg['build']]
    if not bl:
        print('!! build not found'); return 1
    b, short = bl[0]
    if b['attributes'].get('processingState') != 'VALID':
        print('!! build not VALID yet'); return 1
    if v['attributes']['versionString'] != short:
        r = api('PATCH', f'/v1/appStoreVersions/{vid}', {'data': {'type': 'appStoreVersions', 'id': vid,
                'attributes': {'versionString': short}}})
        print('version string ->', short, 'ok' if r else 'FAILED')
    r = api('PATCH', f'/v1/appStoreVersions/{vid}/relationships/build', {'data': {'type': 'builds', 'id': b['id']}})
    print('build attached:', cfg['build'], 'ok' if r is not None else 'FAILED')
    print('--- after setbuild')
    versions(app)
    current_build(vid)
    review_detail(vid)
    return 0

def final():
    rc = setbuild()
    if rc:
        return rc
    return attach()

def push():
    """Push notifications for the App Store app: make sure the App ID has the Push Notifications capability."""
    d = api('GET', '/v1/bundleIds', params={'filter[identifier]': BUNDLE, 'filter[platform]': 'IOS'})
    bids = [b for b in (d or {}).get('data', []) if b['attributes'].get('identifier') == BUNDLE]
    if not bids:
        print('!! bundle id not found'); return 1
    bid = bids[0]['id']
    print('bundle id:', bid, bids[0]['attributes'].get('name'), bids[0]['attributes'].get('seedId'))
    caps = api('GET', f'/v1/bundleIds/{bid}/bundleIdCapabilities') or {}
    have = [c['attributes'].get('capabilityType') for c in caps.get('data', [])]
    print('capabilities before:', have)
    if 'PUSH_NOTIFICATIONS' not in have:
        r = api('POST', '/v1/bundleIdCapabilities', {'data': {'type': 'bundleIdCapabilities',
                'attributes': {'capabilityType': 'PUSH_NOTIFICATIONS'},
                'relationships': {'bundleId': {'data': {'type': 'bundleIds', 'id': bid}}}}})
        print('push capability added:', 'ok' if r else 'FAILED')
        caps = api('GET', f'/v1/bundleIds/{bid}/bundleIdCapabilities') or {}
        print('capabilities after:', [c['attributes'].get('capabilityType') for c in caps.get('data', [])])
    pr = api('GET', f'/v1/bundleIds/{bid}/profiles', params={'limit': 20}) or {}
    for x in pr.get('data', []):
        a = x['attributes']
        print('profile:', x['id'], a.get('profileType'), a.get('profileState'), a.get('expirationDate'))
    return 0

def look164():
    """Read-only: state of the live version, build 164, and what an update version needs."""
    app = find_app()
    vs = versions(app)
    for v in vs:
        a = v['attributes']
        print('  release:', a.get('versionString'), a.get('releaseType'), a.get('earliestReleaseDate'))
    for b, short in builds(app):
        if b['attributes'].get('version') == '164':
            ba = b['attributes']
            print('build 164 usesNonExemptEncryption:', ba.get('usesNonExemptEncryption'), 'processing', ba.get('processingState'), 'expired', ba.get('expired'))
    if vs:
        loc = api('GET', f'/v1/appStoreVersions/{vs[0]["id"]}/appStoreVersionLocalizations')
        for l in (loc or {}).get('data', []):
            print('localization:', l['attributes'].get('locale'), {k: bool(x) for k, x in l['attributes'].items() if k != 'locale'})
    submissions(app)
    return 0

def update164():
    """Make version 1.0.164 (push notifications), attach build 164, fill What's New and review info, submit."""
    app = find_app()
    vs = versions(app)
    v = editable_version(vs)
    if v and v['attributes'].get('versionString') != '1.0.164':
        print('!! another editable version exists:', v['attributes'].get('versionString')); return 1
    if not v:
        d = api('POST', '/v1/appStoreVersions', {'data': {'type': 'appStoreVersions',
                'attributes': {'platform': 'IOS', 'versionString': '1.0.164', 'releaseType': 'AFTER_APPROVAL'},
                'relationships': {'app': {'data': {'type': 'apps', 'id': app}}}}})
        if not d:
            print('!! could not create 1.0.164'); return 1
        v = d['data']
        print('created version 1.0.164:', v['id'])
    vid = v['id']
    bl = [b for b, short in builds(app) if b['attributes'].get('version') == '164']
    if not bl or bl[0]['attributes'].get('usesNonExemptEncryption') is not False:
        print('!! build 164 missing or encryption answer not set'); return 1
    r = api('PATCH', f'/v1/appStoreVersions/{vid}/relationships/build', {'data': {'type': 'builds', 'id': bl[0]['id']}})
    print('build 164 attached:', 'ok' if r is not None else 'FAILED')
    if r is None:
        return 1
    loc = api('GET', f'/v1/appStoreVersions/{vid}/appStoreVersionLocalizations') or {}
    if not loc.get('data'):
        print('!! no localizations on the new version'); return 1
    for l in loc['data']:
        wn = ('تحديث جديد: إشعارات على الآيفون، يوصلك تنبيه لما سعر قطعة أو حالتها تتغير.' if l['attributes'].get('locale', '').startswith('ar')
              else 'New: push notifications on iPhone when a plot price or availability changes.')
        r = api('PATCH', f'/v1/appStoreVersionLocalizations/{l["id"]}', {'data': {'type': 'appStoreVersionLocalizations', 'id': l['id'],
                'attributes': {'whatsNew': wn}}})
        print('whats new', l['attributes'].get('locale'), 'ok' if r else 'FAILED')
        if not r:
            return 1
    attrs = {'demoAccountName': os.environ['DEMO_EMAIL'].strip(), 'demoAccountPassword': os.environ['DEMO_PASSWORD'],
             'demoAccountRequired': True, 'notes': pathlib.Path('asc/notes-164.txt').read_text().strip()}
    rd = review_detail(vid)
    if rd:
        r = api('PATCH', f'/v1/appStoreReviewDetails/{rd["id"]}', {'data': {'type': 'appStoreReviewDetails', 'id': rd['id'], 'attributes': attrs}})
    else:
        r = api('POST', '/v1/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
                'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': vid}}}}})
    print('review detail saved:', 'ok' if r else 'FAILED')
    if not r:
        return 1
    d = api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
            'relationships': {'app': {'data': {'type': 'apps', 'id': app}}}}})
    if not d:
        return 1
    sid = d['data']['id']
    it = api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems',
             'relationships': {'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': sid}},
                               'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': vid}}}}})
    print('submission item:', 'ok' if it else 'FAILED')
    if not it:
        return 1
    r = api('PATCH', f'/v1/reviewSubmissions/{sid}', {'data': {'type': 'reviewSubmissions', 'id': sid, 'attributes': {'submitted': True}}})
    print('submitted:', sid, 'ok' if r else 'FAILED')
    print('--- after'); versions(app); current_build(vid); submissions(app)
    return 0 if r else 1

def demo_check():
    """Only try the demo account on the live site; changes nothing in App Store Connect."""
    # the reviewer must be able to sign in: try the demo account on the live site first (stop if it fails)
    try:
        lr = requests.post('https://omaralyassirealestate.com/wp-admin/admin-ajax.php?action=oay_acc_login',
                           data=json.dumps({'email': os.environ['DEMO_EMAIL'].strip(), 'password': os.environ['DEMO_PASSWORD'], 'dev': 'asc-review-check'}),
                           headers={'Content-Type': 'text/plain;charset=UTF-8'}, timeout=30)
        lj = lr.json()
    except Exception as ex:
        print('!! demo sign-in check failed:', type(ex).__name__); return 1
    lu = lj.get('user') or {}
    print('demo sign-in:', 'ok' if lj.get('ok') and lj.get('token') else 'FAILED', '| need2fa', bool(lj.get('need2fa')),
          '| admin', bool(lu.get('admin')), '| staff', bool(lu.get('staff')), '| banned', bool(lu.get('banned')), '| newPass', bool(lu.get('newPass')))
    if not (lj.get('ok') and lj.get('token')) or lj.get('need2fa'):
        print('!! demo account cannot sign in:', str(lj.get('error', ''))[:120]); return 1
    return 0

def update():
    """Make the next App Store version from asc/update.json, attach its build, fill What's New and review info, submit."""
    plan = json.loads(pathlib.Path('asc/update.json').read_text())
    ver, bno = plan['version'], plan['build']
    # the reviewer must be able to sign in: try the demo account on the live site first (stop if it fails)
    try:
        lr = requests.post('https://omaralyassirealestate.com/wp-admin/admin-ajax.php?action=oay_acc_login',
                           data=json.dumps({'email': os.environ['DEMO_EMAIL'].strip(), 'password': os.environ['DEMO_PASSWORD'], 'dev': 'asc-review-check'}),
                           headers={'Content-Type': 'text/plain;charset=UTF-8'}, timeout=30)
        lj = lr.json()
    except Exception as ex:
        print('!! demo sign-in check failed:', type(ex).__name__); return 1
    lu = lj.get('user') or {}
    print('demo sign-in:', 'ok' if lj.get('ok') and lj.get('token') else 'FAILED', '| need2fa', bool(lj.get('need2fa')),
          '| admin', bool(lu.get('admin')), '| staff', bool(lu.get('staff')), '| banned', bool(lu.get('banned')), '| newPass', bool(lu.get('newPass')))
    if not (lj.get('ok') and lj.get('token')) or lj.get('need2fa'):
        print('!! demo account cannot sign in:', str(lj.get('error', ''))[:120]); return 1
    app = find_app()
    vs = versions(app)
    bs = builds(app)
    newest = max(int(b['attributes'].get('version') or 0) for b, s in bs) if bs else 0
    print('newest build number in App Store Connect:', newest)
    v = editable_version(vs)
    if v and v['attributes'].get('versionString') != ver:
        print('!! another editable version exists:', v['attributes'].get('versionString')); return 1
    bl = [b for b, short in bs if b['attributes'].get('version') == bno]
    if not bl:
        print('!! build', bno, 'not found'); return 1
    ba = bl[0]['attributes']
    print('build', bno, 'processing', ba.get('processingState'), 'expired', ba.get('expired'), 'encryption', ba.get('usesNonExemptEncryption'))
    if ba.get('processingState') != 'VALID' or ba.get('expired') or ba.get('usesNonExemptEncryption') is not False:
        print('!! build', bno, 'not ready'); return 1
    if not v:
        d = api('POST', '/v1/appStoreVersions', {'data': {'type': 'appStoreVersions',
                'attributes': {'platform': 'IOS', 'versionString': ver, 'releaseType': 'AFTER_APPROVAL'},
                'relationships': {'app': {'data': {'type': 'apps', 'id': app}}}}})
        if not d:
            print('!! could not create', ver); return 1
        v = d['data']
        print('created version', ver, v['id'])
    vid = v['id']
    r = api('PATCH', f'/v1/appStoreVersions/{vid}/relationships/build', {'data': {'type': 'builds', 'id': bl[0]['id']}})
    print('build attached:', 'ok' if r is not None else 'FAILED')
    if r is None:
        return 1
    loc = api('GET', f'/v1/appStoreVersions/{vid}/appStoreVersionLocalizations') or {}
    if not loc.get('data'):
        print('!! no localizations on the new version'); return 1
    for l in loc['data']:
        wn = plan['whats_new_ar'] if l['attributes'].get('locale', '').startswith('ar') else plan['whats_new_en']
        r = api('PATCH', f'/v1/appStoreVersionLocalizations/{l["id"]}', {'data': {'type': 'appStoreVersionLocalizations', 'id': l['id'],
                'attributes': {'whatsNew': wn}}})
        print('whats new', l['attributes'].get('locale'), 'ok' if r else 'FAILED')
        if not r:
            return 1
    attrs = {'demoAccountName': os.environ['DEMO_EMAIL'].strip(), 'demoAccountPassword': os.environ['DEMO_PASSWORD'],
             'demoAccountRequired': True, 'notes': pathlib.Path(plan['notes']).read_text().strip()}
    rd = review_detail(vid)
    if rd:
        r = api('PATCH', f'/v1/appStoreReviewDetails/{rd["id"]}', {'data': {'type': 'appStoreReviewDetails', 'id': rd['id'], 'attributes': attrs}})
    else:
        r = api('POST', '/v1/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
                'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': vid}}}}})
    print('review detail saved:', 'ok' if r else 'FAILED')
    if not r:
        return 1
    d = api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
            'relationships': {'app': {'data': {'type': 'apps', 'id': app}}}}})
    if not d:
        return 1
    sid = d['data']['id']
    it = api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems',
             'relationships': {'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': sid}},
                               'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': vid}}}}})
    print('submission item:', 'ok' if it else 'FAILED')
    if not it:
        return 1
    r = api('PATCH', f'/v1/reviewSubmissions/{sid}', {'data': {'type': 'reviewSubmissions', 'id': sid, 'attributes': {'submitted': True}}})
    print('submitted:', sid, 'ok' if r else 'FAILED')
    print('--- after'); versions(app); current_build(vid); submissions(app)
    return 0 if r else 1

if __name__ == '__main__':
    mode = sys.argv[1].strip()
    print('mode:', mode)
    rc = {'inspect': inspect, 'prepare': prepare, 'attach': attach, 'submit': submit, 'diagnose': diagnose, 'retry': retry, 'check': check, 'setbuild': setbuild, 'final': final, 'push': push, 'look164': look164, 'update164': update164, 'update': update, 'demo': demo_check}[mode]()
    sys.exit(rc or 0)
