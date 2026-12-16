# Receives the walkthrough's log lines and screenshot requests from the app running in the simulator.
import http.server, re, subprocess, sys, urllib.parse
OUT = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        if u.path == '/log':
            with open(OUT + '/tour.log', 'a') as f: f.write(q.get('m', [''])[0] + '\n')
        elif u.path == '/shot':
            n = re.sub(r'[^\w-]', '', q.get('n', ['shot'])[0])[:40] or 'shot'
            subprocess.run(['xcrun', 'simctl', 'io', 'booted', 'screenshot', OUT + '/' + n + '.png'], capture_output=True)
        elif u.path == '/done':
            open(OUT + '/done', 'w').write('1')
        self.send_response(200); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H).serve_forever()
