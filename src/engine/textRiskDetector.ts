import {
  CATEGORY_LABELS,
  FindingCategory,
  NormalizedBox,
  RiskFinding,
  RiskLevel,
  maskSensitiveValue,
} from '../domain/types.ts';

export interface OcrWordBox {
  text: string;
  box: NormalizedBox;
}

export interface TextScanOptions {
  itemId: string;
  pageNumber?: number;
  locationPrefix?: string;
  customTerms?: string[];
  ocrWords?: OcrWordBox[];
}

interface RawMatch {
  category: FindingCategory;
  riskLevel: RiskLevel;
  value: string;
  start: number;
  end: number;
  explanation: string;
  suggestedAction: string;
  confidenceNote?: string;
}

/**
 * Standard Luhn check to distinguish valid payment card numbers from arbitrary numeric IDs.
 */
export function passesLuhnCheck(digitsOnly: string): boolean {
  if (digitsOnly.length < 13 || digitsOnly.length > 19) return false;
  if (/^(\d)\1+$/.test(digitsOnly)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digitsOnly.length - 1; i >= 0; i--) {
    let digit = Number.parseInt(digitsOnly[i], 10);
    if (Number.isNaN(digit)) return false;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function findBoundingBoxForText(
  matchedText: string,
  ocrWords?: OcrWordBox[]
): NormalizedBox | undefined {
  if (!ocrWords || ocrWords.length === 0) return undefined;

  const cleanNeedle = matchedText.toLowerCase().replace(/[^a-z0-9@.+]/g, '');
  if (!cleanNeedle) return undefined;

  // Single-word direct or substring match
  for (const word of ocrWords) {
    const cleanWord = word.text.toLowerCase().replace(/[^a-z0-9@.+]/g, '');
    if (!cleanWord) continue;
    if (cleanWord.includes(cleanNeedle) || (cleanWord.length >= 4 && cleanNeedle.includes(cleanWord))) {
      // Check multi-word span when matched value spans tokens
      const tokens = matchedText
        .toLowerCase()
        .split(/[\s:/,-]+/)
        .map((t) => t.replace(/[^a-z0-9@.+]/g, ''))
        .filter((t) => t.length >= 2);
      if (tokens.length <= 1) {
        return padBox(word.box);
      }
      const matchedBoxes: NormalizedBox[] = [];
      const startIndex = ocrWords.indexOf(word);
      const windowSlice = ocrWords.slice(startIndex, startIndex + tokens.length + 3);
      for (const w of windowSlice) {
        const cw = w.text.toLowerCase().replace(/[^a-z0-9@.+]/g, '');
        if (tokens.some((tok) => cw.includes(tok) || tok.includes(cw))) {
          matchedBoxes.push(w.box);
        }
      }
      if (matchedBoxes.length > 0) {
        return mergeBoxes(matchedBoxes);
      }
      return padBox(word.box);
    }
  }
  return undefined;
}

function padBox(box: NormalizedBox): NormalizedBox {
  const padX = 0.012;
  const padY = 0.008;
  const x = Math.max(0, box.x - padX);
  const y = Math.max(0, box.y - padY);
  const right = Math.min(1, box.x + box.width + padX);
  const bottom = Math.min(1, box.y + box.height + padY);
  return {
    x,
    y,
    width: Math.max(0.02, right - x),
    height: Math.max(0.02, bottom - y),
  };
}

function mergeBoxes(boxes: NormalizedBox[]): NormalizedBox {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return padBox({
    x: minX,
    y: minY,
    width: Math.max(0.02, maxX - minX),
    height: Math.max(0.02, maxY - minY),
  });
}

export function scanTextForRisks(text: string, options: TextScanOptions): RiskFinding[] {
  if (!text || !text.trim()) return [];

  const matches: RawMatch[] = [];

  const pushAll = (
    regex: RegExp,
    category: FindingCategory,
    riskLevel: RiskLevel,
    explanation: string,
    suggestedAction: string,
    filterFn?: (m: RegExpExecArray) => boolean,
    groupIndex = 0
  ) => {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (filterFn && !filterFn(m)) continue;
      const val = m[groupIndex] ?? m[0];
      const offset = groupIndex > 0 ? m[0].indexOf(val) : 0;
      const start = m.index + Math.max(0, offset);
      matches.push({
        category,
        riskLevel,
        value: val,
        start,
        end: start + val.length,
        explanation,
        suggestedAction,
      });
    }
  };

  // 1. Payment Card Numbers (Luhn-validated or explicitly masked/labeled card patterns)
  pushAll(
    /\b(?:\d[ -]*?){13,19}\b/g,
    'payment_card',
    'High',
    'A payment card number can be used for unauthorized financial transactions if shared.',
    'Blur or redact the full card digits before sharing.',
    (m) => passesLuhnCheck(m[0].replace(/\D/g, ''))
  );

  // Also flag partially masked card numbers when paired with "card" or "visa/mastercard" context
  pushAll(
    /(?:card\s*(?:number|no|#)?[:\s]+|visa|mastercard|amex)[^\n]{0,20}(\*{4}[\s*-]*\d{4}|\d{4}[\s-]*\*{4}[\s-]*\d{4})/gi,
    'payment_card',
    'Medium',
    'Partial card digits combined with card network details reveal payment account identifiers.',
    'Redact card identifiers or crop payment summary lines.',
    undefined,
    1
  );

  // 2. Passwords, API Keys, Private Keys, Secrets
  pushAll(
    /\b(?:password|passwd|pwd|passcode|pin\s*code|secret\s*key|api[_-]?key|access[_-]?token|auth[_-]?token|bearer)\s*[:=]\s*([^\s,;'"`]{4,64})/gi,
    'credential',
    'High',
    'Sharing passwords, tokens, or API credentials grants direct unauthorized access to your accounts or systems.',
    'Remove or replace the credential value before sending.',
    undefined,
    1
  );

  pushAll(
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk_live_|pk_live_|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z\-_]{30,}|xox[baprs]-[0-9A-Za-z-]{10,})\b/g,
    'credential',
    'High',
    'Cryptographic private keys or live service tokens compromise account and infrastructure security immediately.',
    'Strip the entire token/key block and rotate the secret if already exposed.'
  );

  // 3. OTP & Verification Codes
  pushAll(
    /(?:otp|one[- ]time\s*(?:password|code|pin)|verification\s*code|security\s*code|2fa\s*code|auth(?:entication)?\s*code)\s*(?:is|:|#|-)?\s*(\d{4,8})\b/gi,
    'otp',
    'High',
    'One-time verification codes allow an attacker to bypass multi-factor authentication or hijack active sessions.',
    'Redact the verification code; never forward active OTP messages.',
    undefined,
    1
  );

  // 4. Bank Account / IBAN / Routing / SWIFT
  pushAll(
    /\b[A-Z]{2}\d{2}[A-Z0-9]{11,28}\b/g,
    'bank_account',
    'High',
    'IBAN and international bank account numbers expose personal banking details and enable fraud.',
    'Redact account and routing numbers unless sharing with a verified recipient.'
  );

  pushAll(
    /\b(?:account\s*(?:no|number|#)|routing\s*(?:no|number)|iban|sort\s*code|ifsc)\s*[:#-]?\s*([A-Z0-9-]{6,22})/gi,
    'bank_account',
    'High',
    'Bank account and routing identifiers can be misused for unauthorized transfers or impersonation.',
    'Blur or replace banking numbers with a redaction marker.',
    (m) => /\d{4,}/.test(m[1]),
    1
  );

  // 5. Passport Numbers & MRZ lines
  pushAll(
    /\b(?:passport\s*(?:no|number|#)?\s*[:#-]?\s*)([A-Z0-9]{6,10})\b/gi,
    'passport',
    'High',
    'Passport numbers are high-value identity documents used for travel, KYC verification, and identity theft.',
    'Mask the passport number and MRZ machine-readable lines before sharing.',
    (m) => /\d{4,}/.test(m[1]),
    1
  );

  pushAll(
    /\bP<[A-Z]{3}[A-Z<]{10,}/g,
    'passport',
    'High',
    'Passport MRZ strings encode full legal name, passport number, nationality, and date of birth.',
    'Blur the entire bottom machine-readable zone of the passport.'
  );

  // 6. National ID / SSN / Aadhaar / Tax ID
  pushAll(
    /\b\d{3}-\d{2}-\d{4}\b/g,
    'national_id',
    'High',
    'Social Security / National ID numbers enable permanent identity theft and financial fraud.',
    'Redact all national identification digits immediately.'
  );

  pushAll(
    /\b(?:ssn|national\s*id|citizenship\s*(?:no|number)|aadhaar|nin|tax\s*id|tin)\s*[:#-]?\s*([A-Z0-9-]{6,16})/gi,
    'national_id',
    'High',
    'Government-issued national identity numbers are sensitive PII that should rarely be shared over messaging apps.',
    'Mask or redact the national ID number.',
    (m) => /\d{4,}/.test(m[1]),
    1
  );

  // 7. Driving Licence
  pushAll(
    /\b(?:driver'?s?\s*licen[cs]e|driving\s*licen[cs]e|dl\s*(?:no|number|#))\s*[:#-]?\s*([A-Z0-9-]{6,16})/gi,
    'driving_licence',
    'High',
    'Driving licence numbers combined with photo or address data facilitate identity impersonation.',
    'Blur or redact the licence number and barcode.',
    (m) => /\d{3,}/.test(m[1]),
    1
  );

  // 8. Email Addresses
  pushAll(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    'email',
    'Medium',
    'Exposing personal or work email addresses increases phishing, spam, and account-enumeration risk.',
    'Mask or blur email addresses before public or group sharing.'
  );

  // 9. Phone Numbers (international & domestic formats, filtering out short/receipt totals)
  pushAll(
    /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b|\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
    'phone',
    'Medium',
    'Phone numbers enable unsolicited contact, SIM-swap targeting, and cross-platform identity lookup.',
    'Redact phone numbers when sharing screenshots or receipts broadly.',
    (m) => m[0].replace(/\D/g, '').length >= 9 && m[0].replace(/\D/g, '').length <= 15
  );

  // 10. Street / Personal Addresses
  pushAll(
    /\b\d{1,5}\s+(?:[A-Z][a-zA-Z0-9.'-]+\s+){1,4}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Parkway|Pkwy)\.?(?:,\s*[A-Za-z ]{2,24},\s*[A-Z]{2}\s+\d{5})?\b/g,
    'address',
    'Medium',
    'Home or workplace street addresses reveal your physical location and daily whereabouts.',
    'Blur or remove residential address lines before sharing.'
  );

  // 11. GPS Coordinates in text
  pushAll(
    /\b-?(?:[1-8]?\d(?:\.\d{4,})|90(?:\.0+)?)\s*,\s*-?(?:1[0-7]\d(?:\.\d{4,})|[1-9]?\d(?:\.\d{4,})|180(?:\.0+)?)\b/g,
    'gps_metadata',
    'High',
    'Exact latitude/longitude coordinates pinpoint a physical home, workplace, or real-time location.',
    'Remove coordinate pairs before posting or sending.'
  );

  // 12. Medical / Health Information
  pushAll(
    /\b(?:patient\s*(?:id|name)|medical\s*record(?:\s*no|#)?|mrn|diagnosis|prescription|rx\s*#|blood\s*type|hiv|diabetes|psychiatric|chemotherapy|icd-10)\s*[:#-]?\s*([A-Za-z0-9 .-]{3,32})/gi,
    'medical',
    'Medium',
    'Protected health and medical details are highly sensitive personal data with long-term privacy impact.',
    'Redact patient identifiers, MRN numbers, and diagnostic notes.'
  );

  // 13. Custom Configurable Sensitive Terms
  if (options.customTerms && options.customTerms.length > 0) {
    for (const term of options.customTerms) {
      const clean = term.trim();
      if (clean.length < 3) continue;
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      pushAll(
        new RegExp(`\\b${escaped}\\b`, 'gi'),
        'custom',
        'Medium',
        `Matches your configured custom sensitive keyword ("${clean}").`,
        'Review and redact this flagged term if unintended.'
      );
    }
  }

  // Deduplicate overlapping spans (prefer higher risk, then longer match)
  const riskScore = (r: RiskLevel) => (r === 'High' ? 3 : r === 'Medium' ? 2 : 1);
  matches.sort((a, b) => {
    const diff = riskScore(b.riskLevel) - riskScore(a.riskLevel);
    if (diff !== 0) return diff;
    return b.end - b.start - (a.end - a.start);
  });

  const accepted: RawMatch[] = [];
  for (const cand of matches) {
    const overlaps = accepted.some(
      (ex) => Math.max(ex.start, cand.start) < Math.min(ex.end, cand.end)
    );
    if (!overlaps) {
      accepted.push(cand);
    }
  }

  accepted.sort((a, b) => a.start - b.start);

  return accepted.map((m, idx) => {
    const box = findBoundingBoxForText(m.value, options.ocrWords);
    const locationParts: string[] = [];
    if (options.locationPrefix) locationParts.push(options.locationPrefix);
    if (options.pageNumber) locationParts.push(`Page ${options.pageNumber}`);
    locationParts.push(`Chars ${m.start + 1}–${m.end}`);
    if (box) locationParts.push('Localized in image');

    return {
      id: `${options.itemId}_txt_${options.pageNumber ?? 0}_${idx}_${m.start}`,
      itemId: options.itemId,
      category: m.category,
      categoryLabel: CATEGORY_LABELS[m.category],
      riskLevel: m.riskLevel,
      maskedExcerpt: maskSensitiveValue(m.value),
      locationLabel: locationParts.join(' · '),
      explanation: m.explanation,
      suggestedAction: m.suggestedAction,
      pageNumber: options.pageNumber,
      box,
      textRange: { start: m.start, end: m.end },
    };
  });
}

export function generateRedactedText(sourceText: string, findings: RiskFinding[]): string {
  const ranges = findings
    .filter((f) => !f.dismissed && f.textRange)
    .map((f) => ({
      start: f.textRange!.start,
      end: f.textRange!.end,
      marker: `[REDACTED: ${f.categoryLabel.toUpperCase()}]`,
    }))
    .sort((a, b) => b.start - a.start);

  let output = sourceText;
  for (const r of ranges) {
    if (r.start >= 0 && r.end <= output.length && r.start < r.end) {
      output = output.slice(0, r.start) + r.marker + output.slice(r.end);
    }
  }
  return output;
}
