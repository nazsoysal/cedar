// Shrinks a camera photo or screenshot before it is saved, and reads its main color.
import { photoColor } from './color.js';
const draw = (img, max) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c; };
const jpeg = async (c, q) => { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); c.width = c.height = 0; if (!b) throw new Error('shrink'); return b.arrayBuffer(); }; // emptying the canvas gives iOS its memory back
export async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode(); // Safari turns the photo the right way up here
    const s = document.createElement('canvas'); s.width = s.height = 56; const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 56, 56);
    const color = photoColor(x.getImageData(0, 0, 56, 56).data, 56, 56), full = await jpeg(draw(img, 1200), 0.8), thumb = await jpeg(draw(img, 480), 0.76);
    return { full, thumb, color, url: URL.createObjectURL(new Blob([thumb], { type: 'image/jpeg' })) };
  } finally { URL.revokeObjectURL(url); }
}
