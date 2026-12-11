/* RAQIM — a tied strap's local effect on a leather cover's stiffness map (engineering directive §20).
 * The authored mask stays BLUE = rigid, RED = medium, GREEN = flexible, non-colour data. Where a strap actually
 * presses or pulls on flexible leather, the effective mask shifts slightly toward green (≤ greenMax), and relaxes
 * back with recoverSeconds once the strap is slack or removed. The rest mask is never modified or saved; the leather's
 * colour never changes; a rigid board (flexibleLeather = false) is never touched. Load comes from the strap's real
 * tension and contact pressure, never from the mask itself. */
const sat = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = sat(x); return x * x * (3 - 2 * x); };
export const DEFAULT_CONTACT = { greenMax: .18, tensionScaleN: 3, pressureScalePa: 40000, recoverSeconds: .35, indentMaxMm: .25 };

/** influence (0…1) of one strap contact at a rest-surface point (cm, hinge-local frame) */
export function contactInfluence(xCm, yCm, c, cfg = DEFAULT_CONTACT) {
  const d = Math.hypot(...c.tangent); if (d < 1e-8) return 0;
  const tx = c.tangent[0] / d, ty = c.tangent[1] / d, x = xCm - c.centerCm[0], y = yCm - c.centerCm[1];
  const a = Math.max(0, Math.abs(x * tx + y * ty) - c.halfLengthCm), b = Math.max(0, Math.abs(-x * ty + y * tx) - c.halfWidthCm);
  const edge = 1 - smooth(Math.hypot(a, b) / Math.max(.001, c.falloffCm));
  const load = Math.max(sat(c.tensionN / Math.max(.001, cfg.tensionScaleN)), sat(c.pressurePa / Math.max(1, cfg.pressureScalePa)));
  return edge * load;
}
/** one step: preallocated arrays; restRGB is never written */
export function updateTieMask({ restRGB, restXYcm, influence, effectiveRGB, contacts, flexibleLeather, dt, cfg = DEFAULT_CONTACT }) {
  const n = restRGB.length / 3, blend = 1 - Math.exp(-Math.max(0, dt) / Math.max(.001, cfg.recoverSeconds));
  for (let i = 0; i < n; i++) {
    const k = i * 3; let target = 0;
    if (flexibleLeather) for (const c of contacts) target = Math.max(target, contactInfluence(restXYcm[2 * i], restXYcm[2 * i + 1], c, cfg));
    influence[i] += (target - influence[i]) * blend; if (Math.abs(target - influence[i]) < 1e-4) influence[i] = target;
    const w = flexibleLeather ? Math.min(.35, Math.max(0, cfg.greenMax)) * influence[i] : 0;
    effectiveRGB[k] = restRGB[k] * (1 - w); effectiveRGB[k + 1] = restRGB[k + 1] * (1 - w) + w; effectiveRGB[k + 2] = restRGB[k + 2] * (1 - w);
  }
}
/** a strap pulls only when stretched past its rest length (path length along the strap, not anchor distance) */
export function strapTension(lengthM, restLengthM, stretchVelocityMps, stiffnessNPerM = 180, dampingNsPerM = 1.5, maxN = 8) {
  const extension = lengthM - restLengthM; if (extension <= 0) return 0;
  return Math.min(maxN, Math.max(0, stiffnessNPerM * extension + dampingNsPerM * stretchVelocityMps));
}
export function skinCompressionMm(pressurePa, thicknessMm, cfg = DEFAULT_CONTACT) {
  return Math.max(0, Math.min(cfg.indentMaxMm, thicknessMm * .2)) * sat(pressurePa / Math.max(1, cfg.pressureScalePa));
}
