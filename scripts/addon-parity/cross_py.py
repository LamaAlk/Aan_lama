import sys, json, types, importlib.util
sys.path.insert(0, '.'); import stub
spec = importlib.util.spec_from_file_location('addon', sys.argv[1]); A = importlib.util.module_from_spec(spec); spec.loader.exec_module(A)
# a stand-in for scene.raqim_book with Blender's property limits (as declared in the add-on)
E = lambda *v: dict(type='ENUM', items=set(v))
N = lambda t, lo, hi, n=0: dict(type=t, lo=lo, hi=hi, n=n)
SPEC = dict(product=E('BOOK', 'NOTES', 'PAPER', 'CAL'), pattern=E(*A.PRESETS), paper=E(*A.PAPER), direction=E('rtl', 'ltr'), spine_pct=N('INT', 1, 80),
  spine_type=E('sew', 'zip'), ring_holes=N('INT', 0, 9), path_round=N('INT', 0, 100), cover_round=N('INT', 0, 100), dome=E('none', 'top'), dome_d=N('FLOAT', .1, 3),
  zip_margin=N('FLOAT', .3, 5), zip_metal=E('gold', 'silver', 'black'), flap_kind=E('none', 'inside', 'outside-full', 'outside-angled', 'outside-tab'), flap_pct=N('INT', 0, 80),
  tab_pct=N('INT', 5, 100), panel3_pct=N('INT', 0, 100), closure=E('none', 'elastic'), cover_type=E(*A.COVER), thick=E('0.6', '0.4', '0.3', '0.2', '0.12', '0.035'),
  pages=N('INT', 1, 400), paper_type=E('thin', 'thick', 'xthick'), binding=E('glue', 'spiral', 'none'), f_spine=N('FLOAT', 0, 1), f_mid=N('FLOAT', 0, 1), f_corner=N('FLOAT', 0, 1),
  open=N('FLOAT', 0, 1), flap_open=N('FLOAT', 0, 1), zip_open=N('FLOAT', 0, 1), page_pos=N('FLOAT', 0, 1), pdyn=E('thin', 'thick', 'xthick', 'card', 'ring'),
  line_style=E('blank', 'lined', 'grid', 'dots', 'cornell'), line_count=N('INT', 1, 80), line_top=N('FLOAT', 0, 10), line_bottom=N('FLOAT', 0, 10), line_margin=N('FLOAT', 0, 8),
  line_color=N('FLOAT', 0, 1, 3), paper_color=N('FLOAT', 0, 1, 3), cover_color=N('FLOAT', 0, 1, 3))
class Prop:
    def __init__(s, d):
        s.type = d['type']; s.enum_items = [types.SimpleNamespace(identifier=i) for i in d.get('items', ())]; s.hard_min = d.get('lo'); s.hard_max = d.get('hi'); s.array_length = d.get('n', 0)
class P: pass
out = []
for d in json.load(open('web_docs.json')):
    p = P(); p.bl_rna = types.SimpleNamespace(properties={k: Prop(v) for k, v in SPEC.items()})
    rep, keep = A.apply_document(p, d)
    assert not rep['invalid'] and not rep['missing'], rep
    out.append(A.to_document(p, keep))
json.dump(out, open('py_docs.json', 'w'))
print('python read and re-wrote', len(out), 'documents')
