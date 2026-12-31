export const ALLOWED_LOGO_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
];

export const MAX_LOGO_INPUT_BYTES = 2 * 1024 * 1024; // 2 MB upload cap before resize
export const MAX_LOGO_DATA_URL_LENGTH = 512 * 1024; // 512 KB persisted cap

export interface LogoValidationResult {
  valid: boolean;
  error?: string;
}

export function validateLogoFile(file: {
  type: string;
  size: number;
  name: string;
}): LogoValidationResult {
  const lower = file.name.toLowerCase();
  const hasAllowedExt =
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.svg');

  if (!ALLOWED_LOGO_TYPES.includes(file.type) && !hasAllowedExt) {
    return {
      valid: false,
      error: 'Upload a PNG, JPG, WebP, or SVG logo image.',
    };
  }
  if (file.size > MAX_LOGO_INPUT_BYTES) {
    return {
      valid: false,
      error: 'Logo file must be 2 MB or smaller.',
    };
  }
  return { valid: true };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Validates and normalizes an uploaded firm or client logo into a compact
 * browser-local data URL suitable for cover pages, running headers, and DOCX exports.
 * Large raster images are downscaled proportionally to keep localStorage fast.
 */
export async function processLogoUpload(file: File): Promise<string> {
  const check = validateLogoFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'Unsupported logo file.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  if (isSvg) {
    if (rawDataUrl.length > MAX_LOGO_DATA_URL_LENGTH) {
      throw new Error('SVG logo is too large. Please upload a smaller image.');
    }
    return rawDataUrl;
  }

  if (typeof document === 'undefined') {
    return rawDataUrl;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 480;
      const maxH = 180;
      const srcW = img.naturalWidth || maxW;
      const srcH = img.naturalHeight || maxH;
      const scale = Math.min(1, maxW / srcW, maxH / srcH);
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }

      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const pngDataUrl = canvas.toDataURL('image/png');
      if (pngDataUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
        resolve(pngDataUrl);
      } else {
        const webpUrl = canvas.toDataURL('image/webp', 0.85);
        if (webpUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
          resolve(webpUrl);
        } else {
          reject(new Error('Logo image is still too large after resizing.'));
        }
      }
    };
    img.onerror = () => reject(new Error('Could not decode the uploaded logo.'));
    img.src = rawDataUrl;
  });
}
