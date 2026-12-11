bl_info = {
    "name": "Mas6or Sender (مسطور)",
    "author": "Lama · RAQIM",
    "version": (1, 0, 0),
    "blender": (4, 2, 0),
    "location": "3D View › Sidebar (N) › Mas6or",
    "description": "Put objects in the «Mas6or» collection and press Send: they appear on the Mas6or page of the site.",
    "category": "Import-Export",
}
# What it does
#   • The «Mas6or» collection is what the site shows: every top-level object in it (with its children) becomes one
#     element on the page, exported as its own .glb (Y up, modifiers applied, no Draco — exact positions).
#   • Send uploads each element to Supabase Storage (bucket mas6or-models, admin only) and writes the list to the
#     shared library (key "mas6orModels"); objects taken out of the collection are taken off the site and deleted.
#   • Sign in once as the admin: the password is used for that one request and never stored; only the session's
#     refresh token is kept in this add-on's preferences on this computer.
#   • Placement: if the file has her Detective desk («chinese_commode») the same alignment as the lights is written
#     into the file, so things land where they are in Blender; otherwise Blender's origin is the desk top's centre.
#   • BlenderKit assets under the royalty-free licence are marked; they are only sent when «Send royalty-free
#     BlenderKit assets» is ticked (their licence does not allow publishing the files themselves).
import bpy, json, os, re, hashlib, struct, tempfile, time, urllib.request, urllib.error
import numpy as np
from mathutils import Vector

SB_URL = "https://itisiwyimvozktusidyp.supabase.co"
SB_KEY = "sb_publishable_ZBBqDx9nK5frMWxEL4GOBA_hxyz-Os7"   # the site's publishable (anon) key
BUCKET = "mas6or-models"
COLL = "Mas6or"
ADMIN_EMAIL = "admin@raqim.codes"
# Sealed files: what is stored is not a .glb anyone can open — each 4-byte word is mixed with a keystream (murmur3's
# finaliser over the word's index and a per-file seed); only the Mas6or page unseals it, in memory. This stops saving
# or opening the file; it cannot stop someone who digs the shapes out of their own browser while the page shows them.
MAGIC = b"M6S1"
SEAL_SALT = 0x6D617336   # shared with pipeline.js


def _seal(data):
    n = len(data); seed = struct.unpack("<I", os.urandom(4))[0]
    a = np.frombuffer(data + b"\0" * ((-n) % 4), dtype="<u4").copy()
    h = np.arange(a.size, dtype=np.uint32) ^ np.uint32(seed ^ SEAL_SALT)
    h ^= h >> np.uint32(16); h = h * np.uint32(0x85EBCA6B); h ^= h >> np.uint32(13); h = h * np.uint32(0xC2B2AE35); h ^= h >> np.uint32(16)
    a ^= h
    return MAGIC + struct.pack("<II", n, seed) + a.astype("<u4").tobytes()


# ───────────────────────── network ─────────────────────────
def _req(method, url, token=None, data=None, headers=None, raw=False):
    h = {"apikey": SB_KEY, "Authorization": f"Bearer {token or SB_KEY}"}
    if headers: h.update(headers)
    body = data
    if data is not None and not isinstance(data, (bytes, bytearray)):
        body = json.dumps(data).encode("utf-8"); h.setdefault("Content-Type", "application/json")
    r = urllib.request.Request(url, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=600) as resp:
            out = resp.read()
            return out if raw else (json.loads(out) if out else None)
    except urllib.error.HTTPError as e:
        msg = e.read().decode("utf-8", "replace")[:300]
        raise RuntimeError(f"{method} {url.split('?')[0].replace(SB_URL, '')} → {e.code} {msg}")


def _prefs():
    return bpy.context.preferences.addons[__name__].preferences


def _token():
    p = _prefs()
    if p.access_token and p.expires_at > time.time() + 60:
        return p.access_token
    if not p.refresh_token:
        raise RuntimeError("Sign in first (Mas6or › Sign in).")
    s = _req("POST", f"{SB_URL}/auth/v1/token?grant_type=refresh_token", data={"refresh_token": p.refresh_token})
    _store_session(s)
    return s["access_token"]


def _store_session(s):
    p = _prefs()
    if (s.get("user") or {}).get("email", "").lower() != ADMIN_EMAIL:
        raise RuntimeError("This is not the admin account.")
    p.access_token = s["access_token"]; p.refresh_token = s["refresh_token"]
    p.expires_at = float(s.get("expires_at") or time.time() + s.get("expires_in", 3600))
    p.signed_in_as = s["user"]["email"]
    bpy.ops.wm.save_userpref()


def _read_library(token):
    rows = _req("GET", f"{SB_URL}/rest/v1/shared_library?id=eq.main&select=data", token)
    return json.loads(rows[0]["data"]) if rows and rows[0].get("data") else {"version": 1}


def _write_library(token, lib):
    _req("POST", f"{SB_URL}/rest/v1/shared_library", token,
         data={"id": "main", "data": json.dumps(lib, ensure_ascii=False), "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())},
         headers={"Prefer": "resolution=merge-duplicates,return=minimal"})


# ───────────────────────── the collection ─────────────────────────
def _collection(create=False):
    c = bpy.data.collections.get(COLL)
    if not c and create:
        c = bpy.data.collections.new(COLL); bpy.context.scene.collection.children.link(c)
    return c


def _elements(c):
    """top-level objects of the collection (an object whose parent is also in it travels with that parent)"""
    objs = set(c.all_objects)
    return sorted([o for o in objs if o.parent not in objs], key=lambda o: o.name)


def _licence(o):
    """'royalty_free' / 'cc_zero' / '' from BlenderKit's data on the object or its children"""
    for x in [o] + list(o.children_recursive):
        for src in (x, getattr(x, "data", None)):
            ad = src.get("asset_data") if src is not None and hasattr(src, "get") else None
            if ad is not None:
                try: lic = ad.get("license") or ad.to_dict().get("license")
                except Exception: lic = None
                return str(lic or "blenderkit")
    return ""


def _slug(name):
    base = re.sub(r"[^A-Za-z0-9_-]+", "-", name).strip("-")[:40] or "item"
    return f"{base}-{hashlib.md5(name.encode('utf-8')).hexdigest()[:8]}.m6"


def _align():
    t = bpy.data.objects.get("chinese_commode")
    if not t:
        return None
    bb = [t.matrix_world @ Vector(c) for c in t.bound_box]
    tmin = [min(v[i] for v in bb) for i in range(3)]; tmax = [max(v[i] for v in bb) for i in range(3)]
    smin = [-1.0, -0.34000006318092346, -0.578000009059906]; smax = [1.0, 0.20400002598762512, 0.18199998140335083]
    s = (smax[0] - smin[0]) / (tmax[0] - tmin[0])
    return {"cD": [(tmin[0] + tmax[0]) / 2, (tmin[1] + tmax[1]) / 2, tmax[2]], "s": s,
            "cS": [(smin[0] + smax[0]) / 2, (smin[1] + smax[1]) / 2, smax[2]]}


def _export(o, path):
    view = bpy.context.view_layer
    prev_sel = [x for x in view.objects if x.select_get()]; prev_act = view.objects.active
    for x in prev_sel: x.select_set(False)
    hidden = []
    for x in [o] + list(o.children_recursive):
        if x.name in view.objects:
            if x.hide_get(): hidden.append(x); x.hide_set(False)
            x.select_set(True)
    view.objects.active = o
    try:
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_extras=True,
                                  export_apply=True, export_yup=True, export_draco_mesh_compression_enable=False,
                                  export_image_format="AUTO", export_lights=False, export_cameras=False)
    finally:
        for x in view.objects: x.select_set(False)
        for x in hidden: x.hide_set(True)
        for x in prev_sel:
            if x.name in view.objects: x.select_set(True)
        view.objects.active = prev_act


# ───────────────────────── operators ─────────────────────────
class MAS6OR_OT_sign_in(bpy.types.Operator):
    bl_idname = "mas6or.sign_in"; bl_label = "Sign in to Mas6or"
    bl_description = "Sign in with the admin account (the password is used once and not stored)"
    email: bpy.props.StringProperty(name="Email", default=ADMIN_EMAIL)
    password: bpy.props.StringProperty(name="Password", subtype="PASSWORD", options={"SKIP_SAVE"})

    def invoke(self, context, event):
        return context.window_manager.invoke_props_dialog(self, width=320)

    def execute(self, context):
        try:
            s = _req("POST", f"{SB_URL}/auth/v1/token?grant_type=password", data={"email": self.email.strip(), "password": self.password})
            self.password = ""
            _store_session(s)
        except Exception as e:
            self.password = ""
            self.report({"ERROR"}, f"Sign in failed: {e}"); return {"CANCELLED"}
        self.report({"INFO"}, "Signed in as the admin."); return {"FINISHED"}


class MAS6OR_OT_sign_out(bpy.types.Operator):
    bl_idname = "mas6or.sign_out"; bl_label = "Sign out"
    def execute(self, context):
        p = _prefs(); p.access_token = p.refresh_token = p.signed_in_as = ""; p.expires_at = 0; bpy.ops.wm.save_userpref()
        return {"FINISHED"}


class MAS6OR_OT_make_collection(bpy.types.Operator):
    bl_idname = "mas6or.make_collection"; bl_label = "Create the Mas6or collection"
    def execute(self, context):
        _collection(create=True); return {"FINISHED"}


class MAS6OR_OT_add_selected(bpy.types.Operator):
    bl_idname = "mas6or.add_selected"; bl_label = "Put selected in Mas6or"
    bl_description = "Link the selected objects into the Mas6or collection (they stay where they are)"
    def execute(self, context):
        c = _collection(create=True); n = 0
        for o in context.selected_objects:
            if o.name not in c.objects: c.objects.link(o); n += 1
        self.report({"INFO"}, f"{n} added to Mas6or."); return {"FINISHED"}


class MAS6OR_OT_send(bpy.types.Operator):
    bl_idname = "mas6or.send"; bl_label = "Send to Mas6or"
    bl_description = "Upload everything in the Mas6or collection to the site; what is no longer in it leaves the site"

    def execute(self, context):
        st = context.scene.mas6or
        c = _collection()
        if not c:
            self.report({"ERROR"}, "No Mas6or collection."); return {"CANCELLED"}
        try:
            token = _token()
            lib = _read_library(token)
            old = {m["file"]: m for m in (lib.get("mas6orModels") or {}).get("items", [])}
            align = _align()
            if align: context.scene["mas6or_align"] = align
            elif "mas6or_align" in context.scene: del context.scene["mas6or_align"]
            items, skipped, sent = [], [], 0
            tmp = tempfile.mkdtemp(prefix="mas6or_")
            els = _elements(c)
            wm = context.window_manager; wm.progress_begin(0, max(1, len(els)))
            for i, o in enumerate(els):
                lic = _licence(o)
                if lic and "cc" not in lic.lower() and not st.send_royalty_free:
                    skipped.append(o.name); continue
                f = _slug(o.name); path = os.path.join(tmp, f[:-3] + ".glb")
                _export(o, path)
                plain = open(path, "rb").read(); sha = hashlib.sha256(plain).hexdigest()   # the hash of the model, not of the sealed bytes
                data = plain
                if old.get(f, {}).get("sha") != sha:
                    data = _seal(plain)
                    _req("POST", f"{SB_URL}/storage/v1/object/{BUCKET}/{f}", token, data=data,
                         headers={"Content-Type": "application/octet-stream", "x-upsert": "true", "cache-control": "no-cache"})
                    sent += 1
                items.append({"name": o.name, "file": f, "sha": sha, "bytes": len(plain), "sealed": True, "licence": lic,
                              "url": f"{SB_URL}/storage/v1/object/public/{BUCKET}/{f}", "at": int(time.time())})
                wm.progress_update(i + 1)
            wm.progress_end()
            gone = [f for f in old if f not in {m["file"] for m in items}]
            if gone:
                _req("DELETE", f"{SB_URL}/storage/v1/object/{BUCKET}", token, data={"prefixes": gone})
            lib = _read_library(token)   # fresh, so nothing the site wrote meanwhile is lost
            lib["mas6orModels"] = {"items": items, "sentAt": int(time.time())}
            _write_library(token, lib)
        except Exception as e:
            self.report({"ERROR"}, f"Mas6or: {e}"); st.status = f"Failed: {e}"[:200]; return {"CANCELLED"}
        st.status = f"On the site: {len(items)} · uploaded {sent} · removed {len(gone)}" + (f" · not sent (royalty-free): {len(skipped)}" if skipped else "")
        self.report({"INFO"}, st.status); return {"FINISHED"}


# ───────────────────────── UI ─────────────────────────
class MAS6OR_PT_panel(bpy.types.Panel):
    bl_label = "Mas6or"; bl_idname = "MAS6OR_PT_panel"
    bl_space_type = "VIEW_3D"; bl_region_type = "UI"; bl_category = "Mas6or"

    def draw(self, context):
        L = self.layout; p = _prefs(); st = context.scene.mas6or
        box = L.box()
        if p.signed_in_as:
            row = box.row(); row.label(text=p.signed_in_as, icon="CHECKMARK"); row.operator("mas6or.sign_out", text="", icon="X")
        else:
            box.operator("mas6or.sign_in", icon="USER")
        c = _collection()
        if not c:
            L.operator("mas6or.make_collection", icon="COLLECTION_NEW"); return
        L.label(text="Drop objects into the «Mas6or» collection:", icon="OUTLINER_COLLECTION")
        L.operator("mas6or.add_selected", icon="ADD")
        col = L.column(align=True)
        els = _elements(c)
        if not els: col.label(text="(empty)")
        for o in els:
            lic = _licence(o)
            warn = lic and "cc" not in lic.lower()
            col.label(text=o.name + (f"   ⚠ BlenderKit {lic}" if warn else ""), icon="ERROR" if warn else "OBJECT_DATA")
        L.prop(st, "send_royalty_free")
        r = L.row(); r.scale_y = 1.6; r.enabled = bool(p.signed_in_as)
        r.operator("mas6or.send", icon="EXPORT")
        if st.status: L.label(text=st.status)


class MAS6OR_Prefs(bpy.types.AddonPreferences):
    bl_idname = __name__
    access_token: bpy.props.StringProperty(options={"HIDDEN"})
    refresh_token: bpy.props.StringProperty(options={"HIDDEN"})
    expires_at: bpy.props.FloatProperty(options={"HIDDEN"})
    signed_in_as: bpy.props.StringProperty(options={"HIDDEN"})
    def draw(self, context):
        self.layout.label(text=f"Signed in as: {self.signed_in_as or '—'}")


class MAS6OR_State(bpy.types.PropertyGroup):
    send_royalty_free: bpy.props.BoolProperty(name="Send royalty-free BlenderKit assets", default=False,
        description="Their licence allows using them in your work but not publishing the files; off by default")
    status: bpy.props.StringProperty()


classes = (MAS6OR_Prefs, MAS6OR_State, MAS6OR_OT_sign_in, MAS6OR_OT_sign_out, MAS6OR_OT_make_collection,
           MAS6OR_OT_add_selected, MAS6OR_OT_send, MAS6OR_PT_panel)


def register():
    for c in classes: bpy.utils.register_class(c)
    bpy.types.Scene.mas6or = bpy.props.PointerProperty(type=MAS6OR_State)


def unregister():
    del bpy.types.Scene.mas6or
    for c in reversed(classes): bpy.utils.unregister_class(c)
