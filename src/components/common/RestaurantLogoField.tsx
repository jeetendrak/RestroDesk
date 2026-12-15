import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Trash2, Upload } from 'lucide-react';
import {
  LOGO_DESIGNATED_PX,
  LOGO_MIN_PX,
  processLogoFileToDataUrl,
  SUPPORTED_LOGO_ACCEPT,
  SUPPORTED_LOGO_FORMATS_LABEL,
} from '../../lib/utils/logoImage';
import { RestaurantLogo } from './RestaurantLogo';
import { Button, Input } from './UiPrimitives';

export function RestaurantLogoField({
  value,
  restaurantName,
  onChange,
  error,
  onUploadMessage,
}: {
  value: string;
  restaurantName?: string;
  onChange: (nextUrl: string) => void;
  error?: string;
  onUploadMessage?: (type: 'success' | 'info' | 'error', message: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  const isUploadedDataUrl = value.trim().startsWith('data:image/');

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setProcessing(true);
    setLocalError(null);
    setInfoNote(null);
    try {
      const result = await processLogoFileToDataUrl(file);
      onChange(result.dataUrl);
      const sizeMsg = result.isBelowMinSize
        ? `Uploaded (${result.originalWidth}×${result.originalHeight}px scaled to ${result.outputSize}×${result.outputSize}px — for sharper display use at least ${LOGO_MIN_PX}×${LOGO_MIN_PX}px).`
        : `Logo ready at designated ${result.outputSize}×${result.outputSize}px (1:1 square).`;
      setInfoNote(sizeMsg);
      onUploadMessage?.(result.isBelowMinSize ? 'info' : 'success', sizeMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process logo image.';
      setLocalError(msg);
      onUploadMessage?.('error', msg);
    } finally {
      setProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <RestaurantLogo logoUrl={value} name={restaurantName} size="xl" />
          <div>
            <p className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <ImagePlus className="h-3.5 w-3.5 text-[#8E671F]" />
              Restaurant Logo (Optional)
            </p>
            <p className="mt-1 text-[11px] text-stone-600 leading-relaxed">
              Required / Recommended size:{' '}
              <strong className="text-stone-900">
                {LOGO_DESIGNATED_PX} × {LOGO_DESIGNATED_PX} px (1:1 square)
              </strong>{' '}
              · Min {LOGO_MIN_PX} × {LOGO_MIN_PX} px · Max 5 MB.
            </p>
            <p className="text-[11px] text-stone-500">
              Supported formats: {SUPPORTED_LOGO_FORMATS_LABEL}. Always displayed at a fixed 1:1
              square designated size across headers, menu & QR cards.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept={SUPPORTED_LOGO_ACCEPT}
            className="hidden"
            onChange={(e) => void handleFileSelected(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            {processing ? 'Processing...' : 'Upload Image'}
          </Button>
          {value.trim() && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange('');
                setLocalError(null);
                setInfoNote(null);
              }}
              className="text-red-600 hover:bg-red-50"
              aria-label="Remove logo"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </Button>
          )}
        </div>
      </div>

      <div className="pt-1">
        {isUploadedDataUrl ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <span className="truncate font-medium">
              Uploaded logo image stored ({LOGO_DESIGNATED_PX} × {LOGO_DESIGNATED_PX} px)
            </span>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setInfoNote(null);
              }}
              className="shrink-0 font-semibold text-[#8E671F] hover:underline"
            >
              Switch to URL instead
            </button>
          </div>
        ) : (
          <div className="relative">
            <Input
              label="Or paste Logo Image URL"
              placeholder="https://example.com/logo.png"
              value={value}
              onChange={(e) => {
                setLocalError(null);
                setInfoNote(null);
                onChange(e.target.value);
              }}
              className="pl-9"
            />
            <Link2 className="pointer-events-none absolute left-3 top-[35px] h-4 w-4 text-stone-400" />
          </div>
        )}
      </div>

      {infoNote && !localError && (
        <p className="text-[11px] font-medium text-emerald-700">{infoNote}</p>
      )}
      {(localError || error) && (
        <p className="text-xs font-medium text-red-600">{localError || error}</p>
      )}
    </div>
  );
}
