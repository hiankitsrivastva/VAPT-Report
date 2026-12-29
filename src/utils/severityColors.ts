import { SeverityLevel } from '../types/vapt';

/**
 * Standardized Enterprise VAPT Severity Palette:
 * - Critical: Dark Red (#7F1D1D)
 * - High:     Red      (#DC2626)
 * - Medium:   Orange   (#EA580C)
 * - Low:      Green    (#15803D)
 * - Info:     Blue     (#2563EB)
 */

export const SEVERITY_BADGE_CLASS: Record<SeverityLevel, string> = {
  Critical: 'bg-red-950 text-white',
  High: 'bg-red-600 text-white',
  Medium: 'bg-orange-600 text-white',
  Low: 'bg-green-700 text-white',
  Info: 'bg-blue-600 text-white',
};

export const SEVERITY_TEXT_CLASS: Record<SeverityLevel, string> = {
  Critical: 'text-red-950',
  High: 'text-red-600',
  Medium: 'text-orange-600',
  Low: 'text-green-700',
  Info: 'text-blue-600',
};

export const SEVERITY_BAR_CLASS: Record<SeverityLevel, string> = {
  Critical: 'bg-red-950',
  High: 'bg-red-600',
  Medium: 'bg-orange-500',
  Low: 'bg-green-600',
  Info: 'bg-blue-600',
};

export const SEVERITY_SOFT_CARD_CLASS: Record<
  SeverityLevel,
  { box: string; count: string; label: string }
> = {
  Critical: {
    box: 'bg-red-950/10 border-red-900/30',
    count: 'text-red-950',
    label: 'text-red-900',
  },
  High: {
    box: 'bg-red-50 border-red-200',
    count: 'text-red-700',
    label: 'text-red-600',
  },
  Medium: {
    box: 'bg-orange-50 border-orange-200',
    count: 'text-orange-700',
    label: 'text-orange-600',
  },
  Low: {
    box: 'bg-green-50 border-green-200',
    count: 'text-green-800',
    label: 'text-green-700',
  },
  Info: {
    box: 'bg-blue-50 border-blue-200',
    count: 'text-blue-800',
    label: 'text-blue-700',
  },
};

export const SEVERITY_HEX: Record<SeverityLevel, string> = {
  Critical: '7F1D1D', // Dark Red
  High: 'DC2626',     // Red
  Medium: 'EA580C',   // Orange
  Low: '15803D',      // Green
  Info: '2563EB',     // Blue
};
