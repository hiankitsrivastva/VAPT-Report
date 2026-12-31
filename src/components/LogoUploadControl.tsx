import React, { useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { processLogoUpload } from '../utils/logoUpload';

interface LogoUploadControlProps {
  label: string;
  helperText?: string;
  fallbackText: string;
  logoDataUrl?: string;
  onChange: (nextDataUrl: string | undefined) => void;
  compact?: boolean;
}

export const LogoUploadControl: React.FC<LogoUploadControlProps> = ({
  label,
  helperText,
  fallbackText,
  logoDataUrl,
  onChange,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initials =
    fallbackText
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'LG';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const processed = await processLogoUpload(file);
      onChange(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load logo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`${
              compact ? 'h-9 w-14' : 'h-12 w-20'
            } rounded-md border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 px-1.5`}
          >
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={`${label} preview`}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="font-display text-[11px] font-bold text-slate-400 tracking-wide">
                {initials}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-800 truncate">
              {label}
            </div>
            {helperText && !compact && (
              <div className="text-[11px] text-slate-500 truncate">
                {helperText}
              </div>
            )}
            {compact && (
              <div className="text-[11px] text-slate-500">
                {logoDataUrl ? 'Logo ready' : 'Using text fallback'}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-3 w-3 text-slate-500" />
            {busy ? 'Loading...' : logoDataUrl ? 'Replace' : 'Upload Logo'}
          </button>
          {logoDataUrl && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                onChange(undefined);
              }}
              aria-label={`Remove ${label}`}
              title="Remove logo"
              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="text-[11px] text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};
