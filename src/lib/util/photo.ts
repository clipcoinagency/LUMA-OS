// Turns a picked image into a small JPEG data-URL so it can live inside a record (vision board polaroids).
// Everything stays on the device: the file is decoded and redrawn in a canvas, nothing is uploaded.
export const MAX_PHOTO_FILE_BYTES = 25 * 1024 * 1024;

/** Largest side of the stored picture, in pixels (a polaroid never shows more than ~300). */
const SIDE = 480;

/** Centre-crops to a square, scales to SIDE and returns a JPEG data-URL (about 20–50 KB). Throws a readable message on failure. */
export async function photoToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file.');
  if (file.size > MAX_PHOTO_FILE_BYTES) throw new Error('That picture is too large — pick one under 25 MB.');
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('That picture could not be opened.'); }
  try {
    const side = Math.min(bmp.width, bmp.height);
    const out = Math.min(SIDE, side);
    const canvas = document.createElement('canvas');
    canvas.width = out; canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('That picture could not be processed.');
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally { bmp.close(); }
}
