/**
 * Cloudinary helpers (unsigned, browser-direct uploads).
 *
 * .env (restart Vite after editing):
 *   VITE_CLOUDINARY_CLOUD_NAME=bokvyljl
 *   VITE_CLOUDINARY_UPLOAD_PRESET=jccf_executives
 *   VITE_CLOUDINARY_FOLDER=            (optional, usually blank: the preset decides)
 *
 * Never put the API secret or CLOUDINARY_URL in a VITE_ variable.
 */

export const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
export const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;
const DEFAULT_FOLDER = (import.meta.env.VITE_CLOUDINARY_FOLDER as string | undefined) ?? "";

export const cloudinaryReady = Boolean(CLOUD_NAME && UPLOAD_PRESET);

export const MAX_UPLOAD_MB = 5;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Adds a crop/format/quality transformation to a Cloudinary delivery URL.
 * Non-Cloudinary URLs, and URLs that already carry a transformation, are returned unchanged.
 * Pass a height to crop to an exact size; omit it to only limit the width.
 */
export function optimizeImage(url: string, width: number, height?: number) {
  if (!url || !url.includes("res.cloudinary.com")) return url;
  const transformation = height
    ? `c_fill,g_auto,w_${width},h_${height},f_auto,q_auto`
    : `c_limit,w_${width},f_auto,q_auto`;
  return url.replace(/\/upload\/(v\d+\/)/, `/upload/${transformation}/$1`);
}

/** Returns an error message, or null when the file is fine. */
export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return "Please choose a JPG, PNG or WebP image.";
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
    return `That image is larger than ${MAX_UPLOAD_MB} MB. Please choose a smaller one.`;
  }
  return null;
}

export type UploadedImage = {
  /** Public https delivery URL. */
  url: string;
  /** Cloudinary public id, e.g. "jccf/executives/abc123". */
  publicId: string;
  bytes: number;
  /** "jpg", "png" or "webp". */
  format: string;
  mimeType: string;
};

export function uploadImage(
  file: File,
  options: { onProgress?: (percent: number) => void; folder?: string } = {},
) {
  const request = new XMLHttpRequest();

  const promise = new Promise<UploadedImage>((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("upload_preset", UPLOAD_PRESET as string);
    const folder = options.folder ?? DEFAULT_FOLDER;
    if (folder) body.append("folder", folder);

    request.open("POST", `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`);

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        options.onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    };

    request.onload = () => {
      try {
        const response = JSON.parse(request.responseText);
        if (request.status >= 200 && request.status < 300 && response.secure_url) {
          const format = String(response.format ?? "").toLowerCase();
          resolve({
            url: response.secure_url as string,
            publicId: String(response.public_id ?? ""),
            bytes: Number(response.bytes ?? file.size),
            format,
            mimeType: `image/${format === "jpg" ? "jpeg" : format}`,
          });
        } else {
          reject(new Error(response?.error?.message ?? "Upload failed. Please try again."));
        }
      } catch {
        reject(new Error("Upload failed. Please try again."));
      }
    };
    request.onerror = () =>
      reject(new Error("Network error while uploading. Check your connection."));
    request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));

    request.send(body);
  });

  return { promise, abort: () => request.abort() };
}