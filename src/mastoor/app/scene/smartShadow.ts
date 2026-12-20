import * as THREE from 'three';

/**
 * الظل الذكي: قوة الظل تتغير حسب خامة المجسم.
 * الخامة الخشنة (جلد، ورق، خشب) تأخذ الظل كاملاً، والخامة الملساء أو المعدنية تأخذ ظلاً أخف
 * لأنها تعكس الضوء المحيط. يُطبَّق على ضوء الظل المباشر فقط، ويتراكب فوق أي معالجة سابقة للخامة.
 */
const SHADOW_RE =
  /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? ((?:getShadow|getPointShadow)\([^;]*?\)) : 1\.0;/g;

let patchedChunk: string | null | undefined;

function getPatchedChunk(): string | null {
  if (patchedChunk !== undefined) return patchedChunk;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  patchedChunk = SHADOW_RE.test(src)
    ? src.replace(
        SHADOW_RE,
        'directLight.color *= ( directLight.visible && receiveShadow ) ? mix( 1.0, $1, uSmartShadowK ) : 1.0;'
      )
    : null;
  SHADOW_RE.lastIndex = 0;
  return patchedChunk;
}

export function smartShadowStrength(mat: THREE.MeshStandardMaterial): number {
  const rough = THREE.MathUtils.clamp(mat.roughness ?? 0.8, 0, 1);
  const metal = THREE.MathUtils.clamp(mat.metalness ?? 0, 0, 1);
  const clearcoat = (mat as THREE.MeshPhysicalMaterial).clearcoat ?? 0;
  const k = 0.55 + 0.45 * rough * (1 - 0.5 * metal) - 0.12 * clearcoat;
  return THREE.MathUtils.clamp(k, 0.5, 1);
}

function patchMaterial(mat: THREE.MeshStandardMaterial) {
  if (mat.userData.smartShadow) return;
  const chunk = getPatchedChunk();
  if (!chunk) return;
  mat.userData.smartShadow = true;
  const k = smartShadowStrength(mat);
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : prev.toString();
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms.uSmartShadowK = { value: k };
    shader.fragmentShader = `uniform float uSmartShadowK;\n${shader.fragmentShader}`.replace(
      '#include <lights_fragment_begin>',
      chunk
    );
  };
  mat.customProgramCacheKey = () => `${prevKey}|smartShadow${k.toFixed(2)}`;
  mat.needsUpdate = true;
}

export function applySmartShadow(scene: THREE.Object3D) {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        patchMaterial(m as THREE.MeshStandardMaterial);
      }
    }
  });
}
