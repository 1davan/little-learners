#!/usr/bin/env python3
"""Finish a merge that stopped only on the two generated lists: the model index and the lines to be voiced.
Three-way union: each side's additions, changes and removals are kept; a key both sides changed differently is taken from theirs and printed.
Stops with NEEDS HANDS when anything else conflicts."""
import json, subprocess as s
g = lambda *a: s.run(['git', *a], capture_output=True, text=True, check=True).stdout
IDX, LINES = 'app/assets/models/index.json', 'tools/voice/new-lines.txt'
files = g('diff', '--name-only', '--diff-filter=U').split('\n')[:-1]
if [f for f in files if f not in (IDX, LINES)]:
    raise SystemExit('NEEDS HANDS: ' + ', '.join(files))
for f in files:
    base, ours, theirs = (g('show', f':{n}:{f}') for n in (1, 2, 3))
    if f == LINES:
        out = ours.splitlines(); seen = set(out)
        out += [l for l in theirs.splitlines() if l not in seen]
        open(f, 'w').write('\n'.join(out) + '\n')
    else:
        b, o, t = map(json.loads, (base, ours, theirs))
        def join(b, o, t, path=''):
            if o == t or t == b: return o
            if o == b: return t
            if all(isinstance(x, dict) for x in (o, t)):
                b = b if isinstance(b, dict) else {}; r = {}
                for k in list(o) + [k for k in t if k not in o]:
                    if k in o and k in t: r[k] = join(b.get(k), o[k], t[k], path + '/' + k)
                    elif k in o and not (k in b and o[k] == b[k]): r[k] = o[k]
                    elif k in t and not (k in b and t[k] == b[k]): r[k] = t[k]
                return r
            if all(isinstance(x, list) for x in (o, t)):
                key = lambda x: json.dumps(x, sort_keys=True); bs = {key(x) for x in b or []}
                os_, ts = {key(x) for x in o}, {key(x) for x in t}
                return [x for x in o if key(x) in ts or key(x) not in bs] + [x for x in t if key(x) not in os_ and key(x) not in bs]
            print('both changed, theirs taken:', path); return t
        r = join(b, o, t); ind = 1 if ours.startswith('{\n "') else 2 if ours.startswith('{\n  "') else None
        open(f, 'w').write(json.dumps(r, indent=ind, ensure_ascii=False, **({} if ind else {'separators': (',', ':')})) + ('\n' if ours.endswith('\n') else ''))
    g('add', f)
print('joined', files)
