import React, { useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, X } from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';
import { compressImageToDataUrl } from '../../lib/imageCompression';

interface CollectionProofInputProps {
  uploadEndpoint: string;
  note: string;
  onNoteChange: (val: string) => void;
  photoUrl: string | null;
  onPhotoUrlChange: (url: string | null) => void;
  disabled?: boolean;
}

const QUICK_NOTE_CHIPS = ['1 bag', '2 bags', 'Stain noted', 'Delicate / Silk'];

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

  const handleToggleChip = (chip: string) => {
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
      const dataUrl = await compressImageToDataUrl(file, {
        maxDim: 1200,
        mimeType: 'image/jpeg',
        quality: 0.78,
        readErrorMessage: 'Could not read the selected photo.',
        invalidImageErrorMessage: 'Please select a valid JPEG, PNG, or WebP photo.',
      });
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
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      {/* Compact Note Input + Inline Camera Button */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={note}
          disabled={disabled}
          maxLength={400}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="Add bag note (e.g. 5 shirts, blue bag)..."
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/90 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#4F46E5]/15 focus:border-[#4F46E5] transition"
        />

        {!photoUrl && (
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => fileInputRef.current?.click()}
            title="Take bag photo proof"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200/90 hover:border-indigo-200 text-slate-700 hover:text-[#4F46E5] text-xs font-semibold shrink-0 disabled:opacity-60 transition"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4F46E5]" />
            ) : (
              <Camera className="w-3.5 h-3.5 text-[#4F46E5]" />
            )}
            <span>{uploading ? 'Saving' : 'Photo'}</span>
          </button>
        )}
      </div>

      {/* Quick-tap chips */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_NOTE_CHIPS.map((chip) => {
          const selected = note.toLowerCase().includes(chip.toLowerCase());
          return (
            <button
              key={chip}
              type="button"
              disabled={disabled}
              onClick={() => handleToggleChip(chip)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                selected
                  ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4338CA]'
                  : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
              }`}
            >
              + {chip}
            </button>
          );
        })}
      </div>

      {/* Compact Photo Preview when attached */}
      {photoUrl && (
        <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
          <a
            href={photoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-9 h-9 rounded-lg overflow-hidden border border-emerald-200 shrink-0 bg-white block"
          >
            <img
              src={photoUrl}
              alt="Collected laundry proof"
              className="w-full h-full object-cover"
            />
          </a>
          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-emerald-800 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>Bag photo attached</span>
              </p>
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => fileInputRef.current?.click()}
                className="block text-[10px] font-medium text-[#4F46E5] hover:underline"
              >
                Retake
              </button>
            </div>
            <button
              type="button"
              disabled={disabled || uploading}
              aria-label="Remove proof photo"
              onClick={() => onPhotoUrlChange(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {uploadError && (
        <p className="text-[11px] font-medium text-rose-600">{uploadError}</p>
      )}
    </div>
  );
};
