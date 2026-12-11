import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { getRaqimDataset, saveRaqimDataset } from '../utils/raqimIndexedDb';

type SkyPixels = { width: number; height: number; data: Float32Array };
type StoredSky = SkyPixels & { id: string };

async function imagePixels(file: File): Promise<SkyPixels> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(512, image.naturalWidth);
    canvas.height = Math.max(1, Math.round(canvas.width / 2));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('تعذر قراءة ألوان الصورة');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const data = new Float32Array(pixels.length);
    const linear = Float32Array.from({ length: 256 }, (_, byte) =>
      byte <= 10 ? byte / (255 * 12.92) : ((byte / 255 + .055) / 1.055) ** 2.4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = linear[pixels[i]];
      data[i + 1] = linear[pixels[i + 1]];
      data[i + 2] = linear[pixels[i + 2]];
      data[i + 3] = 1;
    }
    return { width: canvas.width, height: canvas.height, data };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function panoramaPixels(file: File, exr: boolean): Promise<SkyPixels> {
  const loader = exr ? new EXRLoader().setOutputFormat(THREE.RGBAFormat) : new HDRLoader();
  const input = loader.setDataType(THREE.FloatType).parse(await file.arrayBuffer());
  if (!(input.data instanceof Float32Array) || input.data.length !== input.width * input.height * 4) {
    throw Error('تعذر قراءة ألوان البانوراما');
  }
  const width = Math.min(512, input.width);
  const height = Math.max(1, Math.round(width / 2));
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = Math.min(input.height - 1, Math.floor((y + .5) * input.height / height));
    const sourceRow = input.flipY ? row : input.height - 1 - row;
    for (let x = 0; x < width; x++) {
      const col = Math.min(input.width - 1, Math.floor((x + .5) * input.width / width));
      const from = (sourceRow * input.width + col) * 4;
      const to = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const value = input.data[from + channel];
        data[to + channel] = Number.isFinite(value) ? Math.min(65504, Math.max(0, value)) : 0;
      }
      data[to + 3] = 1;
    }
  }
  return { width, height, data };
}

export async function importStudioSky(file: File) {
  if (file.size > 100 * 1024 * 1024) throw Error('حجم الصورة يتجاوز 100 ميغابايت');
  const exr = /\.exr$/i.test(file.name);
  const pixels = exr || /\.hdr$/i.test(file.name) ? await panoramaPixels(file, exr) : await imagePixels(file);
  const id = crypto.randomUUID();
  await saveRaqimDataset<StoredSky>('studioSky', { id, ...pixels });
  return { id, name: file.name };
}

export async function loadStudioSky(id: string) {
  const sky = await getRaqimDataset<StoredSky>('studioSky');
  if (!sky || sky.id !== id) throw Error('صورة السماء غير متاحة على هذا الجهاز');
  const texture = new THREE.DataTexture(sky.data, sky.width, sky.height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}

export async function studioSkyThumbnail(id: string) {
  const sky = await getRaqimDataset<StoredSky>('studioSky');
  if (!sky || sky.id !== id) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 120;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  const thumbnail = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    const row = Math.floor(y * sky.height / canvas.height);
    for (let x = 0; x < canvas.width; x++) {
      const col = Math.floor(x * sky.width / canvas.width);
      const from = (row * sky.width + col) * 4;
      const to = (y * canvas.width + x) * 4;
      for (let c = 0; c < 3; c++) {
        thumbnail.data[to + c] = 255 * Math.max(0, sky.data[from + c]) ** (1 / 2.2);
      }
      thumbnail.data[to + 3] = 255;
    }
  }
  ctx.putImageData(thumbnail, 0, 0);
  return canvas.toDataURL('image/jpeg', .82);
}
