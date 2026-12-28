import React, { useRef, useState } from 'react';
import { Camera, CheckCircle2, FileText, Loader2, X } from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';

interface CollectionProofInputProps {
  uploadEndpoint: string;
  note: string;
  onNoteChange: (val: string) => void;
  photoUrl: string | null;
  onPhotoUrlChange: (url: string | null) => void;
  disabled?: boolean;
}

const QUICK_NOTE_CHIPS = [
  '1 bag',
  '2 bags',
  'Stain noted',
  'Delicate / Silk',
  'Hanger / Cover',
];

async function compressProofImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Please select a valid JPEG, PNG, or WebP photo.'));
      img.onload = () => {
        const maxDim = 1200;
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
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const CollectionProofInput: React.FC<CollectionProofInputProps> = ({
  uploadEndpoint,
  note,
  onNoteChange,
  photoUrl,
  onPhotoUrlChange,
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleAppendChip = (chip: string) => {
    const trimmed = note.trim();
    if (!trimmed) {
      onNoteChange(chip);
      return;
    }
    if (trimmed.toLowerCase().includes(chip.toLowerCase())) return;
    onNoteChange(`${trimmed}, ${chip}`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadError(null);
    try {
      const dataUrl = await compressProofImage(file);
      const res = await apiFetch(uploadEndpoint, {
        method: 'POST',
        suppress401Log: true,
        body: JSON.stringify({
          dataUrl,
          fileName: file.name || 'pickup-proof.jpg',
        }),
      });
      if (!res?.url) {
        throw new Error('Photo upload did not return an image URL.');
      }
      onPhotoUrlChange(String(res.url));
    } catch (err: any) {
      setUploadError(err?.message || 'Could not upload photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800">
          <FileText className="w-3.5 h-3.5 text-[#4F46E5]" />
          <span>Collection Note &amp; Photo Proof</span>
        </span>
        <span className="text-[10px] font-semibold text-slate-400">Shared with store</span>
      </div>

      {/* Quick-tap chips for one-hand mobile entry */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_NOTE_CHIPS.map((chip) => {
          const selected = note.toLowerCase().includes(chip.toLowerCase());
          return (
            <button
              key={chip}
              type="button"
              disabled={disabled}
              onClick={() => handleAppendChip(chip)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                selected
                  ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4338CA]'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              + {chip}
            </button>
          );
        })}
      </div>

      <textarea
        rows={2}
        value={note}
        disabled={disabled}
        maxLength={400}
        onChange={(e) => onNoteChange(e.target.value)}
        placeholder="Piece count or condition notes (e.g. 5 shirts + 1 saree in blue bag, ink mark on collar)"
        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5] resize-none"
      />

      {/* Photo Proof Upload / Preview */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      {photoUrl ? (
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-slate-200">
          <a
            href={photoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100 block"
          >
            <img
              src={photoUrl}
              alt="Collected laundry proof"
              className="w-full h-full object-cover"
            />
          </a>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Photo proof attached</span>
            </p>
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              className="block text-[10px] font-semibold text-[#4F46E5] hover:underline mt-0.5"
            >
              Retake photo
            </button>
          </div>
          <button
            type="button"
            disabled={disabled || uploading}
            aria-label="Remove proof photo"
            onClick={() => onPhotoUrlChange(null)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2.5 px-3 rounded-xl bg-white border border-dashed border-slate-300 hover:border-[#4F46E5] hover:bg-[#EEF2FF]/40 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition"
        >
          {uploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
              <span>Uploading photo...</span>
            </>
          ) : (
            <>
              <Camera className="w-4 h-4 text-[#4F46E5]" />
              <span>Take / Upload Bag Photo Proof</span>
            </>
          )}
        </button>
      )}

      {uploadError && (
        <p className="text-[11px] font-semibold text-rose-600">{uploadError}</p>
      )}
    </div>
  );
};
