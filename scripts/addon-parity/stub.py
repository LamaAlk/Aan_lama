import sys, types
def mod(name, **kw):
    m = types.ModuleType(name); m.__dict__.update(kw); sys.modules[name] = m; return m
class _Any:
    def __init__(self, *a, **k): pass
    def __call__(self, *a, **k): return _Any()
    def __getattr__(self, k): return _Any()
    def __iter__(self): return iter([])
    def __contains__(self, k): return True
any_ = _Any()
props = mod('bpy.props', **{n: (lambda *a, **k: None) for n in ['EnumProperty', 'FloatProperty', 'IntProperty', 'BoolProperty', 'StringProperty', 'FloatVectorProperty', 'PointerProperty', 'CollectionProperty']})
btypes = types.SimpleNamespace(PropertyGroup=object, Operator=object, Panel=object, Scene=types.SimpleNamespace(), Menu=object, UIList=object)
class Objects(dict):
    def get(self, k, d=None): return dict.get(self, k, d)
app = types.SimpleNamespace(handlers=types.SimpleNamespace(persistent=lambda f: f, frame_change_post=[], load_post=[]), timers=any_)
bpy = mod('bpy', props=props, types=btypes, app=app, data=types.SimpleNamespace(objects=Objects(), materials=any_, images=any_, meshes=any_, collections=any_, curves=any_), utils=any_, context=any_, ops=any_)
mod('bmesh'); mod('mathutils', Vector=lambda *a: a)
