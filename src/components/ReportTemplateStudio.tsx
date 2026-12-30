import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Grid2x2,
  Play,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Audit,
  BrandingSettings,
  ClientOrganization,
  ReportSectionId,
  ReportTemplate,
  ReportTemplateCategory,
} from '../types/vapt';
import { computeClosureReadiness, getContextualOwaspLabel } from '../utils/cvss';
import {
  SEVERITY_BADGE_CLASS,
  SEVERITY_HEX,
  SEVERITY_TEXT_CLASS,
} from '../utils/severityColors';
import {
  MERGE_TOKENS,
  REPORT_TEMPLATE_CATEGORIES,
  TemplateGalleryFilter,
  buildTemplateTokenMap,
  cloneTemplateAsCustom,
  estimateTemplatePages,
  filterReportTemplates,
  getMergedReportTemplates,
  mapCategoryToWordTemplateType,
  resolveTemplateTokens,
} from '../utils/reportTemplates';
import {
  generateExcelTrackerXlsx,
  generateWordReportDocx,
} from '../utils/reportExporter';
import {
  extractDocxDocumentOutline,
  normalizeExtractedTemplate,
  parseDocxBlocksToTemplate,
  readFileAsBase64,
  validateTemplateImportFile,
} from '../utils/templateImporter';

interface ReportTemplateStudioProps {
  clients: ClientOrganization[];
  audits: Audit[];
  branding: BrandingSettings;
  customTemplates: ReportTemplate[];
  activeAuditId?: string;
  onSaveTemplate: (template: ReportTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
  onOpenBrandingSettings: () => void;
}

const FILTER_TABS: { id: TemplateGalleryFilter; label: string }[] = [
  { id: 'ALL', label: 'All Formats' },
  { id: 'Formal VAPT', label: 'Formal VAPT' },
  { id: 'Draft', label: 'Draft' },
  { id: 'Closure Certificate', label: 'Closure Certificate' },
  { id: 'Executive / Compliance', label: 'Executive / Compliance' },
];

const MAX_PICKER_RESULTS = 15;

interface SearchableAuditPickerProps {
  clients: ClientOrganization[];
  audits: Audit[];
  selectedAuditId: string;
  onSelect: (auditId: string) => void;
  placeholder?: string;
  compact?: boolean;
}

const SearchableAuditPicker: React.FC<SearchableAuditPickerProps> = ({
  clients,
  audits,
  selectedAuditId,
  onSelect,
  placeholder = 'Search client or audit...',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );

  const selectedAudit =
    audits.find((a) => a.id === selectedAuditId) || audits[0];
  const selectedClient = selectedAudit
    ? clientMap.get(selectedAudit.clientId)
    : undefined;

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const timer = setTimeout(() => inputRef.current?.focus(), 10);
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const { visible, total } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = audits
      .map((a) => ({ audit: a, client: clientMap.get(a.clientId) }))
      .filter(({ audit, client }) => {
        if (!q) return true;
        const hay = `${client?.name || ''} ${client?.industry || ''} ${audit.title} ${audit.assessmentType} ${audit.stage}`.toLowerCase();
        return hay.includes(q);
      });
    return {
      visible: matches.slice(0, MAX_PICKER_RESULTS),
      total: matches.length,
    };
  }, [audits, clientMap, query]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white text-left hover:border-slate-300 transition-colors ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
        }`}
      >
        <span className="truncate min-w-0">
          {selectedAudit ? (
            <>
              <span className="font-semibold text-slate-900">
                {selectedClient?.name || 'Client'}
              </span>
              <span className="text-slate-400"> · </span>
              <span className="text-slate-600">{selectedAudit.title}</span>
            </>
          ) : (
            <span className="text-slate-400">Select target audit...</span>
          )}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 min-w-[290px] rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              aria-label={placeholder}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear audit search"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {visible.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                No matching audits for "{query}".
              </div>
            ) : (
              visible.map(({ audit, client }) => {
                const isSelected = audit.id === selectedAudit?.id;
                const readiness = computeClosureReadiness(
                  audit.findings,
                  audit.riskAcceptedOverride
                );
                return (
                  <button
                    key={audit.id}
                    type="button"
                    onClick={() => {
                      onSelect(audit.id);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {client?.name || 'Client'} — {audit.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5 tabular-nums">
                        {audit.stage} · {readiness.total} findings · {readiness.percentage}% closed
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
            Showing {visible.length} of {total} audit(s) across {clients.length} client(s)
          </div>
        </div>
      )}
    </div>
  );
};

export const ReportTemplateStudio: React.FC<ReportTemplateStudioProps> = ({
  clients,
  audits,
  branding,
  customTemplates,
  activeAuditId,
  onSaveTemplate,
  onDeleteTemplate,
  onOpenBrandingSettings,
}) => {
  const templates = useMemo(
    () => getMergedReportTemplates(customTemplates),
    [customTemplates]
  );

  const [mode, setMode] = useState<'gallery' | 'studio'>('gallery');
  const [galleryFilter, setGalleryFilter] =
    useState<TemplateGalleryFilter>('ALL');
  const [gallerySearch, setGallerySearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Studio draft state
  const [draft, setDraft] = useState<ReportTemplate>(() =>
    cloneTemplateAsCustom(templates[0], {
      name: templates[0].name,
      description: templates[0].description,
      category: templates[0].category,
    })
  );
  const [editingSourceIsBuiltIn, setEditingSourceIsBuiltIn] = useState(true);
  const [selectedSectionId, setSelectedSectionId] =
    useState<ReportSectionId>('exec-summary');
  const [isDirty, setIsDirty] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const boilerplateRef = useRef<HTMLTextAreaElement>(null);

  // Preview audit selection (scalable to 100+ clients)
  const [previewAuditId, setPreviewAuditId] = useState<string>(
    activeAuditId || audits[0]?.id || ''
  );

  // Generate report modal
  const [generateModalTemplate, setGenerateModalTemplate] =
    useState<ReportTemplate | null>(null);
  const [generateAuditId, setGenerateAuditId] = useState<string>(
    activeAuditId || audits[0]?.id || ''
  );
  const [exportFormat, setExportFormat] = useState<'docx' | 'xlsx' | 'pdf'>(
    'docx'
  );
  const [exporting, setExporting] = useState(false);

  // Import PDF / DOCX modal & review-before-save state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importFileKind, setImportFileKind] = useState<'pdf' | 'docx' | null>(
    null
  );
  const [extractMode, setExtractMode] = useState<'ai' | 'offline'>('ai');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractStatus, setExtractStatus] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [reviewDraftMeta, setReviewDraftMeta] = useState<{
    sourceFileName: string;
    mode: 'ai' | 'offline';
    matchedCount: number;
    notes: string[];
  } | null>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!importModalOpen || isExtracting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setImportModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [importModalOpen, isExtracting]);

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );

  const previewAudit =
    audits.find((a) => a.id === previewAuditId) || audits[0] || null;
  const previewClient = previewAudit
    ? clientMap.get(previewAudit.clientId) || clients[0] || null
    : null;

  const filteredTemplates = useMemo(
    () => filterReportTemplates(templates, galleryFilter, gallerySearch),
    [templates, galleryFilter, gallerySearch]
  );

  const filterCounts = useMemo(() => {
    const counts: Record<TemplateGalleryFilter, number> = {
      ALL: templates.length,
      'Formal VAPT': 0,
      Draft: 0,
      'Closure Certificate': 0,
      'Executive / Compliance': 0,
    };
    for (const tpl of templates) {
      if (tpl.category === 'Formal VAPT') counts['Formal VAPT']++;
      else if (tpl.category === 'Draft') counts.Draft++;
      else if (tpl.category === 'Closure Certificate')
        counts['Closure Certificate']++;
      else counts['Executive / Compliance']++;
    }
    return counts;
  }, [templates]);

  const openTemplateInStudio = (tpl: ReportTemplate, forceDuplicate = false) => {
    if (forceDuplicate) {
      const dup = cloneTemplateAsCustom(tpl, {
        name: `${tpl.name} (Copy)`,
      });
      setDraft(dup);
      setEditingSourceIsBuiltIn(false);
      setIsDirty(true);
      setToast({
        type: 'info',
        message: `Duplicated "${tpl.name}" as a new editable draft.`,
      });
    } else if (tpl.isBuiltIn) {
      setDraft({
        ...tpl,
        complianceTags: [...tpl.complianceTags],
        sections: tpl.sections.map((s) => ({ ...s })),
      });
      setEditingSourceIsBuiltIn(true);
      setIsDirty(false);
    } else {
      setDraft({
        ...tpl,
        complianceTags: [...tpl.complianceTags],
        sections: tpl.sections.map((s) => ({ ...s })),
      });
      setEditingSourceIsBuiltIn(false);
      setIsDirty(false);
    }
    const firstEnabled =
      tpl.sections.find((s) => s.id === 'exec-summary') || tpl.sections[0];
    if (firstEnabled) setSelectedSectionId(firstEnabled.id);
    setReviewDraftMeta(null);
    setMode('studio');
  };

  const handleCreateNewTemplate = () => {
    const base = templates[0];
    const created = cloneTemplateAsCustom(base, {
      name: 'Custom Firm VAPT Template',
      description: 'Custom engagement deliverable configured in Report Template Studio.',
      category: 'Formal VAPT',
    });
    setDraft(created);
    setEditingSourceIsBuiltIn(false);
    setSelectedSectionId('exec-summary');
    setReviewDraftMeta(null);
    setIsDirty(true);
    setMode('studio');
  };

  const resetImportModal = () => {
    setImportFile(null);
    setImportFileKind(null);
    setExtractMode('ai');
    setImportError(null);
    setExtractStatus('');
    setIsDraggingFile(false);
  };

  const openImportModal = () => {
    resetImportModal();
    setImportModalOpen(true);
  };

  const handleSelectImportFile = (file: File | null) => {
    if (!file) return;
    const check = validateTemplateImportFile(file);
    if (!check.ok) {
      setImportFile(null);
      setImportFileKind(null);
      setImportError(check.error);
      return;
    }
    setImportError(null);
    setImportFile(file);
    setImportFileKind(check.kind);
    if (check.kind === 'pdf') {
      setExtractMode('ai');
    }
  };

  const applyImportedTemplate = (
    template: ReportTemplate,
    sourceFileName: string,
    modeUsed: 'ai' | 'offline',
    matchedCount: number,
    notes: string[]
  ) => {
    setDraft(template);
    setEditingSourceIsBuiltIn(false);
    const firstActive =
      template.sections.find((s) => s.enabled) || template.sections[0];
    if (firstActive) setSelectedSectionId(firstActive.id);
    setReviewDraftMeta({
      sourceFileName,
      mode: modeUsed,
      matchedCount,
      notes,
    });
    setIsDirty(true);
    setImportModalOpen(false);
    resetImportModal();
    setMode('studio');
    setToast({
      type: 'info',
      message: `Extracted "${template.name}" from ${sourceFileName}. Review and save when ready.`,
    });
  };

  const handleRunTemplateImport = async (overrideMode?: 'ai' | 'offline') => {
    if (!importFile || !importFileKind) return;
    const activeMode = overrideMode ?? extractMode;
    if (overrideMode) setExtractMode(overrideMode);

    setIsExtracting(true);
    setImportError(null);

    try {
      if (activeMode === 'offline') {
        if (importFileKind !== 'docx') {
          throw new Error(
            'Offline parsing is available for .docx files only. Choose AI Extraction for PDF reports.'
          );
        }
        setExtractStatus('Reading Word document structure locally…');
        const { blocks, headerFooterText } =
          await extractDocxDocumentOutline(importFile);
        const result = parseDocxBlocksToTemplate(
          blocks,
          importFile.name,
          headerFooterText
        );
        applyImportedTemplate(
          result.template,
          importFile.name,
          'offline',
          result.matchedCount,
          result.notes
        );
        return;
      }

      // AI extraction mode (PDF multimodal document or pre-parsed DOCX outline)
      let payload: Record<string, string>;
      if (importFileKind === 'pdf') {
        setExtractStatus('Preparing PDF document…');
        const pdfBase64 = await readFileAsBase64(importFile);
        payload = {
          sourceKind: 'pdf',
          fileName: importFile.name,
          pdfBase64,
        };
      } else {
        setExtractStatus('Reading DOCX outline…');
        const { outlineText } = await extractDocxDocumentOutline(importFile);
        if (outlineText.trim().length < 10) {
          throw new Error(
            'The uploaded .docx file contained insufficient readable text.'
          );
        }
        payload = {
          sourceKind: 'docx',
          fileName: importFile.name,
          outlineText,
        };
      }

      setExtractStatus('Analyzing sections and boilerplate with AI…');
      const response = await fetch('/api/templates/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success || !data?.template) {
        throw new Error(
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : `Template extraction failed (HTTP ${response.status}).`
        );
      }

      const normalized = normalizeExtractedTemplate(
        data.template,
        importFile.name
      );
      applyImportedTemplate(
        normalized.template,
        importFile.name,
        'ai',
        normalized.matchedCount,
        normalized.notes
      );
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Failed to extract a template from the uploaded file.'
      );
    } finally {
      setIsExtracting(false);
      setExtractStatus('');
    }
  };

  const handleDiscardImportedDraft = () => {
    setReviewDraftMeta(null);
    setIsDirty(false);
    setDraft(
      cloneTemplateAsCustom(templates[0], {
        name: templates[0].name,
        description: templates[0].description,
        category: templates[0].category,
      })
    );
    setEditingSourceIsBuiltIn(true);
    setMode('gallery');
    setToast({
      type: 'info',
      message: 'Discarded unsaved imported draft.',
    });
  };

  const handleSaveDraft = (returnToGallery = false) => {
    const cleanName = draft.name.trim() || 'Untitled Report Template';
    const today = new Date().toISOString().slice(0, 10);
    let saved: ReportTemplate;

    if (editingSourceIsBuiltIn || draft.isBuiltIn) {
      saved = cloneTemplateAsCustom(
        { ...draft, name: cleanName },
        {
          name: cleanName === draft.name && draft.isBuiltIn
            ? `${cleanName} (Custom)`
            : cleanName,
        }
      );
      setEditingSourceIsBuiltIn(false);
    } else {
      saved = {
        ...draft,
        name: cleanName,
        isBuiltIn: false,
        updatedAt: today,
        estimatedPages: estimateTemplatePages(draft),
      };
    }

    onSaveTemplate(saved);
    setDraft(saved);
    setIsDirty(false);
    setReviewDraftMeta(null);
    setToast({
      type: 'success',
      message: `Saved "${saved.name}" to your workspace templates.`,
    });
    if (returnToGallery) {
      setMode('gallery');
    }
  };

  const handleToggleSection = (id: ReportSectionId) => {
    setDraft((prev) => {
      const nextSections = prev.sections.map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s
      );
      const next = { ...prev, sections: nextSections };
      next.estimatedPages = estimateTemplatePages(next);
      return next;
    });
    setIsDirty(true);
  };

  const handleMoveSection = (index: number, delta: number) => {
    setDraft((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.sections.length) return prev;
      const copy = [...prev.sections];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return { ...prev, sections: copy };
    });
    setIsDirty(true);
  };

  const handleBoilerplateChange = (val: string) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === selectedSectionId ? { ...s, boilerplate: val } : s
      ),
    }));
    setIsDirty(true);
  };

  const handleInsertToken = (token: string) => {
    const activeSec =
      draft.sections.find((s) => s.id === selectedSectionId) ||
      draft.sections[0];
    if (!activeSec) return;
    const el = boilerplateRef.current;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const current = activeSec.boilerplate;
      const nextVal = `${current.slice(0, start)}${token}${current.slice(end)}`;
      handleBoilerplateChange(nextVal);
      setTimeout(() => {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      }, 0);
    } else {
      const sep = activeSec.boilerplate.endsWith(' ') || !activeSec.boilerplate ? '' : ' ';
      handleBoilerplateChange(`${activeSec.boilerplate}${sep}${token}`);
    }
  };

  const openGenerateModal = (tpl: ReportTemplate) => {
    setGenerateModalTemplate(tpl);
    setGenerateAuditId(activeAuditId || previewAuditId || audits[0]?.id || '');
    setExportFormat('docx');
  };

  const handleExecuteExport = async () => {
    if (!generateModalTemplate) return;
    const targetAudit =
      audits.find((a) => a.id === generateAuditId) || audits[0];
    const targetClient = targetAudit
      ? clientMap.get(targetAudit.clientId) || clients[0]
      : null;
    if (!targetAudit || !targetClient) {
      setToast({
        type: 'error',
        message: 'Select a valid client audit before generating a report.',
      });
      return;
    }

    const enabledCount = generateModalTemplate.sections.filter(
      (s) => s.enabled
    ).length;
    if (exportFormat === 'docx' && enabledCount === 0) {
      setToast({
        type: 'error',
        message: 'Enable at least one report section before exporting Word (.docx).',
      });
      return;
    }

    setExporting(true);
    try {
      if (exportFormat === 'docx') {
        await generateWordReportDocx(
          targetAudit,
          targetClient,
          branding,
          mapCategoryToWordTemplateType(generateModalTemplate.category),
          generateModalTemplate
        );
        setToast({
          type: 'success',
          message: `Downloaded "${generateModalTemplate.name}" (.docx) for ${targetClient.name}.`,
        });
      } else if (exportFormat === 'xlsx') {
        generateExcelTrackerXlsx(targetAudit, targetClient, branding);
        setToast({
          type: 'success',
          message: `Downloaded Excel tracker (.xlsx) for ${targetClient.name}.`,
        });
      } else {
        setPreviewAuditId(targetAudit.id);
        setDraft({
          ...generateModalTemplate,
          complianceTags: [...generateModalTemplate.complianceTags],
          sections: generateModalTemplate.sections.map((s) => ({ ...s })),
        });
        setMode('studio');
        setGenerateModalTemplate(null);
        setTimeout(() => window.print(), 200);
        setExporting(false);
        return;
      }
      setGenerateModalTemplate(null);
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to generate deliverable.',
      });
    } finally {
      setExporting(false);
    }
  };

  const activeSection =
    draft.sections.find((s) => s.id === selectedSectionId) || draft.sections[0];
  const activeSections = draft.sections.filter((s) => s.enabled);

  const previewTokens = useMemo(() => {
    if (!previewAudit || !previewClient) return null;
    return buildTemplateTokenMap(previewAudit, previewClient, branding);
  }, [previewAudit, previewClient, branding]);

  const previewReadiness = useMemo(() => {
    if (!previewAudit) return null;
    return computeClosureReadiness(
      previewAudit.findings,
      previewAudit.riskAcceptedOverride
    );
  }, [previewAudit]);

  const previewSevCounts = useMemo(() => {
    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0, Info: 0 };
    if (!previewAudit) return counts;
    for (const f of previewAudit.findings) {
      counts[f.severity]++;
    }
    return counts;
  }, [previewAudit]);

  const isDraftPreview =
    draft.includeDraftWatermark || draft.category === 'Draft';
  const isClosurePreview = draft.category === 'Closure Certificate';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Report Template Studio
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure section order, toggle chapters, edit boilerplate with merge tokens, and preview live A4 deliverables before exporting.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openImportModal}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-slate-600" />
            Import PDF / DOCX
          </button>
          <button
            type="button"
            onClick={handleCreateNewTemplate}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Template
          </button>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="border-b border-slate-200 no-print">
        <div role="tablist" aria-label="Studio workspace mode" className="flex items-center gap-6">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'gallery'}
            onClick={() => setMode('gallery')}
            className={`inline-flex items-center gap-2 pb-3 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'gallery'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <Grid2x2 className="h-4 w-4" />
            Saved Templates ({templates.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'studio'}
            onClick={() => setMode('studio')}
            className={`inline-flex items-center gap-2 pb-3 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'studio'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Studio Editor & Live Preview
            {isDirty && (
              <span className="text-[11px] font-medium text-amber-700">
                (unsaved)
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Inline Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs no-print ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : toast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="opacity-60 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* =====================================================================
          MODE 1: SAVED TEMPLATES GALLERY
          ===================================================================== */}
      {mode === 'gallery' && (
        <div className="space-y-6 no-print">
          {/* Segmented Category Filter + Search */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Filter report template formats"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              {FILTER_TABS.map((tab) => {
                const active = galleryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setGalleryFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-white text-slate-900 font-semibold shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    {tab.label} ({filterCounts[tab.id]})
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={gallerySearch}
                onChange={(e) => setGallerySearch(e.target.value)}
                placeholder="Filter by name or standard..."
                aria-label="Filter report templates"
                className="w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Cards Grid */}
          {filteredTemplates.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-12 text-center space-y-3">
              <div className="text-sm font-semibold text-slate-900">
                No templates match your filter
              </div>
              <p className="text-xs text-slate-500">
                Try clearing your search or switching format categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  setGalleryFilter('ALL');
                  setGallerySearch('');
                }}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
              {filteredTemplates.map((tpl) => {
                const enabledCount = tpl.sections.filter((s) => s.enabled).length;
                const isConfirmingDelete = confirmDeleteId === tpl.id;
                return (
                  <article
                    key={tpl.id}
                    className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5 hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-3">
                      {/* Clean unboxed typographic metadata kicker */}
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">
                          <span className="font-medium text-slate-700">
                            {tpl.category}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{tpl.isBuiltIn ? 'Built-in Preset' : 'Custom'}</span>
                          {tpl.isDefault && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-medium text-slate-900">
                                Default
                              </span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="text-base font-semibold text-slate-900 tracking-tight">
                          {tpl.name}
                        </h2>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="pt-1 text-xs font-mono tabular-nums text-slate-500">
                        {enabledCount}/{tpl.sections.length} sections · ~{tpl.estimatedPages} pp · .docx
                      </div>

                      {tpl.complianceTags.length > 0 && (
                        <div className="text-[11px] text-slate-400">
                          {tpl.complianceTags.join(' · ')}
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openGenerateModal(tpl)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3 w-3" />
                        Use Template
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openTemplateInStudio(tpl)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          Customize
                        </button>
                        <button
                          type="button"
                          onClick={() => openTemplateInStudio(tpl, true)}
                          title={`Duplicate ${tpl.name}`}
                          aria-label={`Duplicate ${tpl.name}`}
                          className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {!tpl.isBuiltIn && (
                          isConfirmingDelete ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTemplate(tpl.id);
                                setConfirmDeleteId(null);
                                setToast({
                                  type: 'info',
                                  message: `Deleted custom template "${tpl.name}".`,
                                });
                              }}
                              className="rounded-md bg-red-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(tpl.id)}
                              title={`Delete ${tpl.name}`}
                              aria-label={`Delete ${tpl.name}`}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-slate-200 bg-white text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MODE 2: STUDIO EDITOR & LIVE A4 PREVIEW
          ===================================================================== */}
      {mode === 'studio' && (
        <div className="space-y-4">
          {reviewDraftMeta && (
            <div className="no-print rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-semibold text-slate-900">
                    Unsaved Imported Draft
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="text-slate-700 truncate max-w-[260px]">
                    {reviewDraftMeta.sourceFileName}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="text-slate-600">
                    {reviewDraftMeta.mode === 'ai'
                      ? 'AI Extraction'
                      : 'Offline DOCX Parse'}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                    {reviewDraftMeta.matchedCount}/{draft.sections.length} sections detected
                  </span>
                </div>
                {reviewDraftMeta.notes.length > 0 && (
                  <p className="text-[11px] text-slate-500">
                    {reviewDraftMeta.notes.join(' ')}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDiscardImportedDraft}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  Discard Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveDraft(false)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save Template
                </button>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Configuration Column (5 cols) */}
          <div className="xl:col-span-5 space-y-5 no-print">
            {/* Template Identity & Branding */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Template Settings
                </h2>
                <span className="text-xs text-slate-500">
                  {editingSourceIsBuiltIn
                    ? 'Saves as custom copy'
                    : 'Custom template'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700">
                    Template Name
                  </span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, name: e.target.value }));
                      setIsDirty(true);
                    }}
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700">
                    Format Category
                  </span>
                  <select
                    value={draft.category}
                    onChange={(e) => {
                      const category = e.target.value as ReportTemplateCategory;
                      setDraft((prev) => ({
                        ...prev,
                        category,
                        includeDraftWatermark:
                          category === 'Draft'
                            ? true
                            : prev.includeDraftWatermark,
                      }));
                      setIsDirty(true);
                    }}
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    {REPORT_TEMPLATE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="block text-xs font-medium text-slate-700">
                  Description
                </span>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }));
                    setIsDirty(true);
                  }}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </label>

              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeDraftWatermark}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        includeDraftWatermark: e.target.checked,
                      }));
                      setIsDirty(true);
                    }}
                    className="rounded border-slate-300 text-slate-900"
                  />
                  <span>DRAFT watermark banner</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includePoCImages}
                    onChange={(e) => {
                      const includePoCImages = e.target.checked;
                      setDraft((prev) => {
                        const next = { ...prev, includePoCImages };
                        next.estimatedPages = estimateTemplatePages(next);
                        return next;
                      });
                      setIsDirty(true);
                    }}
                    className="rounded border-slate-300 text-slate-900"
                  />
                  <span>Embed PoC screenshots</span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 truncate">
                  Branding: <strong className="text-slate-800">{branding.auditFirmName}</strong> · {branding.signatoryName}
                </span>
                <button
                  type="button"
                  onClick={onOpenBrandingSettings}
                  className="font-medium text-slate-900 hover:underline whitespace-nowrap shrink-0"
                >
                  Edit Branding
                </button>
              </div>
            </div>

            {/* Section Toggle & Reorder */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Report Sections
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Toggle visibility, reorder, or select a section to edit boilerplate.
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                  {activeSections.length}/{draft.sections.length} active
                </span>
              </div>

              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {draft.sections.map((sec, idx) => {
                  const isSelected = sec.id === selectedSectionId;
                  return (
                    <li
                      key={sec.id}
                      className={`flex items-center justify-between gap-2 py-2 px-2 -mx-2 rounded-md transition-colors cursor-pointer ${
                        isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                      onClick={() => setSelectedSectionId(sec.id)}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={sec.enabled}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => handleToggleSection(sec.id)}
                          aria-label={`Include ${sec.title}`}
                          className="rounded border-slate-300 text-slate-900 shrink-0"
                        />
                        <span className="font-mono text-[11px] tabular-nums text-slate-400 w-4 shrink-0">
                          {idx + 1}.
                        </span>
                        <span
                          className={`text-xs truncate ${
                            sec.enabled
                              ? isSelected
                                ? 'font-semibold text-slate-900'
                                : 'text-slate-800'
                              : 'text-slate-400 line-through'
                          }`}
                        >
                          {sec.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveSection(idx, -1);
                          }}
                          aria-label={`Move ${sec.title} up`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draft.sections.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveSection(idx, 1);
                          }}
                          aria-label={`Move ${sec.title} down`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Boilerplate Editor & Merge Tokens */}
            {activeSection && (
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 truncate">
                    Boilerplate: {activeSection.title}
                  </h2>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    Merge Tokens
                  </span>
                </div>

                <textarea
                  ref={boilerplateRef}
                  rows={4}
                  value={activeSection.boilerplate}
                  onChange={(e) => handleBoilerplateChange(e.target.value)}
                  placeholder="Enter reusable prose for this section..."
                  aria-label={`Boilerplate text for ${activeSection.title}`}
                  className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 leading-relaxed"
                />

                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-500">
                    Click a token to insert at cursor:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MERGE_TOKENS.map((spec) => (
                      <button
                        key={spec.token}
                        type="button"
                        onClick={() => handleInsertToken(spec.token)}
                        title={spec.description}
                        className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-950 transition-colors"
                      >
                        {spec.token}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Live A4 Preview Column (7 cols) */}
          <div className="xl:col-span-7 space-y-4">
            {/* Preview Toolbar */}
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2 min-w-0 flex-1 max-w-md">
                <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                  Preview Data:
                </span>
                <div className="flex-1 min-w-0">
                  <SearchableAuditPicker
                    clients={clients}
                    audits={audits}
                    selectedAuditId={previewAudit?.id || ''}
                    onSelect={setPreviewAuditId}
                    placeholder={`Search ${clients.length} clients or ${audits.length} audits...`}
                    compact
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSaveDraft(false)}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Save Template
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveDraft(true)}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Save & Back
                </button>
                <button
                  type="button"
                  onClick={() => openGenerateModal(draft)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .docx
                </button>
              </div>
            </div>

            {/* A4 Paper Sheet */}
            <div className="rounded-lg border border-slate-200 bg-slate-100/80 p-4 sm:p-8 flex justify-center">
              <article
                aria-label="Live A4 Report Preview"
                className="w-full max-w-[720px] min-h-[780px] rounded-sm border border-slate-200 bg-white shadow-md p-8 sm:p-10 flex flex-col justify-between gap-8"
              >
                <div className="space-y-6">
                  {/* Running Header */}
                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white font-display font-bold text-[11px] shrink-0">
                        {branding.logoText || 'AV'}
                      </div>
                      <span className="font-display text-xs font-semibold text-slate-900 truncate">
                        {branding.auditFirmName}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 whitespace-nowrap shrink-0">
                      {isDraftPreview
                        ? 'DRAFT — REVIEW ONLY'
                        : branding.documentClassification}
                    </span>
                  </div>

                  {/* Optional Draft Notice */}
                  {isDraftPreview && (
                    <div className="rounded-sm bg-amber-50 border border-amber-200 px-3 py-1.5 text-center font-mono text-[11px] font-semibold text-amber-800">
                      WORKING DRAFT — UNFINALIZED REVIEW DOCUMENT
                    </div>
                  )}

                  {/* Cover Title Block */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      {draft.category} · {previewAudit?.reportVersion || 'v1.0'} · ~{draft.estimatedPages} pages
                    </div>
                    <h3 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                      {draft.name || 'Untitled Report Template'}
                    </h3>
                    <p className="text-xs text-slate-600 tabular-nums">
                      Prepared for {previewClient?.name || 'Client Organization'}
                      {' · '}
                      {previewAudit?.title || 'VAPT Engagement'}
                      {' · '}
                      {previewAudit && previewAudit.currentIteration > 0
                        ? `Retest Iteration #${previewAudit.currentIteration}`
                        : 'Baseline Assessment'}
                    </p>
                  </div>

                  {/* Ordered Enabled Sections */}
                  {activeSections.length === 0 ? (
                    <div className="rounded-md border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                      No report sections are enabled. Toggle at least one section in the left panel to preview and export.
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {activeSections.map((sec, i) => {
                        const resolved = previewTokens
                          ? resolveTemplateTokens(sec.boilerplate, previewTokens)
                          : sec.boilerplate;

                        return (
                          <section
                            key={sec.id}
                            className="pt-4 border-t border-slate-100 space-y-2.5"
                          >
                            <h4 className="font-display text-[13px] font-semibold text-slate-900 tabular-nums">
                              {i + 1}. {sec.title}
                            </h4>
                            <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                              {resolved}
                            </p>

                            {/* Contextual Rich Preview Blocks */}
                            {sec.id === 'exec-summary' && previewReadiness && (
                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                                {(
                                  [
                                    ['Critical', previewSevCounts.Critical],
                                    ['High', previewSevCounts.High],
                                    ['Medium', previewSevCounts.Medium],
                                    ['Low', previewSevCounts.Low],
                                    ['Info', previewSevCounts.Info],
                                  ] as const
                                ).map(([sev, count]) => (
                                  <div
                                    key={sev}
                                    className="rounded-sm border border-slate-200 px-2.5 py-2 text-center"
                                  >
                                    <div
                                      className={`text-[10px] font-medium ${SEVERITY_TEXT_CLASS[sev]}`}
                                    >
                                      {sev}
                                    </div>
                                    <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 mt-0.5">
                                      {count}
                                    </div>
                                  </div>
                                ))}
                                <div className="rounded-sm border border-slate-200 bg-slate-50 px-2.5 py-2 text-center">
                                  <div className="text-[10px] font-medium text-slate-600">
                                    Closed
                                  </div>
                                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 mt-0.5">
                                    {previewReadiness.percentage}%
                                  </div>
                                </div>
                              </div>
                            )}

                            {sec.id === 'methodology' && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {(
                                  [
                                    ['Critical', '9.0–10.0'],
                                    ['High', '7.0–8.9'],
                                    ['Medium', '4.0–6.9'],
                                    ['Low', '0.1–3.9'],
                                    ['Info', '0.0'],
                                  ] as const
                                ).map(([sev, range]) => (
                                  <span
                                    key={sev}
                                    className="rounded-sm px-2 py-1 text-[10px] font-semibold text-white tabular-nums"
                                    style={{
                                      backgroundColor: `#${SEVERITY_HEX[sev]}`,
                                    }}
                                  >
                                    {sev} ({range})
                                  </span>
                                ))}
                              </div>
                            )}

                            {sec.id === 'doc-control' && previewAudit && (
                              <div className="overflow-x-auto pt-1">
                                <table className="w-full text-[11px] border-collapse">
                                  <thead>
                                    <tr className="bg-slate-900 text-white text-left">
                                      <th className="px-2.5 py-1.5 font-medium">Version</th>
                                      <th className="px-2.5 py-1.5 font-medium">Date</th>
                                      <th className="px-2.5 py-1.5 font-medium">Lead Auditor</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 border border-slate-200">
                                    <tr>
                                      <td className="px-2.5 py-1.5 font-mono">
                                        {previewAudit.reportVersion}
                                      </td>
                                      <td className="px-2.5 py-1.5 font-mono tabular-nums">
                                        {previewAudit.startDate}
                                      </td>
                                      <td className="px-2.5 py-1.5">
                                        {previewAudit.leadAuditor}
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {sec.id === 'scope' && previewAudit && (
                              <div className="rounded-sm border border-slate-200 bg-slate-50/60 px-3 py-2 text-[11px] text-slate-600 tabular-nums">
                                <strong className="text-slate-900">
                                  {previewAudit.scopeAssets.length} in-scope asset(s)
                                </strong>
                                {previewAudit.scopeAssets.length > 0 && (
                                  <span>
                                    {' · '}
                                    {previewAudit.scopeAssets
                                      .slice(0, 3)
                                      .map((a) => a.identifier)
                                      .join(', ')}
                                    {previewAudit.scopeAssets.length > 3
                                      ? ` (+${previewAudit.scopeAssets.length - 3} more)`
                                      : ''}
                                  </span>
                                )}
                              </div>
                            )}

                            {sec.id === 'compliance' && previewAudit && (
                              <div className="text-[11px] text-slate-600">
                                <strong className="text-slate-800">
                                  Active frameworks:
                                </strong>{' '}
                                {[
                                  previewAudit.complianceSettings.cvss
                                    ? 'CVSS v3.1/v4.0'
                                    : null,
                                  previewAudit.complianceSettings.owasp
                                    ? getContextualOwaspLabel(
                                        previewAudit.assessmentType
                                      )
                                    : null,
                                  previewAudit.complianceSettings.cweMitre
                                    ? 'CWE/MITRE'
                                    : null,
                                  previewAudit.complianceSettings.certIn
                                    ? 'CERT-In'
                                    : null,
                                  previewAudit.complianceSettings.iso27001
                                    ? 'ISO 27001:2022'
                                    : null,
                                  previewAudit.complianceSettings.pciDss
                                    ? 'PCI-DSS v4.0'
                                    : null,
                                  previewAudit.complianceSettings.nist80053
                                    ? 'NIST 800-53'
                                    : null,
                                  previewAudit.complianceSettings.soc2
                                    ? 'SOC 2'
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || 'CVSS'}
                              </div>
                            )}

                            {sec.id === 'summary-table' && previewAudit && (
                              <div className="overflow-x-auto pt-1">
                                <table className="w-full text-[11px] border-collapse">
                                  <thead>
                                    <tr className="bg-slate-900 text-white text-left">
                                      <th className="px-2 py-1.5 font-medium">ID</th>
                                      <th className="px-2 py-1.5 font-medium">Finding</th>
                                      <th className="px-2 py-1.5 font-medium">Severity</th>
                                      <th className="px-2 py-1.5 font-medium text-right">Status</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 border border-slate-200">
                                    {previewAudit.findings.slice(0, 4).map((f) => (
                                      <tr key={f.id}>
                                        <td className="px-2 py-1.5 font-mono text-slate-500 whitespace-nowrap">
                                          {f.findingCode}
                                        </td>
                                        <td className="px-2 py-1.5 text-slate-800 max-w-[240px] truncate">
                                          {f.title}
                                        </td>
                                        <td className="px-2 py-1.5 whitespace-nowrap">
                                          <span
                                            className={`inline-block rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${SEVERITY_BADGE_CLASS[f.severity]}`}
                                          >
                                            {f.severity}
                                          </span>
                                        </td>
                                        <td className="px-2 py-1.5 text-right text-slate-600 whitespace-nowrap">
                                          {f.currentStatus}
                                        </td>
                                      </tr>
                                    ))}
                                    {previewAudit.findings.length === 0 && (
                                      <tr>
                                        <td
                                          colSpan={4}
                                          className="px-2 py-3 text-center text-slate-400"
                                        >
                                          No findings recorded for this audit yet.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {sec.id === 'findings' && (
                              <div className="rounded-sm border border-slate-200 bg-slate-50/50 px-3 py-2 text-[11px] text-slate-600">
                                {previewAudit?.findings.length || 0} technical finding writeup(s) will render in full
                                {draft.includePoCImages
                                  ? ' with embedded annotated PoC screenshots.'
                                  : ' in concise text mode (raw PoC screenshots omitted).'}
                              </div>
                            )}

                            {sec.id === 'retest-closure' && isClosurePreview && (
                              <div className="rounded-sm border border-emerald-200 bg-emerald-50/60 px-3.5 py-3 flex items-center justify-between gap-4 text-[11px]">
                                <div>
                                  <div className="font-semibold text-emerald-900">
                                    Authorized Signatory: {branding.signatoryName}
                                  </div>
                                  <div className="text-emerald-800 mt-0.5">
                                    {branding.signatoryTitle} · {branding.certInEmpanelledId}
                                  </div>
                                </div>
                                <div className="font-mono font-semibold text-emerald-800 tabular-nums shrink-0">
                                  {previewReadiness?.percentage ?? 0}% Verified
                                </div>
                              </div>
                            )}
                          </section>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Running Footer */}
                <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4 text-[10px] text-slate-400">
                  <span className="truncate">{branding.confidentialityFooter}</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {branding.certInEmpanelledId}
                  </span>
                </div>
              </article>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: USE TEMPLATE / GENERATE REPORT
          ===================================================================== */}
      {generateModalTemplate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="generate-report-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 no-print"
          onClick={() => !exporting && setGenerateModalTemplate(null)}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-100">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] font-medium text-slate-500">
                  {generateModalTemplate.category} ·{' '}
                  {generateModalTemplate.sections.filter((s) => s.enabled).length}/
                  {generateModalTemplate.sections.length} sections
                </div>
                <h2
                  id="generate-report-modal-title"
                  className="text-base font-semibold text-slate-900 truncate"
                >
                  Generate: {generateModalTemplate.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setGenerateModalTemplate(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Select Target Audit ({clients.length} clients · {audits.length} audits)
                </span>
                <SearchableAuditPicker
                  clients={clients}
                  audits={audits}
                  selectedAuditId={generateAuditId}
                  onSelect={setGenerateAuditId}
                  placeholder="Search client, industry, or audit title..."
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Export Format
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setExportFormat('docx')}
                    className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                      exportFormat === 'docx'
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <FileText className="h-4 w-4 mb-1" />
                    <div className="text-xs font-semibold">Word (.docx)</div>
                    <div className="text-[10px] text-slate-500">Custom sections</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExportFormat('xlsx')}
                    className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                      exportFormat === 'xlsx'
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <FileSpreadsheet className="h-4 w-4 mb-1" />
                    <div className="text-xs font-semibold">Excel (.xlsx)</div>
                    <div className="text-[10px] text-slate-500">3-sheet tracker</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExportFormat('pdf')}
                    className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                      exportFormat === 'pdf'
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Printer className="h-4 w-4 mb-1" />
                    <div className="text-xs font-semibold">Print PDF</div>
                    <div className="text-[10px] text-slate-500">A4 preview print</div>
                  </button>
                </div>
              </div>

              {exportFormat === 'docx' &&
                generateModalTemplate.sections.filter((s) => s.enabled).length ===
                  0 && (
                  <p className="text-xs text-red-600">
                    This template has zero enabled sections. Open Customize to enable at least one section before exporting Word (.docx).
                  </p>
                )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setGenerateModalTemplate(null)}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  exporting ||
                  (exportFormat === 'docx' &&
                    generateModalTemplate.sections.filter((s) => s.enabled)
                      .length === 0)
                }
                onClick={handleExecuteExport}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Generating...' : 'Generate & Download'}
              </button>
            </div>
          </div>
        </div>
      )}

      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 no-print"
          onClick={() => {
            if (!isExtracting) setImportModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-template-modal-title"
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2
                  id="import-template-modal-title"
                  className="text-sm font-bold text-slate-900"
                >
                  Import PDF or DOCX Report as Template
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Extract section order, toggles, and boilerplate into an editable draft before saving.
                </p>
              </div>
              <button
                type="button"
                disabled={isExtracting}
                aria-label="Close import modal"
                onClick={() => setImportModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <input
                ref={importFileInputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  handleSelectImportFile(f);
                  e.target.value = '';
                }}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isExtracting) setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  if (isExtracting) return;
                  const dropped = e.dataTransfer.files?.[0] || null;
                  handleSelectImportFile(dropped);
                }}
                onClick={() => {
                  if (!isExtracting) importFileInputRef.current?.click();
                }}
                className={`rounded-lg border border-dashed px-5 py-6 text-center cursor-pointer transition-colors ${
                  isDraggingFile
                    ? 'border-slate-900 bg-slate-100'
                    : importFile
                    ? 'border-slate-400 bg-slate-50'
                    : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <Upload className="h-5 w-5 text-slate-500 mx-auto mb-2" />
                {importFile ? (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-900 truncate max-w-full">
                      {importFile.name}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {importFileKind?.toUpperCase()} ·{' '}
                      {(importFile.size / (1024 * 1024) >= 1
                        ? `${(importFile.size / (1024 * 1024)).toFixed(1)} MB`
                        : `${Math.max(1, Math.round(importFile.size / 1024))} KB`)}
                      {' · Click to replace'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-800">
                      Drop a .pdf or .docx report here, or click to browse
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Maximum file size 20 MB · Never modifies your original file
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-700">
                  Extraction Method
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100">
                  <button
                    type="button"
                    disabled={isExtracting}
                    onClick={() => {
                      setExtractMode('ai');
                      setImportError(null);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      extractMode === 'ai'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    AI Extraction (PDF / DOCX)
                  </button>
                  <button
                    type="button"
                    disabled={isExtracting || importFileKind === 'pdf'}
                    onClick={() => {
                      setExtractMode('offline');
                      setImportError(null);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                      extractMode === 'offline'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Offline DOCX Parse
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  {extractMode === 'ai'
                    ? 'Detects section sequence, compliance tags, and generalizes boilerplate with merge tokens. PDFs require AI Extraction.'
                    : 'Parses Word headings, section order, and opening paragraphs locally in your browser with zero network calls.'}
                </p>
              </div>

              {isExtracting && extractStatus && (
                <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  {extractStatus}
                </div>
              )}

              {importError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 space-y-2">
                  <div>{importError}</div>
                  {importFileKind === 'docx' && extractMode === 'ai' && (
                    <button
                      type="button"
                      disabled={isExtracting}
                      onClick={() => void handleRunTemplateImport('offline')}
                      className="rounded border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                    >
                      Use Offline DOCX Parse instead
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isExtracting}
                onClick={() => setImportModalOpen(false)}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!importFile || isExtracting}
                onClick={() => void handleRunTemplateImport()}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
              >
                <FileText className="h-3.5 w-3.5" />
                {isExtracting ? 'Extracting…' : 'Extract Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
