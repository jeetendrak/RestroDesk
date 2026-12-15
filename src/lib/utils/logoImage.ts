export const LOGO_DESIGNATED_PX = 256;
export const LOGO_MIN_PX = 128;
export const LOGO_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const LOGO_MAX_STORAGE_CHARS = 250_000;

export const SUPPORTED_LOGO_ACCEPT =
  'image/*,.jpg,.jpeg,.png,.webp,.svg,.gif,.avif,.bmp,.ico';

export const SUPPORTED_LOGO_FORMATS_LABEL =
  'JPG, JPEG, PNG, WebP, SVG, GIF, AVIF, BMP, ICO';

const SUPPORTED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'svg',
  'gif',
  'avif',
  'bmp',
  'ico',
]);

export function isValidLogoSource(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > LOGO_MAX_STORAGE_CHARS) return false;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface ProcessedLogoResult {
  dataUrl: string;
  originalWidth: number;
  originalHeight: number;
  outputSize: number;
  isBelowMinSize: boolean;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = src;
  });
}

export async function processLogoFileToDataUrl(file: File): Promise<ProcessedLogoResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const hasImageMime = file.type.startsWith('image/');
  if (!hasImageMime && !SUPPORTED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file format. Please upload ${SUPPORTED_LOGO_FORMATS_LABEL}.`);
  }

  if (file.size > LOGO_MAX_FILE_BYTES) {
    throw new Error('Logo file is too large. Maximum allowed upload size is 5 MB.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const originalWidth = img.naturalWidth || LOGO_DESIGNATED_PX;
  const originalHeight = img.naturalHeight || LOGO_DESIGNATED_PX;
  const isSvg = file.type === 'image/svg+xml' || ext === 'svg';
  const isBelowMinSize =
    !isSvg && (originalWidth < LOGO_MIN_PX || originalHeight < LOGO_MIN_PX);

  const canvas = document.createElement('canvas');
  canvas.width = LOGO_DESIGNATED_PX;
  canvas.height = LOGO_DESIGNATED_PX;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable to process the logo.');
  }

  ctx.clearRect(0, 0, LOGO_DESIGNATED_PX, LOGO_DESIGNATED_PX);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const scale = Math.min(LOGO_DESIGNATED_PX / originalWidth, LOGO_DESIGNATED_PX / originalHeight);
  const drawWidth = Math.max(1, Math.round(originalWidth * scale));
  const drawHeight = Math.max(1, Math.round(originalHeight * scale));
  const offsetX = Math.floor((LOGO_DESIGNATED_PX - drawWidth) / 2);
  const offsetY = Math.floor((LOGO_DESIGNATED_PX - drawHeight) / 2);

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);

  let dataUrl = canvas.toDataURL('image/png');
  if (dataUrl.length > 120_000) {
    const webp = canvas.toDataURL('image/webp', 0.88);
    if (webp.startsWith('data:image/webp') && webp.length < dataUrl.length) {
      dataUrl = webp;
    }
  }
  if (dataUrl.length > LOGO_MAX_STORAGE_CHARS) {
    const jpegCanvas = document.createElement('canvas');
    jpegCanvas.width = LOGO_DESIGNATED_PX;
    jpegCanvas.height = LOGO_DESIGNATED_PX;
    const jctx = jpegCanvas.getContext('2d');
    if (jctx) {
      jctx.fillStyle = '#FFFFFF';
      jctx.fillRect(0, 0, LOGO_DESIGNATED_PX, LOGO_DESIGNATED_PX);
      jctx.drawImage(canvas, 0, 0);
      dataUrl = jpegCanvas.toDataURL('image/jpeg', 0.85);
    }
  }

  if (dataUrl.length > LOGO_MAX_STORAGE_CHARS) {
    throw new Error('Processed logo exceeds storage limit. Please try a simpler image.');
  }

  return {
    dataUrl,
    originalWidth,
    originalHeight,
    outputSize: LOGO_DESIGNATED_PX,
    isBelowMinSize,
  };
}
