/** Turn a picture a quarter turn: dir 1 = right (clockwise), -1 = left. Keeps transparency. */
export const rotateImageUrl = (url: string, dir: 1 | -1): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => reject(new Error('load'));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalHeight;
      c.height = img.naturalWidth;
      const ctx = c.getContext('2d');
      if (!ctx) return reject(new Error('canvas'));
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((dir * Math.PI) / 2);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      const jpeg = /^data:image\/jpe?g/i.test(url);
      resolve(jpeg ? c.toDataURL('image/jpeg', 0.92) : c.toDataURL('image/webp', 0.92));
    };
    img.src = url;
  });
