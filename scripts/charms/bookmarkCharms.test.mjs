// material-specific motion of the book charms: same drag, different response; everything settles and sleeps
import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
const M = await import('../../public/sahifa/bookmarkCharms.js');
function book() { const root = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(.75, .1, 1.05)); m.position.set(.375, .05, 0); root.add(m); root.position.set(0, 1.1, 0); return { id: 'b', root }; }
const desk = () => 1.1;   // the desk top under the book
function run(material, mode = 'lying') {
  const b = book(); if (mode === 'hanging') b.root.position.y = 3;
  const c = M.createCharm(b, { ...M.defaultConfig('heart-tag-burgundy'), material });
  const dt = 1 / 60, rd = () => (mode === 'hanging' ? 0 : desk());
  let peak = 0, t = 0, sleptAt = null, over = 0, sign = 0;
  for (let f = 0; f < 60 * 12; f++, t += dt) {
    if (t < .25) b.root.position.x += .9 * dt;     // drag sideways for a quarter second, then let go
    const awake = M.stepCharm(c, dt, { raycastDown: rd });
    const a = mode === 'lying' ? Math.abs(c.state.yaw) : Math.hypot(c.state.ax, c.state.az);
    peak = Math.max(peak, a);
    const y = mode === 'lying' ? c.state.yaw : c.state.az;
    if (t < .25 && Math.abs(y) > .01) sign = Math.sign(y);
    if (t > .25 && sign && Math.sign(y) === -sign) over = Math.max(over, Math.abs(y));   // swing past rest after letting go
    if (!awake && t > .3 && sleptAt === null) sleptAt = t;
  }
  return { peak: +peak.toFixed(3), overshoot: +over.toFixed(4), sleptAt: sleptAt && +sleptAt.toFixed(2), mode: c.state.mode };
}
test('lying on the desk: the charm trails the drag; gold swings back furthest and settles last, leather first', () => {
  const L = run('leather'), Gd = run('metal_gold'), R = run('resin');
  console.log('lying', { leather: L, gold: Gd, resin: R });
  for (const r of [L, Gd, R]) { assert.equal(r.mode, 'lying'); assert.ok(r.sleptAt !== null, 'never slept'); assert.ok(r.peak > .001, 'no response to the drag'); }
  assert.ok(Gd.overshoot >= R.overshoot && R.overshoot >= L.overshoot, 'swing past rest: gold ≥ resin ≥ leather');
  assert.ok(Gd.sleptAt > R.sleptAt && R.sleptAt > L.sleptAt, 'settle order gold > resin > leather');
});
test('hanging when there is room under it: a pendulum that settles', () => {
  const L = run('leather', 'hanging'), Gd = run('metal_gold', 'hanging');
  console.log('hanging', { leather: L, gold: Gd });
  assert.equal(L.mode, 'hanging'); assert.ok(L.sleptAt !== null && Gd.sleptAt !== null); assert.ok(Gd.sleptAt > L.sleptAt);
});
test('saved settings are validated', () => {
  const s = M.sanitizeConfig({ preset: 'gold-heart', material: 'plutonium', strapLengthCm: 999, strapWidthCm: .3, color: 'red', side: 'roof', scale: NaN });
  assert.equal(s.material, 'leather'); assert.ok(s.strapWidthCm >= 1.2, 'a bookmark, not a ribbon'); assert.equal(s.strapLengthCm, 20); assert.match(s.color, /^#/); assert.equal(s.side, 'top'); assert.ok(Number.isFinite(s.scale));
});

test('hearts are leather, and every strap is a leather bookmark blade', () => {
  for (const p of M.CHARM_PRESETS) { assert.ok(p.strapWidthCm >= 2, p.id); if (p.shape === 'tag_heart') assert.equal(p.material, 'leather', p.id); }
});
