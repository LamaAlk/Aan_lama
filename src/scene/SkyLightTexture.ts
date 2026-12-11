import * as THREE from 'three';

export function makeSkyLightTexture(source: THREE.DataTexture, tint: THREE.Color, opacity: number, fill: THREE.Color) {
  const { data, width, height } = source.image as { data: Float32Array; width: number; height: number };
  const output = new Uint16Array(data.length);
  const red = tint.r * opacity, green = tint.g * opacity, blue = tint.b * opacity;
  const baseRed = fill.r * (1 - opacity), baseGreen = fill.g * (1 - opacity), baseBlue = fill.b * (1 - opacity);
  const white = THREE.DataUtils.toHalfFloat(1);
  const half = (value: number) => THREE.DataUtils.toHalfFloat(Math.min(65504, Math.max(0, value)));
  for (let i = 0; i < data.length; i += 4) {
    output[i] = half(data[i] * red + baseRed);
    output[i + 1] = half(data[i + 1] * green + baseGreen);
    output[i + 2] = half(data[i + 2] * blue + baseBlue);
    output[i + 3] = white;
  }
  const texture = new THREE.DataTexture(output, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.flipY = source.flipY;
  texture.needsUpdate = true;
  return texture;
}

/** Approximate the strongest upper-hemisphere lobe with one shadow-casting light. */
export function dominantSkyLight(source: THREE.DataTexture) {
  const { data, width, height } = source.image as { data: Float32Array; width: number; height: number };
  const step = Math.max(1, Math.floor(width / 32));
  const rows = Math.floor(height * .48);
  const peak = { energy: 0, x: width / 2, y: height / 3, red: 1, green: 1, blue: 1 };
  for (let top = 0; top < rows; top += step) for (let left = 0; left < width; left += step) {
    let energy = 0, x = 0, y = 0, red = 0, green = 0, blue = 0;
    for (let row = top; row < Math.min(top + step, rows); row++) {
      const area = Math.sin(Math.PI * (row + .5) / height);
      for (let col = left; col < Math.min(left + step, width); col++) {
        const i = (row * width + col) * 4;
        const r = data[i] * area, g = data[i + 1] * area, b = data[i + 2] * area;
        const luminance = .2126 * r + .7152 * g + .0722 * b;
        energy += luminance;
        x += (col + .5) * luminance; y += (row + .5) * luminance;
        red += r; green += g; blue += b;
      }
    }
    if (energy > peak.energy) Object.assign(peak, { energy, x: x / energy, y: y / energy, red, green, blue });
  }
  const azimuth = (peak.x / width - .5) * Math.PI * 2;
  const elevation = THREE.MathUtils.clamp((.5 - peak.y / height) * Math.PI, .39, 1.22);
  const direction = new THREE.Vector3(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));
  const max = Math.max(peak.red, peak.green, peak.blue, .0001);
  const color = new THREE.Color(peak.red / max, peak.green / max, peak.blue / max);
  return { direction, color };
}
