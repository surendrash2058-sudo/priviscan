import { useEffect, useRef, useState } from 'react';
import {
  ContentInputItem,
  HistoryEntry,
  ItemProtectionState,
  PrivacySettings,
  ProtectedItemOutput,
  ScanReport,
  ScreenId,
} from './domain/types.ts';
import {
  createInitialProtectionState,
  generateProtectedCopy,
} from './engine/protectionEngine.ts';
import {
  createSampleGpsPhotoItem,
  createSampleSensitivePdfItem,
  createSampleSensitiveTextItem,
  loadSampleImageItem,
} from './engine/sampleFactory.ts';
import {
  ScanProgressUpdate,
  executePrivacyScan,
} from './engine/scanCoordinator.ts';
import { revokeTemporaryUrls } from './engine/shareEngine.ts';
import {
  appendHistoryEntry,
  clearAllHistory,
  deleteHistoryEntry,
  loadPrivacySettings,
  loadScanHistory,
  savePrivacySettings,
} from './engine/storageService.ts';
import { HomeDashboard } from './components/HomeDashboard.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { ProtectionEditorView } from './components/ProtectionEditorView.tsx';
import { ReviewAndShareView } from './components/ReviewAndShareView.tsx';
import { RiskReportView } from './components/RiskReportView.tsx';
import { ScanProgressView } from './components/ScanProgressView.tsx';
import { SelectContentView } from './components/SelectContentView.tsx';
import { SettingsAndArchitectureView } from './components/SettingsAndArchitectureView.tsx';
import { TopNav } from './components/TopNav.tsx';

export default function App() {
  const [settings, setSettings] = useState<PrivacySettings>(() => loadPrivacySettings());
  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    loadScanHistory(loadPrivacySettings())
  );

  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [presetKind, setPresetKind] = useState<'image' | 'pdf' | 'text' | undefined>(undefined);
  const [queuedItems, setQueuedItems] = useState<ContentInputItem[]>([]);

  const [scanProgress, setScanProgress] = useState<ScanProgressUpdate>({
    stage: 'Initializing',
    detail: '',
    currentItemIndex: 0,
    totalItems: 0,
    percent: 0,
  });
  const [scanError, setScanError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [scanReport, setScanReport] = useState<ScanReport | null>(null);
  const [imageElements, setImageElements] = useState<Map<string, HTMLImageElement>>(new Map());
  const [pdfCanvases, setPdfCanvases] = useState<Map<string, Map<number, HTMLCanvasElement>>>(
    new Map()
  );

  const [protectionStates, setProtectionStates] = useState<Record<string, ItemProtectionState>>({});
  const [protectedOutputs, setProtectedOutputs] = useState<ProtectedItemOutput[]>([]);
  const [isSavingProtected, setIsSavingProtected] = useState(false);

  const [rescanReport, setRescanReport] = useState<ScanReport | null>(null);
  const [isRescanning, setIsRescanning] = useState(false);

  // Handle incoming ?shared_text= query parameter (Web Share Target / deep link support)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedText = params.get('shared_text') || params.get('text');
    if (sharedText && sharedText.trim()) {
      setQueuedItems([
        {
          id: `shared_${Date.now()}`,
          kind: 'text',
          name: 'Shared Incoming Text',
          mimeType: 'text/plain',
          sizeBytes: new Blob([sharedText]).size,
          textContent: sharedText,
          addedAt: Date.now(),
        },
      ]);
      setActiveScreen('select');
    }
  }, []);

  const updateSettings = (next: PrivacySettings) => {
    setSettings(next);
    savePrivacySettings(next);
    setHistory(loadScanHistory(next));
  };

  const handleStartScanNavigation = (kind?: 'image' | 'pdf' | 'text') => {
    setPresetKind(kind);
    setActiveScreen('select');
  };

  const handleRunScan = async (overrideItems?: ContentInputItem[]) => {
    const targets = overrideItems ?? queuedItems;
    if (targets.length === 0) return;

    // Clean up previous temporary protected URLs
    revokeTemporaryUrls(protectedOutputs.map((o) => o.previewUrl));
    setProtectedOutputs([]);
    setRescanReport(null);
    setScanError(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setScanProgress({
      stage: 'Starting local scan',
      detail: 'Preparing privacy analyzers',
      currentItemIndex: 1,
      totalItems: targets.length,
      percent: 5,
    });
    setActiveScreen('scanning');

    try {
      const bundle = await executePrivacyScan(
        targets,
        settings,
        (update) => setScanProgress(update),
        controller.signal
      );

      setScanReport(bundle.report);
      setImageElements(bundle.imageElements);
      setPdfCanvases(bundle.pdfCanvases);

      // Build initial protection states
      const initialProt: Record<string, ItemProtectionState> = {};
      for (const sc of bundle.report.items) {
        initialProt[sc.item.id] = createInitialProtectionState(
          sc.item,
          sc.findings,
          settings.autoStripExifDefault
        );
      }
      setProtectionStates(initialProt);

      // Record summary-only local history
      const categories = Array.from(
        new Set(
          bundle.report.items.flatMap((it) => it.findings.map((f) => f.categoryLabel))
        )
      );
      const entry: HistoryEntry = {
        id: bundle.report.id,
        createdAt: bundle.report.createdAt,
        itemNames: bundle.report.items.map((it) => it.item.name),
        itemKinds: Array.from(new Set(bundle.report.items.map((it) => it.item.kind))),
        overallStatus: bundle.report.overallStatus,
        highestRisk: bundle.report.highestRisk,
        findingsCount: bundle.report.totalFindings,
        categoryLabels: categories,
        protectionApplied: false,
        appliedActionsSummary: [],
        sharedConfirmed: false,
      };
      setHistory(appendHistoryEntry(entry, settings));
      setActiveScreen('report');
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Scan interrupted.');
    }
  };

  const handleLoadSample = async (
    sampleType: 'receipt' | 'travel' | 'beach' | 'gps' | 'pdf' | 'text'
  ) => {
    let item: ContentInputItem;
    if (sampleType === 'gps') {
      item = await createSampleGpsPhotoItem();
    } else if (sampleType === 'pdf') {
      item = await createSampleSensitivePdfItem();
    } else if (sampleType === 'text') {
      item = createSampleSensitiveTextItem();
    } else {
      item = await loadSampleImageItem(sampleType);
    }

    const nextQueue = [item];
    setQueuedItems(nextQueue);
    await handleRunScan(nextQueue);
  };

  const handleDismissFinding = (itemId: string, findingId: string) => {
    if (!scanReport) return;

    const updatedItems = scanReport.items.map((sc) => {
      if (sc.item.id !== itemId) return sc;
      const updatedFindings = sc.findings.map((f) =>
        f.id === findingId ? { ...f, dismissed: !f.dismissed } : f
      );
      return { ...sc, findings: updatedFindings };
    });

    const activeCount = updatedItems.reduce(
      (sum, it) => sum + it.findings.filter((f) => !f.dismissed).length,
      0
    );

    const updatedReport: ScanReport = {
      ...scanReport,
      items: updatedItems,
      totalFindings: activeCount,
    };
    setScanReport(updatedReport);

    // Sync auto-redaction regions for dismissed findings
    const targetScanned = updatedItems.find((it) => it.item.id === itemId);
    if (targetScanned && protectionStates[itemId]) {
      const dismissedIds = new Set(
        targetScanned.findings.filter((f) => f.dismissed).map((f) => f.id)
      );
      const currentProt = protectionStates[itemId];
      const filteredRegions = currentProt.regions.filter(
        (r) => !r.findingId || !dismissedIds.has(r.findingId)
      );

      // If visual safety was dismissed, also turn off auto whole-image blur
      const visualDismissed = targetScanned.findings.some(
        (f) => f.category === 'explicit_visual' && f.dismissed
      );

      setProtectionStates({
        ...protectionStates,
        [itemId]: {
          ...currentProt,
          regions: filteredRegions,
          wholeImageMode: visualDismissed ? null : currentProt.wholeImageMode,
        },
      });
    }
  };

  const handleSaveProtectedAndReview = async () => {
    if (!scanReport) return;
    setIsSavingProtected(true);
    try {
      revokeTemporaryUrls(protectedOutputs.map((o) => o.previewUrl));
      const outputs: ProtectedItemOutput[] = [];

      for (const sc of scanReport.items) {
        if (sc.status === 'scan_failed' && sc.item.kind !== 'text') continue;
        const st =
          protectionStates[sc.item.id] ??
          createInitialProtectionState(sc.item, sc.findings, settings.autoStripExifDefault);

        const out = await generateProtectedCopy(
          sc.item,
          sc.findings,
          st,
          imageElements.get(sc.item.id),
          pdfCanvases.get(sc.item.id)
        );
        outputs.push(out);
      }

      setProtectedOutputs(outputs);
      setRescanReport(null);

      // Update history summary to mark protection applied
      const existing = history.find((h) => h.id === scanReport.id);
      if (existing) {
        const updatedEntry: HistoryEntry = {
          ...existing,
          protectionApplied: true,
          appliedActionsSummary: outputs.flatMap((o) => o.appliedActions),
        };
        setHistory(appendHistoryEntry(updatedEntry, settings));
      }

      setActiveScreen('review');
    } finally {
      setIsSavingProtected(false);
    }
  };

  const handleRescanProtected = async () => {
    if (protectedOutputs.length === 0) return;
    setIsRescanning(true);
    try {
      const itemsToRescan: ContentInputItem[] = protectedOutputs.map((out) => ({
        id: `rescan_${out.itemId}`,
        kind:
          out.mimeType === 'application/pdf'
            ? 'pdf'
            : out.mimeType.startsWith('image/')
              ? 'image'
              : 'text',
        name: out.fileName,
        mimeType: out.mimeType,
        sizeBytes: out.sizeBytes,
        file: new File([out.blob], out.fileName, { type: out.mimeType }),
        textContent: out.textOutput,
        previewUrl: out.previewUrl,
        addedAt: Date.now(),
      }));

      const bundle = await executePrivacyScan(itemsToRescan, settings);
      setRescanReport(bundle.report);
    } finally {
      setIsRescanning(false);
    }
  };

  const handleApprovedShareComplete = () => {
    if (!scanReport) return;
    const existing = history.find((h) => h.id === scanReport.id);
    if (existing) {
      setHistory(
        appendHistoryEntry(
          {
            ...existing,
            sharedConfirmed: true,
          },
          settings
        )
      );
    }
  };

  const handleCancelSharingAndCleanup = () => {
    revokeTemporaryUrls(protectedOutputs.map((o) => o.previewUrl));
    setProtectedOutputs([]);
    setRescanReport(null);
    setActiveScreen('home');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B162C] pb-20 md:pb-0">
      <TopNav
        activeScreen={activeScreen}
        onNavigate={(screen) => setActiveScreen(screen)}
        onStartScan={() => handleStartScanNavigation()}
      />

      <main className="flex-1">
        {activeScreen === 'home' && (
          <HomeDashboard
            settings={settings}
            history={history}
            onStartScan={handleStartScanNavigation}
            onLoadSample={handleLoadSample}
            onNavigate={setActiveScreen}
          />
        )}

        {activeScreen === 'select' && (
          <SelectContentView
            items={queuedItems}
            settings={settings}
            presetKind={presetKind}
            onAddItems={(newItems) => setQueuedItems((prev) => [...prev, ...newItems])}
            onRemoveItem={(id) =>
              setQueuedItems((prev) => prev.filter((item) => item.id !== id))
            }
            onClearItems={() => setQueuedItems([])}
            onRunScan={() => void handleRunScan()}
            onBack={() => setActiveScreen('home')}
          />
        )}

        {activeScreen === 'scanning' && (
          <ScanProgressView
            items={queuedItems}
            progress={scanProgress}
            errorMessage={scanError}
            onCancel={() => {
              abortControllerRef.current?.abort();
              setActiveScreen('select');
            }}
            onBackToSelect={() => setActiveScreen('select')}
          />
        )}

        {activeScreen === 'report' && scanReport && (
          <RiskReportView
            report={scanReport}
            onDismissFinding={handleDismissFinding}
            onProceedToProtect={() => setActiveScreen('protect')}
            onBackToSelect={() => setActiveScreen('select')}
          />
        )}

        {activeScreen === 'protect' && scanReport && (
          <ProtectionEditorView
            report={scanReport}
            protectionStates={protectionStates}
            imageElements={imageElements}
            pdfCanvases={pdfCanvases}
            onUpdateProtectionState={(itemId, next) =>
              setProtectionStates((prev) => ({ ...prev, [itemId]: next }))
            }
            onSaveAndReview={handleSaveProtectedAndReview}
            onBackToReport={() => setActiveScreen('report')}
            isSaving={isSavingProtected}
          />
        )}

        {activeScreen === 'review' && scanReport && (
          <ReviewAndShareView
            report={scanReport}
            protectedOutputs={protectedOutputs}
            rescanReport={rescanReport}
            isRescanning={isRescanning}
            onRescanProtected={handleRescanProtected}
            onReturnToEditor={() => setActiveScreen('protect')}
            onCancelSharing={handleCancelSharingAndCleanup}
            onApprovedShareComplete={handleApprovedShareComplete}
          />
        )}

        {activeScreen === 'history' && (
          <HistoryView
            history={history}
            settings={settings}
            onDeleteEntry={(id) => setHistory(deleteHistoryEntry(id, settings))}
            onClearAll={() => {
              clearAllHistory();
              setHistory([]);
            }}
            onStartNewScan={() => handleStartScanNavigation()}
          />
        )}

        {activeScreen === 'settings' && (
          <SettingsAndArchitectureView
            settings={settings}
            onUpdateSettings={updateSettings}
            onClearHistory={() => {
              clearAllHistory();
              setHistory([]);
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12 py-6 hidden md:block">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between text-xs text-slate-500">
          <span>PriviScan · Pre-Sharing Privacy Checkpoint</span>
          <span>Local-first inspection · Original files remain unchanged</span>
        </div>
      </footer>

      <MobileBottomNav activeScreen={activeScreen} onNavigate={setActiveScreen} />
    </div>
  );
}
