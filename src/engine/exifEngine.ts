import exifr from 'exifr';
import { ExifMetadataReport, RiskFinding } from '../domain/types.ts';

export async function validateFileHeader(file: File): Promise<{ valid: boolean; reason?: string }> {
  if (file.size === 0) {
    return { valid: false, reason: 'File is empty (0 bytes).' };
  }

  const headBuffer = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(headBuffer);

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const header = String.fromCharCode(...bytes.slice(0, 5));
    if (header !== '%PDF-') {
      return {
        valid: false,
        reason: 'Invalid or corrupted PDF header (missing %PDF- signature).',
      };
    }
    return { valid: true };
  }

  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng =
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isGif = bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
    const isWebp =
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    const isBmp = bytes[0] === 0x42 && bytes[1] === 0x4d;

    if (!isJpeg && !isPng && !isGif && !isWebp && !isBmp) {
      return {
        valid: false,
        reason: 'Unrecognized or corrupted image file signature.',
      };
    }
    return { valid: true };
  }

  return { valid: true };
}

export async function inspectImageExif(
  fileOrBlob: Blob,
  itemId: string
): Promise<{ report: ExifMetadataReport; findings: RiskFinding[] }> {
  try {
    const parsed = await exifr.parse(fileOrBlob, {
      gps: true,
      exif: true,
      tiff: true,
    });

    if (!parsed) {
      return {
        report: { hasExif: false, hasGps: false },
        findings: [],
      };
    }

    const lat = typeof parsed.latitude === 'number' ? parsed.latitude : undefined;
    const lon = typeof parsed.longitude === 'number' ? parsed.longitude : undefined;
    const hasGps = lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon);

    const report: ExifMetadataReport = {
      hasExif: true,
      hasGps,
      latitude: lat,
      longitude: lon,
      altitude: typeof parsed.GPSAltitude === 'number' ? parsed.GPSAltitude : undefined,
      cameraMake: typeof parsed.Make === 'string' ? parsed.Make : undefined,
      cameraModel: typeof parsed.Model === 'string' ? parsed.Model : undefined,
      capturedAt:
        parsed.DateTimeOriginal instanceof Date
          ? parsed.DateTimeOriginal.toISOString()
          : typeof parsed.DateTimeOriginal === 'string'
            ? parsed.DateTimeOriginal
            : undefined,
      software: typeof parsed.Software === 'string' ? parsed.Software : undefined,
    };

    const findings: RiskFinding[] = [];

    if (hasGps) {
      findings.push({
        id: `${itemId}_exif_gps`,
        itemId,
        category: 'gps_metadata',
        categoryLabel: 'GPS & Location Metadata',
        riskLevel: 'High',
        maskedExcerpt: `${lat!.toFixed(2)}°, ${lon!.toFixed(2)}° (EXIF GPS)`,
        locationLabel: 'Image EXIF GPS Header',
        explanation:
          'Embedded GPS coordinates reveal the exact physical location where this photo was taken (such as your home, school, or workplace).',
        suggestedAction: 'Strip EXIF & GPS metadata before sharing.',
      });
    } else if (report.cameraMake || report.cameraModel || report.capturedAt) {
      const deviceInfo = [report.cameraMake, report.cameraModel].filter(Boolean).join(' ');
      findings.push({
        id: `${itemId}_exif_device`,
        itemId,
        category: 'gps_metadata',
        categoryLabel: 'Device & Timestamp EXIF',
        riskLevel: 'Low',
        maskedExcerpt: deviceInfo || 'Capture timestamp metadata',
        locationLabel: 'Image EXIF Header',
        explanation:
          'Camera model and capture timestamps can correlate photos across platforms or reveal when a file was created.',
        suggestedAction: 'Keep "Strip EXIF Metadata" enabled when exporting the protected copy.',
      });
    }

    return { report, findings };
  } catch (err) {
    return {
      report: {
        hasExif: false,
        hasGps: false,
        parseError: err instanceof Error ? err.message : 'Unable to parse EXIF metadata',
      },
      findings: [],
    };
  }
}
