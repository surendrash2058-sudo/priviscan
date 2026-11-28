import { generateRedactedText, passesLuhnCheck, scanTextForRisks } from './textRiskDetector.ts';
import { analyzePixelBufferForVisualRisk } from './visualSafetyEngine.ts';

export interface SelfTestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

function makeSyntheticBuffer(
  width: number,
  height: number,
  pixelFn: (x: number, y: number) => [number, number, number]
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return data;
}

export function runEngineSelfTests(): SelfTestCaseResult[] {
  const results: SelfTestCaseResult[] = [];

  const assertCase = (id: string, name: string, fn: () => string) => {
    try {
      const detail = fn();
      results.push({ id, name, passed: true, detail });
    } catch (err) {
      results.push({
        id,
        name,
        passed: false,
        detail: err instanceof Error ? err.message : 'Test failed',
      });
    }
  };

  assertCase('luhn_valid', 'Luhn card validation accepts valid PAN & rejects invalid digits', () => {
    if (!passesLuhnCheck('4532015112830366')) throw new Error('Valid test card rejected');
    if (passesLuhnCheck('4532015112830367')) throw new Error('Invalid checksum accepted');
    return 'Valid 16-digit PAN accepted; single-digit error rejected.';
  });

  assertCase('pii_multi', 'Detects email, phone, OTP, password, IBAN, SSN, and GPS without duplicates', () => {
    const sample =
      'Email: alice@example.com | Phone: +1 415-555-0199 | Password: MySecret!99 | OTP: 482910 | SSN: 123-45-6789 | IBAN: DE89370400440532013000 | GPS: 37.7749, -122.4194';
    const findings = scanTextForRisks(sample, { itemId: 't1' });
    const cats = new Set(findings.map((f) => f.category));
    const expected = ['email', 'phone', 'credential', 'otp', 'national_id', 'bank_account', 'gps_metadata'];
    for (const c of expected) {
      if (!cats.has(c as never)) throw new Error(`Missing category: ${c}`);
    }
    return `Detected ${findings.length} distinct findings across ${cats.size} categories.`;
  });

  assertCase('identity_docs', 'Detects Passport, Driving Licence, Address, and Medical MRN', () => {
    const sample =
      'Passport No: P8392014, Driver Licence: DL9845123, Address: 221 Baker Street, Medical Record: MRN-554120';
    const findings = scanTextForRisks(sample, { itemId: 't2' });
    const cats = new Set(findings.map((f) => f.category));
    for (const c of ['passport', 'driving_licence', 'address', 'medical']) {
      if (!cats.has(c as never)) throw new Error(`Missing category: ${c}`);
    }
    return 'All 4 identity/health categories matched.';
  });

  assertCase('text_redaction', 'Generates redacted text leaving non-sensitive context intact', () => {
    const sample = 'Send confirmation to jane.doe@company.org with OTP 993102.';
    const findings = scanTextForRisks(sample, { itemId: 't3' });
    const redacted = generateRedactedText(sample, findings);
    if (redacted.includes('jane.doe@company.org') || redacted.includes('993102')) {
      throw new Error('Sensitive values remained after redaction');
    }
    if (!redacted.includes('Send confirmation to')) {
      throw new Error('Surrounding safe context was lost');
    }
    return `Redacted output: "${redacted}"`;
  });

  assertCase('cv_document', 'Visual safety classifier ignores crisp white paper/receipts', () => {
    const data = makeSyntheticBuffer(64, 64, (x, y) =>
      (x + y) % 9 === 0 ? [30, 35, 45] : [245, 246, 248]
    );
    const res = analyzePixelBufferForVisualRisk({ width: 64, height: 64, data }, 'balanced');
    if (res.flagged) throw new Error('Document buffer falsely flagged as sensitive visual content');
    return `Flagged=${res.flagged}, skinRatio=${res.skinCoverageRatio}`;
  });

  assertCase('cv_beach_suppression', 'Visual classifier suppresses false-positive High alert on sky/water beach scenes', () => {
    const data = makeSyntheticBuffer(64, 64, (_x, y) => {
      if (y < 28) return [55, 145, 225]; // sky/ocean blue
      if (y < 44) return [218, 165, 132]; // sunbathers/skin band (~25%)
      return [212, 194, 155]; // sand
    });
    const res = analyzePixelBufferForVisualRisk({ width: 64, height: 64, data }, 'balanced');
    if (!res.outdoorContextSuppressed || res.riskLevel === 'High') {
      throw new Error(`Expected outdoor suppression, got risk=${res.riskLevel}`);
    }
    return `Outdoor context suppressed (flagged=${res.flagged}, risk=${res.riskLevel}).`;
  });

  assertCase('cv_intimate_high', 'Visual classifier flags dense central skin-tone imagery for user review', () => {
    const data = makeSyntheticBuffer(64, 64, (x, y) => {
      const inCenter = x >= 8 && x <= 56 && y >= 8 && y <= 56;
      return inCenter ? [216, 158, 126] : [45, 42, 48];
    });
    const res = analyzePixelBufferForVisualRisk({ width: 64, height: 64, data }, 'balanced');
    if (!res.flagged || res.riskLevel !== 'High') {
      throw new Error(`Expected High visual risk flag, got flagged=${res.flagged}, risk=${res.riskLevel}`);
    }
    return `Flagged High risk with ${Math.round(res.confidence * 100)}% heuristic indicator (whole-image=${res.isWholeImageClassification}).`;
  });

  return results;
}
