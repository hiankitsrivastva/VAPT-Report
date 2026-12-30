import React, { useState } from 'react';
import { X, ShieldAlert, Check } from 'lucide-react';
import {
  CVSS31Metrics,
  CVSS40Metrics,
  calculateCVSS31,
  calculateCVSS40,
  parseCVSS31Vector,
  parseCVSS40Vector,
} from '../utils/cvss';
import { SeverityLevel } from '../types/vapt';

interface CVSSCalculatorModalProps {
  initialVersion: '3.1' | '4.0';
  initialVector: string;
  onApply: (data: {
    version: '3.1' | '4.0';
    vector: string;
    score: number;
    severity: SeverityLevel;
  }) => void;
  onClose: () => void;
}

export const CVSSCalculatorModal: React.FC<CVSSCalculatorModalProps> = ({
  initialVersion,
  initialVector,
  onApply,
  onClose,
}) => {
  const [version, setVersion] = useState<'3.1' | '4.0'>(initialVersion);
  const [m31, setM31] = useState<CVSS31Metrics>(() =>
    parseCVSS31Vector(initialVector)
  );
  const [m40, setM40] = useState<CVSS40Metrics>(() =>
    parseCVSS40Vector(initialVector)
  );

  const computed =
    version === '3.1' ? calculateCVSS31(m31) : calculateCVSS40(m40);

  const severityTone: Record<SeverityLevel, string> = {
    Critical: 'bg-red-950 text-white',
    High: 'bg-red-600 text-white',
    Medium: 'bg-orange-600 text-white',
    Low: 'bg-green-700 text-white',
    Info: 'bg-blue-600 text-white',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cvss-modal-title"
    >
      <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-slate-300" />
            <h2 id="cvss-modal-title" className="text-base font-semibold">
              Interactive CVSS Base Score Calculator (v3.1 & v4.0)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CVSS Calculator"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Version Switcher & Live Score Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 rounded-lg bg-slate-200/80 p-1">
              <button
                type="button"
                onClick={() => setVersion('3.1')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  version === '3.1'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                CVSS v3.1 Standard
              </button>
              <button
                type="button"
                onClick={() => setVersion('4.0')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  version === '4.0'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                CVSS v4.0 Standard
              </button>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-xs text-slate-500">Vector String</div>
                <code className="text-xs font-mono font-medium text-slate-900">
                  {computed.vector}
                </code>
              </div>
              <div
                className={`flex items-center gap-2 rounded-lg px-4 py-2 font-mono font-bold tabular-nums ${
                  severityTone[computed.severity]
                }`}
              >
                <span className="text-xl">{computed.score.toFixed(1)}</span>
                <span className="text-xs uppercase tracking-wider">
                  {computed.severity}
                </span>
              </div>
            </div>
          </div>

          {version === '3.1' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Exploitability Metrics */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
                  Exploitability Metrics (CVSS v3.1)
                </h3>

                <MetricSelector
                  label="Attack Vector (AV)"
                  value={m31.AV}
                  options={[
                    { k: 'N', label: 'Network (N)' },
                    { k: 'A', label: 'Adjacent (A)' },
                    { k: 'L', label: 'Local (L)' },
                    { k: 'P', label: 'Physical (P)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, AV: v as CVSS31Metrics['AV'] })
                  }
                />

                <MetricSelector
                  label="Attack Complexity (AC)"
                  value={m31.AC}
                  options={[
                    { k: 'L', label: 'Low (L)' },
                    { k: 'H', label: 'High (H)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, AC: v as CVSS31Metrics['AC'] })
                  }
                />

                <MetricSelector
                  label="Privileges Required (PR)"
                  value={m31.PR}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'H', label: 'High (H)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, PR: v as CVSS31Metrics['PR'] })
                  }
                />

                <MetricSelector
                  label="User Interaction (UI)"
                  value={m31.UI}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'R', label: 'Required (R)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, UI: v as CVSS31Metrics['UI'] })
                  }
                />
              </div>

              {/* Scope & Impact Metrics */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
                  Scope & Impact Metrics (CVSS v3.1)
                </h3>

                <MetricSelector
                  label="Scope (S)"
                  value={m31.S}
                  options={[
                    { k: 'U', label: 'Unchanged (U)' },
                    { k: 'C', label: 'Changed (C)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, S: v as CVSS31Metrics['S'] })
                  }
                />

                <MetricSelector
                  label="Confidentiality Impact (C)"
                  value={m31.C}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'H', label: 'High (H)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, C: v as CVSS31Metrics['C'] })
                  }
                />

                <MetricSelector
                  label="Integrity Impact (I)"
                  value={m31.I}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'H', label: 'High (H)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, I: v as CVSS31Metrics['I'] })
                  }
                />

                <MetricSelector
                  label="Availability Impact (A)"
                  value={m31.A}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'H', label: 'High (H)' },
                  ]}
                  onChange={(v) =>
                    setM31({ ...m31, A: v as CVSS31Metrics['A'] })
                  }
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
                  Exploitability Metrics (CVSS v4.0)
                </h3>
                <MetricSelector
                  label="Attack Vector (AV)"
                  value={m40.AV}
                  options={[
                    { k: 'N', label: 'Network (N)' },
                    { k: 'A', label: 'Adjacent (A)' },
                    { k: 'L', label: 'Local (L)' },
                    { k: 'P', label: 'Physical (P)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, AV: v as CVSS40Metrics['AV'] })
                  }
                />
                <MetricSelector
                  label="Attack Complexity (AC)"
                  value={m40.AC}
                  options={[
                    { k: 'L', label: 'Low (L)' },
                    { k: 'H', label: 'High (H)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, AC: v as CVSS40Metrics['AC'] })
                  }
                />
                <MetricSelector
                  label="Attack Requirements (AT)"
                  value={m40.AT}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'P', label: 'Present (P)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, AT: v as CVSS40Metrics['AT'] })
                  }
                />
                <MetricSelector
                  label="Privileges Required (PR)"
                  value={m40.PR}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'H', label: 'High (H)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, PR: v as CVSS40Metrics['PR'] })
                  }
                />
                <MetricSelector
                  label="User Interaction (UI)"
                  value={m40.UI}
                  options={[
                    { k: 'N', label: 'None (N)' },
                    { k: 'P', label: 'Passive (P)' },
                    { k: 'A', label: 'Active (A)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, UI: v as CVSS40Metrics['UI'] })
                  }
                />
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
                  Vulnerable & Subsequent System Impact (CVSS v4.0)
                </h3>
                <MetricSelector
                  label="Vulnerable System Confidentiality (VC)"
                  value={m40.VC}
                  options={[
                    { k: 'H', label: 'High (H)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'N', label: 'None (N)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, VC: v as CVSS40Metrics['VC'] })
                  }
                />
                <MetricSelector
                  label="Vulnerable System Integrity (VI)"
                  value={m40.VI}
                  options={[
                    { k: 'H', label: 'High (H)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'N', label: 'None (N)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, VI: v as CVSS40Metrics['VI'] })
                  }
                />
                <MetricSelector
                  label="Vulnerable System Availability (VA)"
                  value={m40.VA}
                  options={[
                    { k: 'H', label: 'High (H)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'N', label: 'None (N)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, VA: v as CVSS40Metrics['VA'] })
                  }
                />
                <MetricSelector
                  label="Subsequent System Confidentiality (SC)"
                  value={m40.SC}
                  options={[
                    { k: 'H', label: 'High (H)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'N', label: 'None (N)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, SC: v as CVSS40Metrics['SC'] })
                  }
                />
                <MetricSelector
                  label="Subsequent System Integrity (SI)"
                  value={m40.SI}
                  options={[
                    { k: 'H', label: 'High (H)' },
                    { k: 'L', label: 'Low (L)' },
                    { k: 'N', label: 'None (N)' },
                  ]}
                  onChange={(v) =>
                    setM40({ ...m40, SI: v as CVSS40Metrics['SI'] })
                  }
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply({
                version,
                vector: computed.vector,
                score: computed.score,
                severity: computed.severity,
              });
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Check className="h-4 w-4" />
            Apply Score & Vector ({computed.score.toFixed(1)} {computed.severity})
          </button>
        </div>
      </div>
    </div>
  );
};

interface MetricSelectorProps {
  label: string;
  value: string;
  options: { k: string; label: string }[];
  onChange: (val: string) => void;
}

const MetricSelector: React.FC<MetricSelectorProps> = ({
  label,
  value,
  options,
  onChange,
}) => {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-slate-700">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.k}
            type="button"
            onClick={() => onChange(o.k)}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              value === o.k
                ? 'bg-sky-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
};
