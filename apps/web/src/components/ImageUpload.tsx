import { useEffect, useRef, useState, type DragEvent } from "react";
import { ImagePlus } from "lucide-react";

import {
  ACCEPTED_IMAGE_TYPES,
  MAX_UPLOAD_MB,
  cloudinaryReady,
  optimizeImage,
  uploadImage,
  validateImageFile,
  type UploadedImage,
} from "../lib/cloudinary";

type ImageUploadProps = {
  /** Current image URL ("" when there is none). */
  value: string;
  onChange: (url: string) => void;
  /** Called after a successful upload with the full details (public id, size, type). */
  onUploaded?: (image: UploadedImage) => void;
  /** Lets the parent form disable Save while a file is still uploading. */
  onBusyChange?: (busy: boolean) => void;
  label?: string;
  /** Used for the preview's alt text. */
  alt?: string;
  /** "square" suits portraits, "wide" suits posters and covers. */
  shape?: "square" | "wide";
  hint?: string;
  /** Optional Cloudinary folder. Leave unset to let the upload preset decide. */
  folder?: string;
  disabled?: boolean;
};

const inputClass =
  "w-full rounded-xl border border-[#e5eae6] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/15";

function Preview({
  src,
  alt,
  shape,
}: {
  src: string;
  alt: string;
  shape: "square" | "wide";
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  const size = shape === "wide" ? "h-[72px] w-32" : "h-[72px] w-[72px]";

  if (!src || failed) {
    return (
      <div
        className={`${size} flex shrink-0 items-center justify-center rounded-2xl bg-[#edf6f0] text-[#087443]`}
      >
        <ImagePlus size={26} />
      </div>
    );
  }

  return (
    <img
      src={shape === "wide" ? optimizeImage(src, 256, 144) : optimizeImage(src, 144, 144)}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${size} shrink-0 rounded-2xl object-cover object-top`}
    />
  );
}

/**
 * Drag-and-drop image field that uploads straight to Cloudinary and returns the image URL.
 * Falls back to a plain "paste a URL" input when Cloudinary is not configured.
 */
export default function ImageUpload({
  value,
  onChange,
  onUploaded,
  onBusyChange,
  label = "Image",
  alt = "Preview",
  shape = "square",
  hint,
  folder,
  disabled = false,
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<(() => void) | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  // Cancel an in-flight upload if the form is closed.
  useEffect(() => () => abortRef.current?.(), []);

  async function handleFile(file: File | undefined) {
    if (!file || disabled) return;

    const problem = validateImageFile(file);
    if (problem) {
      setError(problem);
      return;
    }

    setError("");
    const upload = uploadImage(file, { onProgress: setProgress, folder });
    abortRef.current = upload.abort;
    setProgress(0);
    onBusyChange?.(true);

    try {
      const uploaded = await upload.promise;
      onChange(uploaded.url);
      onUploaded?.(uploaded);
    } catch (uploadError) {
      if (!(uploadError instanceof DOMException && uploadError.name === "AbortError")) {
        setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
      }
    } finally {
      abortRef.current = null;
      setProgress(null);
      onBusyChange?.(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  }

  const uploading = progress !== null;

  /* Cloudinary not configured: keep the form usable with a pasted URL. */
  if (!cloudinaryReady) {
    return (
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">{label} URL</label>
        <input
          type="url"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="https://…"
          disabled={disabled}
          className={inputClass}
        />
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
          Direct uploads are off. Add <code>VITE_CLOUDINARY_CLOUD_NAME</code> and{" "}
          <code>VITE_CLOUDINARY_UPLOAD_PRESET</code> to your <code>.env</code> and restart the dev
          server.
        </p>
      </div>
    );
  }

  return (
    <div>
      <span className="mb-2 block text-sm font-medium text-gray-700">{label}</span>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex items-center gap-4 rounded-2xl border border-dashed p-4 transition ${
          dragging ? "border-[#087443] bg-[#eaf5ee]" : "border-[#cfdcd2] bg-[#fafcfa]"
        }`}
      >
        <Preview src={value} alt={alt} shape={shape} />

        <div className="min-w-0 flex-1">
          {uploading ? (
            <>
              <p className="text-sm font-medium text-[#17251d]">Uploading… {progress}%</p>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e3ece5]"
                role="progressbar"
                aria-valuenow={progress ?? 0}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Upload progress"
              >
                <div
                  className="h-full rounded-full bg-[#087443] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => abortRef.current?.()}
                className="mt-2 text-xs font-semibold text-gray-500 hover:text-red-600"
              >
                Cancel upload
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-[#17251d]">
                {value ? "Image uploaded" : "Drag an image here, or choose one"}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {hint ?? `JPG, PNG or WebP, up to ${MAX_UPLOAD_MB} MB.`}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => inputRef.current?.click()}
                  className="rounded-lg border border-[#d5e3d8] px-3 py-1.5 text-xs font-semibold text-[#087443] hover:bg-[#eaf5ee] disabled:opacity-50"
                >
                  {value ? "Replace image" : "Choose image"}
                </button>
                {value && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange("")}
                    className="rounded-lg border border-[#e5eae6] px-3 py-1.5 text-xs font-semibold text-gray-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}