/** Read a picture she adds to a library and keep it light: at most `max` px on its long side, JPEG. */
export const compressPicture = (file: File, max = 1600): Promise<string> =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('read'));
    fr.onload = () => {
      const raw = String(fr.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('image'));
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(raw);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.86));
      };
      img.src = raw;
    };
    fr.readAsDataURL(file);
  });

/** Her library holds at most this many pictures of her own. */
export const USER_LIBRARY_MAX = 24;
