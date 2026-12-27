#!/usr/bin/env python3
"""Does each recording say its line, and only its line? Sends the recordings to fal's speech-to-text and prints the ones that differ.
usage: python3 tools/voice/check.py lines.txt [--key-file ~/Downloads/fal_key.txt]   (lines as the game shows them)"""
import sys, os, json, base64, subprocess, argparse, urllib.request, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen import key_of, split_line, OUT
ap = argparse.ArgumentParser(); ap.add_argument('lines'); ap.add_argument('--key-file', default=os.path.expanduser('~/Downloads/fal_key.txt')); a = ap.parse_args()
key = open(a.key_file).read().strip(); idx = json.load(open(os.path.join(OUT, 'index.json')))
def hear(path):
    mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ar', '16000', '-b:a', '48k', '-f', 'mp3', '-'], capture_output=True, check=True).stdout
    b = 'data:audio/mpeg;base64,' + base64.b64encode(mp3).decode()
    r = urllib.request.Request('https://fal.run/fal-ai/wizper', data=json.dumps({'audio_url': b, 'task': 'transcribe', 'language': 'en'}).encode(),
                               headers={'Authorization': 'Key ' + key, 'Content-Type': 'application/json'})
    with urllib.request.urlopen(r, timeout=120) as x: return json.load(x)['text'].strip()
NUM = dict(zip('0 1 2 3 4 5 6 7 8 9 10'.split(), 'zero one two three four five six seven eight nine ten'.split()))
SAME = {'mommy': 'mummy', 'colors': 'colours', 'color': 'colour'}  # the same word, spelt the way the service spells it
norm = lambda t: ''.join(SAME.get(NUM.get(w, w), NUM.get(w, w)) for w in key_of(t).replace("'s", ' is').split())
def one(l):
    cap, say, _ = split_line(l)
    if key_of(cap) not in idx: return cap, None
    try: h = hear(os.path.join(OUT, idx[key_of(cap)]))
    except Exception as e:
        body = e.read().decode()[:120] if hasattr(e, 'read') else ''
        return cap, 'ERROR ' + (str(e) + ' ' + body).replace(key, '***')
    return cap, True if norm(h) == norm(say) else h
if __name__ == '__main__':
    L = [l.strip() for l in open(a.lines, encoding='utf-8') if l.strip()]
    if len(L) > 1 and str(one(L[0])[1]).startswith('ERROR'): sys.exit('service refused: ' + one(L[0])[1])
    with cf.ThreadPoolExecutor(8) as ex: R = list(ex.map(one, L))
    print('exact:', sum(r[1] is True for r in R), 'of', len(R))
    for c, h in R:
        if h is not True: print(f'  {c!r} heard: {h!r}'[:230])
