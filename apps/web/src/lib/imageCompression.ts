export interface ImageCompressionOptions {
  maxDim?: number;
  mimeType?: 'image/jpeg' | 'image/webp';
  quality?: number;
  /** Skip canvas re-encoding when file is already below this byte threshold and JPEG/PNG/WebP. */
  skipIfUnderBytes?: number;
  /** Optional canvas fill color before drawing (useful when converting transparent PNGs). */
  fillBackground?: string;
  /** If true, resolve with raw dataUrl on image decode error instead of rejecting. */
  fallbackToRawOnError?: boolean;
  readErrorMessage?: string;
  invalidImageErrorMessage?: string;
}

/**
 * Compresses an uploaded image File to a bounded Data URL and immediately
 * releases canvas backing-store dimensions to prevent mobile GPU memory retention.
 */
export async function compressImageToDataUrl(
  file: File,
  options: ImageCompressionOptions = {},
): Promise<string> {
  const {
    maxDim = 1200,
    mimeType = 'image/jpeg',
    quality = 0.78,
    skipIfUnderBytes,
    fillBackground,
    fallbackToRawOnError = false,
    readErrorMessage = 'Failed to read selected image.',
    invalidImageErrorMessage = 'Invalid image file.',
  } = options;

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(readErrorMessage));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

  if (
    skipIfUnderBytes &&
    file.size <= skipIfUnderBytes &&
    /^data:image\/(jpeg|png|webp)/i.test(rawDataUrl)
  ) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onerror = () => {
      if (fallbackToRawOnError) {
        resolve(rawDataUrl);
      } else {
        reject(new Error(invalidImageErrorMessage));
      }
    };
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        canvas.width = 0;
        canvas.height = 0;
        resolve(rawDataUrl);
        return;
      }
      if (fillBackground) {
        ctx.fillStyle = fillBackground;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);
      const output = canvas.toDataURL(mimeType, quality);
      // Release canvas GPU/backing-store memory promptly on mobile browsers
      canvas.width = 0;
      canvas.height = 0;
      resolve(output);
    };
    img.src = rawDataUrl;
  });
}
