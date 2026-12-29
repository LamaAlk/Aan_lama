import QRCode from 'qrcode';
import jsQR from 'jsqr';

// 7-character account codes: capital letters and digits, without look-alikes (0/O, 1/I/L).
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const USER_CODE_LENGTH = 7;

export function secureRandomInt(max: number): number {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    // Rejection sampling keeps every character equally likely.
    const limit = Math.floor(0x100000000 / max) * max;
    const arr = new Uint32Array(1);
    do {
      window.crypto.getRandomValues(arr);
    } while (arr[0] >= limit);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

/** Generates a random 7-character account code, mixing letters and digits. */
export function generateRandomUserCode(): string {
  for (;;) {
    let code = '';
    for (let i = 0; i < USER_CODE_LENGTH; i++) {
      code += CODE_ALPHABET[secureRandomInt(CODE_ALPHABET.length)];
    }
    if (/[A-Z]/.test(code) && /[0-9]/.test(code)) return code;
  }
}

/** كود لمى المميز: الوحيد من أربعة أحرف. حسابها محفوظ في القاعدة بكوده الأصلي، والتحويل بينهما هنا فقط. */
const OWNER_CODE = 'Lama';
const OWNER_STORED_CODE = 'K4QG4QC';
export const isOwnerCode = (code: string) => [OWNER_CODE.toUpperCase(), OWNER_STORED_CODE].includes(normalizeCode(code || ''));
/** ما يظهر للناس. */
export const shownCode = (code: string) => (code === OWNER_STORED_CODE ? OWNER_CODE : code);
/** ما يُرسل للقاعدة. */
export const storedCode = (code: string) => (isOwnerCode(code) ? OWNER_STORED_CODE : code);

export function isValidUserCode(code: string): boolean {
  if (isOwnerCode(code)) return true;
  return new RegExp(`^[${CODE_ALPHABET}]{${USER_CODE_LENGTH}}$`).test((code || '').toUpperCase());
}

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Encodes user code & name into QR payload for sharing & scanning.
 */
export function encodeFriendPayload(code: string, name: string): string {
  const cleanCode = normalizeCode(code);
  const cleanName = name.trim().replace(/\|/g, ' ');
  return `LAMA_FRIEND|${cleanCode}|${cleanName}`;
}

/**
 * Parses decoded QR text into { code, name }.
 */
export function decodeFriendPayload(raw: string): { code: string; name: string } | null {
  const text = (raw || '').trim();
  if (!text) return null;

  if (text.startsWith('LAMA_FRIEND|')) {
    const parts = text.split('|');
    const code = normalizeCode(parts[1] || '');
    const name = (parts.slice(2).join('|') || '').trim();
    if (code) {
      return { code, name: name || code };
    }
  }

  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed.code === 'string') {
      const code = normalizeCode(parsed.code);
      return { code, name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : code };
    }
  } catch {
    // not JSON
  }

  if (isOwnerCode(text)) return { code: normalizeCode(text), name: OWNER_CODE };

  // Bare 7-character code, optionally followed by a name: "K7M2Q9X" or "K7M2Q9X | الاسم"
  const codeWithName = text.match(/^([A-Za-z0-9]{7})(?:[\s|:]+(.+))?$/);
  if (codeWithName && isValidUserCode(codeWithName[1])) {
    const code = normalizeCode(codeWithName[1]);
    return { code, name: (codeWithName[2] || code).trim() };
  }

  // Match RAQIM ID with optional name: "RAQIM#7K4@M9!2 | الاسم" or bare "RAQIM#7K4@M9!2"
  const raqimWithName = text.match(/^(RAQIM[^\s|:]+)[\s|:]+(.+)$/i);
  if (raqimWithName) {
    return { code: normalizeCode(raqimWithName[1]), name: raqimWithName[2].trim() };
  }

  const raqimBare = text.match(/^(RAQIM[^\s|]+)$/i);
  if (raqimBare) {
    const code = normalizeCode(raqimBare[1]);
    return { code, name: code };
  }

  // Legacy fallback for "QK-XXXXXX:Name" or "QK-XXXXXX"
  const match = text.match(/^(QK-[A-Z0-9]{4,10})(?:[\s:|/-]+(.+))?$/i);
  if (match) {
    const code = normalizeCode(match[1]);
    return { code, name: (match[2] || code).trim() };
  }

  return null;
}

/**
 * Generates a crisp data URL for the user's scannable QR code.
 */
export async function generateUserQrDataUrl(
  code: string,
  name: string,
  darkColor = '#18181B',
  lightColor = '#FFFFFF'
): Promise<string> {
  const payload = encodeFriendPayload(code, name);
  return QRCode.toDataURL(payload, {
    width: 360,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: darkColor,
      light: lightColor,
    },
  });
}

/**
 * Generates deterministic 1D barcode bar widths for visual barcode aesthetic alongside QR.
 */
export function getLinearBarcodeBars(code: string): number[] {
  const normalized = normalizeCode(code || '0000000');
  const bars: number[] = [2, 1, 2, 1];
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    bars.push(((ch >> 4) & 3) + 1);
    bars.push((ch & 3) + 1);
    bars.push(((ch >> 2) & 2) + 1);
    bars.push(1);
  }
  bars.push(2, 1, 2);
  return bars;
}

/**
 * Decodes a friend's QR code directly from a screenshot / photo uploaded from the album.
 * Runs multiple crops/resolutions via jsQR so screenshots from phones decode reliably.
 */
export async function decodeQrFromImageFile(
  file: File
): Promise<{ code: string; name: string; raw: string } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر فتح الصورة المختارة'));
      el.src = url;
    });

    const tryRegion = (
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      targetMax = 1100
    ): string | null => {
      const scale = Math.min(1, targetMax / Math.max(sw, sh));
      const w = Math.max(1, Math.round(sw * scale));
      const h = Math.max(1, Math.round(sh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(imageData.data, w, h, {
        inversionAttempts: 'attemptBoth',
      });
      return decoded?.data || null;
    };

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;

    const attempts: [number, number, number, number, number][] = [
      [0, 0, iw, ih, 1400],
      [0, 0, iw, ih, 900],
      [iw * 0.1, ih * 0.1, iw * 0.8, ih * 0.8, 1000],
      [iw * 0.15, ih * 0.15, iw * 0.7, ih * 0.7, 900],
      [0, ih * 0.2, iw, ih * 0.65, 1000],
      [0, 0, iw, ih * 0.6, 1000],
      [0, ih * 0.4, iw, ih * 0.6, 1000],
    ];

    for (const [sx, sy, sw, sh, maxDim] of attempts) {
      const raw = tryRegion(sx, sy, sw, sh, maxDim);
      if (raw) {
        const parsed = decodeFriendPayload(raw);
        if (parsed) {
          return { ...parsed, raw };
        }
      }
    }

    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Generates and downloads a crisp PNG Barcode + QR Share Card ready to save to the photo album.
 */
export async function downloadUserBarcodeCardPng(
  code: string,
  name: string,
  isDark = false
): Promise<void> {
  const cleanCode = normalizeCode(code);
  const cleanName = name.trim();
  const payload = encodeFriendPayload(cleanCode, cleanName);

  const W = 680;
  const H = 880;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = isDark ? '#0B0F12' : '#FAF9F6';
  const surface = isDark ? '#161F28' : '#FFFFFF';
  const border = isDark ? '#232E3A' : '#E4E4E7';
  const text = isDark ? '#F8FAFC' : '#18181B';
  const muted = isDark ? '#94A3B8' : '#71717A';
  const emerald = '#10B981';

  // Background + subtle dot grid
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(24,24,27,0.07)';
  for (let gx = 20; gx < W; gx += 28) {
    for (let gy = 20; gy < H; gy += 28) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Main Card
  const cardX = 56;
  const cardY = 56;
  const cardW = W - 112;
  const cardH = H - 112;
  ctx.fillStyle = surface;
  ctx.strokeStyle = border;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 32);
  ctx.fill();
  ctx.stroke();

  // Top emerald bar
  ctx.fillStyle = emerald;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, 14, [32, 32, 0, 0]);
  ctx.fill();

  // Title
  ctx.textAlign = 'center';
  ctx.fillStyle = emerald;
  ctx.font = 'bold 18px Tajawal, sans-serif';
  ctx.fillText('بطاقة الإضافة • آن', W / 2, cardY + 64);

  // User Name
  ctx.fillStyle = text;
  ctx.font = 'bold 34px Tajawal, sans-serif';
  ctx.fillText(cleanName, W / 2, cardY + 122);

  // Code Pill
  ctx.fillStyle = isDark ? '#111720' : '#F4F6F5';
  ctx.strokeStyle = emerald;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 140, cardY + 148, 280, 52, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = text;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(cleanCode, W / 2, cardY + 183);

  // QR Code Box (always white backing for reliable scanning)
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, payload, {
    width: 310,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#18181B', light: '#FFFFFF' },
  });

  const qrBoxSize = 330;
  const qrX = (W - qrBoxSize) / 2;
  const qrY = cardY + 228;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(qrX, qrY, qrBoxSize, qrBoxSize, 24);
  ctx.fill();
  ctx.stroke();
  ctx.drawImage(qrCanvas, qrX + 10, qrY + 10, 310, 310);

  // 1D Barcode Strip underneath QR
  const bars = getLinearBarcodeBars(cleanCode);
  const unit = 4;
  const totalUnits = bars.reduce((a, b) => a + b, 0);
  const barcodeW = totalUnits * unit;
  let bx = (W - barcodeW) / 2;
  const by = qrY + qrBoxSize + 32;

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect((W - (barcodeW + 44)) / 2, by - 12, barcodeW + 44, 72, 12);
  ctx.fill();

  bars.forEach((wUnits, idx) => {
    const bw = wUnits * unit;
    if (idx % 2 === 0) {
      ctx.fillStyle = '#18181B';
      ctx.fillRect(bx, by, bw, 46);
    }
    bx += bw;
  });

  // Footer instructions
  ctx.fillStyle = muted;
  ctx.font = '600 16px Tajawal, sans-serif';
  ctx.fillText('ارفع هذه الصورة من الألبوم أو امسح الباركود', W / 2, cardY + cardH - 58);
  ctx.font = '500 13px Tajawal, sans-serif';
  ctx.fillText('أضفني في آن بمسح الباركود أو كتابة الكود', W / 2, cardY + cardH - 28);

  const link = document.createElement('a');
  link.download = `Lama_Barcode_${cleanCode}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
