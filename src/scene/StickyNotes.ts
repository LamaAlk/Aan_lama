import * as THREE from 'three';

/** A square paper note whose free (lower) edge curls away from the surface it is stuck to. */
export function stickyNote(color: THREE.ColorRepresentation, size = .42, curl = .05, seed = 0) {
  const geometry = new THREE.PlaneGeometry(size, size, 14, 14);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    // 0 at the glued top strip, 1 at the free bottom edge.
    const free = THREE.MathUtils.clamp((size * .32 - y) / (size * .82), 0, 1);
    const twist = 1 + .35 * Math.sin(seed * 2.1 + x / size * Math.PI);
    position.setZ(i, curl * free * free * twist);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshPhysicalMaterial({
    color, roughness: .78, sheen: .35, sheenRoughness: .8, sheenColor: new THREE.Color(color).offsetHSL(0, -.2, .15),
    side: THREE.DoubleSide,
  });
  const note = new THREE.Mesh(geometry, material);
  note.castShadow = true;
  note.receiveShadow = true;
  note.name = 'sticky-note';
  return note;
}
