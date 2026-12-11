# Add-on ↔ web parity

Compares Lama's Blender add-on (`raqim_book_designer.py`, kept on her PC) with `src/bookDesigner/engine.ts`.
Both should give the same calc, rest path, rest lengths, cover pose and every sheet. The comparison covers:
- all 7 patterns × 2 directions × cover_round 0/50 × open 0/.5/1 × page 0/.5
- notes, paper and calendar

```
esbuild dump.ts --bundle --platform=node --format=esm --outfile=dump.mjs && node dump.mjs > ts.json
python3 parity.py <path>/raqim_book_designer.py ts.json
# raqim-book/2 across both tools: web → Blender → web
esbuild cross_ts.ts --bundle --platform=node --format=esm --outfile=cross_ts.mjs
node cross_ts.mjs write && python3 cross_py.py <path>/raqim_book_designer.py && node cross_ts.mjs read
```
`stub.py` stands in for bpy, so only the add-on's pure rules run here. The mesh, Solidify, UV layers and operators run in Blender only.
