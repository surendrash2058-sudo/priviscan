import {
  DEFAULT_PRIVACY_SETTINGS,
  HistoryEntry,
  PrivacySettings,
} from '../domain/types.ts';

const SETTINGS_KEY = 'priviscan_settings_v1';
const HISTORY_KEY = 'priviscan_history_v1';

export function loadPrivacySettings(): PrivacySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_PRIVACY_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PrivacySettings>;
    return {
      ...DEFAULT_PRIVACY_SETTINGS,
      ...parsed,
      customSensitiveTerms: Array.isArray(parsed.customSensitiveTerms)
        ? parsed.customSensitiveTerms
        : DEFAULT_PRIVACY_SETTINGS.customSensitiveTerms,
    };
  } catch {
    return DEFAULT_PRIVACY_SETTINGS;
  }
}

export function savePrivacySettings(settings: PrivacySettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadScanHistory(settings: PrivacySettings): HistoryEntry[] {
  if (!settings.saveHistory || settings.retentionPolicy === 'immediate') {
    return [];
  }
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const entries = JSON.parse(raw) as HistoryEntry[];
    if (!Array.isArray(entries)) return [];

    const now = Date.now();
    const maxAgeMs =
      settings.retentionPolicy === '24h'
        ? 24 * 60 * 60 * 1000
        : settings.retentionPolicy === '7d'
          ? 7 * 24 * 60 * 60 * 1000
          : Infinity;

    const filtered = entries.filter((e) => now - e.createdAt <= maxAgeMs);
    if (filtered.length !== entries.length) {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(filtered));
    }
    return filtered;
  } catch {
    return [];
  }
}

/**
 * Persists only redacted summary metadata. Never saves raw sensitive text,
 * passwords, OTPs, card numbers, or original image blobs.
 */
export function appendHistoryEntry(
  entry: HistoryEntry,
  settings: PrivacySettings
): HistoryEntry[] {
  if (!settings.saveHistory || settings.retentionPolicy === 'immediate') {
    return [];
  }
  const existing = loadScanHistory(settings);
  const updated = [entry, ...existing.filter((e) => e.id !== entry.id)].slice(0, 50);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Handle storage full gracefully
  }
  return updated;
}

export function deleteHistoryEntry(id: string, settings: PrivacySettings): HistoryEntry[] {
  const existing = loadScanHistory(settings);
  const updated = existing.filter((e) => e.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function clearAllHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
}
