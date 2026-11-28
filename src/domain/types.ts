export type ScreenId =
  | 'home'
  | 'select'
  | 'scanning'
  | 'report'
  | 'protect'
  | 'review'
  | 'history'
  | 'settings';

export type ContentKind = 'image' | 'pdf' | 'text';

export type RiskLevel = 'Low' | 'Medium' | 'High';

export type ScanOutcomeStatus =
  | 'no_patterns_found'
  | 'potential_risk_detected'
  | 'content_not_fully_scanned'
  | 'scan_failed';

export type FindingCategory =
  | 'email'
  | 'phone'
  | 'credential'
  | 'otp'
  | 'bank_account'
  | 'payment_card'
  | 'passport'
  | 'national_id'
  | 'driving_licence'
  | 'address'
  | 'gps_metadata'
  | 'medical'
  | 'explicit_visual'
  | 'custom';

export interface NormalizedBox {
  /** Normalized 0..1 coordinates relative to image or page dimensions */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RiskFinding {
  id: string;
  itemId: string;
  category: FindingCategory;
  categoryLabel: string;
  riskLevel: RiskLevel;
  /** Masked preview only — never log raw secrets */
  maskedExcerpt: string;
  locationLabel: string;
  explanation: string;
  suggestedAction: string;
  pageNumber?: number;
  box?: NormalizedBox;
  textRange?: { start: number; end: number };
  confidenceNote?: string;
  dismissed?: boolean;
  protectedApplied?: boolean;
}

export interface ExifMetadataReport {
  hasExif: boolean;
  hasGps: boolean;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  cameraMake?: string;
  cameraModel?: string;
  capturedAt?: string;
  software?: string;
  parseError?: string;
}

export interface VisualClassificationResult {
  analyzed: boolean;
  flagged: boolean;
  riskLevel: RiskLevel;
  confidence: number;
  category: string;
  reason: string;
  suggestedAction: string;
  isWholeImageClassification: boolean;
  localizedRegion?: NormalizedBox;
  skinCoverageRatio: number;
  outdoorContextSuppressed: boolean;
  error?: string;
}

export interface PdfPageScanStatus {
  pageNumber: number;
  method: 'text_layer' | 'ocr' | 'failed' | 'skipped_limit';
  statusNote?: string;
  renderedWidth: number;
  renderedHeight: number;
  previewDataUrl?: string;
  extractedTextLength: number;
}

export interface ContentInputItem {
  id: string;
  kind: ContentKind;
  name: string;
  mimeType: string;
  sizeBytes: number;
  file?: File;
  textContent?: string;
  previewUrl?: string;
  width?: number;
  height?: number;
  addedAt: number;
  validationError?: string;
}

export type RedactionMode = 'blur' | 'pixelate' | 'solid';

export interface RedactionRegion {
  id: string;
  itemId: string;
  pageNumber?: number;
  box: NormalizedBox;
  mode: RedactionMode;
  intensity: number;
  source: 'auto' | 'manual';
  label: string;
  findingId?: string;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ItemProtectionState {
  itemId: string;
  regions: RedactionRegion[];
  wholeImageMode: RedactionMode | null;
  wholeImageIntensity: number;
  stripMetadata: boolean;
  cropRect: CropRect | null;
  redactedTextOverride?: string;
}

export interface ProtectedItemOutput {
  itemId: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  previewUrl: string;
  sizeBytes: number;
  textOutput?: string;
  appliedActions: string[];
  metadataStripped: boolean;
  permanentPdfRedactionNote?: string;
}

export interface ScannedItemResult {
  item: ContentInputItem;
  status: ScanOutcomeStatus;
  findings: RiskFinding[];
  exif?: ExifMetadataReport;
  visual?: VisualClassificationResult;
  ocrAttempted: boolean;
  ocrSucceeded: boolean;
  ocrError?: string;
  extractedText: string;
  pdfPages?: PdfPageScanStatus[];
  incompleteReasons: string[];
  failureReason?: string;
}

export interface ScanReport {
  id: string;
  createdAt: number;
  overallStatus: ScanOutcomeStatus;
  highestRisk: RiskLevel | 'None';
  items: ScannedItemResult[];
  totalFindings: number;
  incompleteItemsCount: number;
  failedItemsCount: number;
  summaryText: string;
}

export interface HistoryEntry {
  id: string;
  createdAt: number;
  itemNames: string[];
  itemKinds: ContentKind[];
  overallStatus: ScanOutcomeStatus;
  highestRisk: RiskLevel | 'None';
  findingsCount: number;
  categoryLabels: string[];
  protectionApplied: boolean;
  appliedActionsSummary: string[];
  sharedConfirmed: boolean;
}

export type RetentionPolicy = 'immediate' | '24h' | '7d' | 'manual';

export interface PrivacySettings {
  saveHistory: boolean;
  retentionPolicy: RetentionPolicy;
  enableOcr: boolean;
  enableVisualClassifier: boolean;
  visualSensitivityThreshold: 'strict' | 'balanced' | 'conservative';
  autoStripExifDefault: boolean;
  maxFileSizeMb: number;
  maxPdfPages: number;
  customSensitiveTerms: string[];
}

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  saveHistory: true,
  retentionPolicy: '7d',
  enableOcr: true,
  enableVisualClassifier: true,
  visualSensitivityThreshold: 'balanced',
  autoStripExifDefault: true,
  maxFileSizeMb: 25,
  maxPdfPages: 12,
  customSensitiveTerms: ['CONFIDENTIAL', 'INTERNAL USE ONLY', 'DO NOT DISTRIBUTE'],
};

export const CATEGORY_LABELS: Record<FindingCategory, string> = {
  email: 'Email Address',
  phone: 'Phone Number',
  credential: 'Password / Credential',
  otp: 'OTP / Verification Code',
  bank_account: 'Bank Account / IBAN',
  payment_card: 'Payment Card Number',
  passport: 'Passport Information',
  national_id: 'National ID / SSN',
  driving_licence: 'Driving Licence',
  address: 'Personal Address',
  gps_metadata: 'GPS & Location Metadata',
  medical: 'Medical / Health Information',
  explicit_visual: 'Sensitive Visual Content',
  custom: 'Custom Sensitive Term',
};

export function riskWeight(level: RiskLevel | 'None'): number {
  switch (level) {
    case 'High':
      return 3;
    case 'Medium':
      return 2;
    case 'Low':
      return 1;
    default:
      return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function maskSensitiveValue(value: string, visibleTail = 2): string {
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '••••';
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    const safeLocal = local.length > 2 ? `${local[0]}•••${local[local.length - 1]}` : '•••';
    return `${safeLocal}@${domain}`;
  }
  const head = trimmed.slice(0, Math.min(2, trimmed.length));
  const tail = visibleTail > 0 ? trimmed.slice(-visibleTail) : '';
  return `${head}••••${tail}`;
}
