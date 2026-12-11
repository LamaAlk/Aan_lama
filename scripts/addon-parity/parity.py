# Python add-on vs web engine: calc, rest path, rest lengths, cover pose, every sheet — all 7 patterns × 2 directions
# × cover_round 0/50 × open 0/.5/1 × page 0/.5, plus notes/paper/calendar. Run: python3 parity.py <addon.py> ts.json
import sys, json, types, math, importlib.util
sys.path.insert(0, '.'); import stub
spec = importlib.util.spec_from_file_location('addon', sys.argv[1]); A = importlib.util.module_from_spec(spec); spec.loader.exec_module(A)
cases = json.load(open(sys.argv[2])); CM = A.CM
cap = {}
A._write = lambda me, pts: cap.__setitem__(id(me), pts)
class Obj:
    def __init__(s, name): s.name = name; s.data = types.SimpleNamespace(polygons=[], materials=[]); A.bpy.data.objects[name] = s
worst = {}
def diff(key, a, b):
    m = 0.0
    def w(x, y):
        nonlocal m
        if isinstance(x, (list, tuple)):
            if len(x) != len(y): raise AssertionError(f'{key}: length {len(x)} vs {len(y)}')
            for u, v in zip(x, y): w(u, v)
        elif isinstance(x, (int, float)): m = max(m, abs(x - y))
    w(a, b); worst[key] = max(worst.get(key, 0), m)
for c in cases:
    p = types.SimpleNamespace(**c['p']); p.cover_color = tuple(p.cover_color)
    st = {}
    if p.product == 'BOOK':
        A._book_state(p, st)
        G = {k: v for k, v in st['G'].items() if isinstance(v, (int, float)) and not isinstance(v, bool)}
        diff('calc', [G[k] for k in sorted(c['G'])], [c['G'][k] for k in sorted(c['G'])])
        diff('rest path', [list(q) for q in st['P']], c['P']); assert st['T'] == c['T'], 'tags differ'; assert st['NF'] == c['NF']
        diff('rest length', st['S'], c['S']); diff('paper block', [st['x0'], st['W'], st['c'], st['ce']], [c['x0'], c['W'], c['c'], c['ce']])
        st['cover'] = Obj('Cover'); st['leaves'] = [Obj(f'Sheet_{i}') for i in range(st['n'])]; st['outer'] = 0
        A.STATE.clear(); A.STATE.update(st); A._pose_book(p, A.STATE)
        cov = [[x / CM, z / CM, y / CM] for x, y, z in cap[id(st['cover'].data)]]
        diff('cover pose', cov, c['cover'])
        leaves = [[[x / CM, z / CM, y / CM] for x, y, z in cap[id(o.data)]] for o in st['leaves']]
    else:
        A._pad_state(p, st); st['leaves'] = [Obj(f'Sheet_{i}') for i in range(st['n'])]
        A.STATE.clear(); A.STATE.update(st); A._pose_pad(p, A.STATE)
        leaves = [[[x / CM, z / CM, y / CM] for x, y, z in cap[id(o.data)]] for o in st['leaves']]
    diff('sheets (books)' if p.product == 'BOOK' else 'sheets (notes/paper/calendar)', leaves, c['leaves'])
print(f'{len(cases)} cases'); bad = False
for k, v in worst.items():
    ok = v < 1e-6; bad |= not ok; print(('PASS ' if ok else 'FAIL ') + f'{k}: max |python − web| = {v:.2e} cm')
sys.exit(1 if bad else 0)
