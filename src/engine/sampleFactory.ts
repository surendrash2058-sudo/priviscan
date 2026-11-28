import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { ContentInputItem } from '../domain/types.ts';

export const SAMPLE_IMAGES = {
  receipt: '/src/assets/images/sample_desk_receipt_1795873407152.jpg',
  travel: '/src/assets/images/sample_travel_document_1795873407657.jpg',
  beach: '/src/assets/images/sample_beach_volleyball_1795873408363.jpg',
  emblem: '/src/assets/images/priviscan_shield_emblem_1795873408035.jpg',
};

export async function loadSampleImageItem(
  key: 'receipt' | 'travel' | 'beach'
): Promise<ContentInputItem> {
  const url = SAMPLE_IMAGES[key];
  const resp = await fetch(url);
  const blob = await resp.blob();
  const names = {
    receipt: 'cafe_invoice_receipt.jpg',
    travel: 'boarding_pass_itinerary.jpg',
    beach: 'beach_volleyball_summer.jpg',
  };
  const file = new File([blob], names[key], { type: 'image/jpeg' });
  const previewUrl = URL.createObjectURL(file);

  return {
    id: `sample_${key}_${Date.now()}`,
    kind: 'image',
    name: names[key],
    mimeType: 'image/jpeg',
    sizeBytes: file.size,
    file,
    previewUrl,
    addedAt: Date.now(),
  };
}

/**
 * Generates a real JPEG containing a valid EXIF APP1 header with GPS Latitude/Longitude
 * (San Francisco, CA: 37.7749 N, 122.4194 W) and camera Make/Model so users can verify
 * real EXIF GPS detection and stripping.
 */
export async function createSampleGpsPhotoItem(): Promise<ContentInputItem> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  // Draw a crisp architectural street-view scene card
  const grad = ctx.createLinearGradient(0, 0, 960, 640);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(0.55, '#1E3A5F');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 640);

  // Horizon / buildings silhouette
  ctx.fillStyle = '#0B162C';
  ctx.fillRect(60, 260, 140, 380);
  ctx.fillRect(230, 190, 180, 450);
  ctx.fillRect(450, 230, 160, 410);
  ctx.fillRect(660, 160, 210, 480);

  ctx.fillStyle = '#38BDF8';
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(255 + col * 48, 220 + row * 56, 26, 32);
      ctx.fillRect(688 + col * 55, 195 + row * 58, 30, 34);
    }
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('Apartment Balcony View — Evening', 64, 96);
  ctx.font = '18px monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('Embedded EXIF GPS Test Photo (37.7749° N, 122.4194° W)', 64, 132);

  const jpegBlob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.9)
  );
  const rawBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const exifSegment = buildMinimalExifGpsApp1Segment();

  // Insert APP1 segment immediately after JPEG SOI (0xFF 0xD8)
  const combined = new Uint8Array(rawBytes.length + exifSegment.length);
  combined.set(rawBytes.slice(0, 2), 0);
  combined.set(exifSegment, 2);
  combined.set(rawBytes.slice(2), 2 + exifSegment.length);

  const gpsFile = new File([combined], 'home_balcony_gps_tagged.jpg', { type: 'image/jpeg' });
  return {
    id: `sample_gps_${Date.now()}`,
    kind: 'image',
    name: gpsFile.name,
    mimeType: 'image/jpeg',
    sizeBytes: gpsFile.size,
    file: gpsFile,
    previewUrl: URL.createObjectURL(gpsFile),
    addedAt: Date.now(),
  };
}

function buildMinimalExifGpsApp1Segment(): Uint8Array {
  // Big-endian TIFF + IFD0 (Make, GPS IFD pointer) + GPS IFD (LatRef N, Lat, LonRef W, Lon)
  const buf: number[] = [];
  const pushU16 = (v: number) => {
    buf.push((v >> 8) & 0xff, v & 0xff);
  };
  const pushU32 = (v: number) => {
    buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  };
  const pushAscii = (s: string) => {
    for (let i = 0; i < s.length; i++) buf.push(s.charCodeAt(i));
    buf.push(0);
  };

  // TIFF Header starts at offset 0 of TIFF payload
  // 'MM' (big-endian), 0x002A, offset to IFD0 = 8
  buf.push(0x4d, 0x4d, 0x00, 0x2a);
  pushU32(8);

  // IFD0 at offset 8: 2 entries -> 2 + 2*12 + 4 = 30 bytes (ends at 38)
  pushU16(2);
  // Entry 1: Make (0x010F), ASCII (2), count 10 ("PriviTest\0"), value offset = 38
  pushU16(0x010f);
  pushU16(2);
  pushU32(10);
  pushU32(38);
  // Entry 2: GPSInfoIFDPointer (0x8825), LONG (4), count 1, offset = 48
  pushU16(0x8825);
  pushU16(4);
  pushU32(1);
  pushU32(48);
  // Next IFD = 0
  pushU32(0);

  // Offset 38: "PriviTest\0" (10 bytes -> ends at 48)
  pushAscii('PriviTest');

  // Offset 48: GPS IFD: 4 entries -> 2 + 4*12 + 4 = 54 bytes (ends at 102)
  pushU16(4);
  // 1: GPSLatitudeRef (0x0001), ASCII(2), count 2, inline "N\0\0\0"
  pushU16(0x0001);
  pushU16(2);
  pushU32(2);
  buf.push(0x4e, 0x00, 0x00, 0x00);
  // 2: GPSLatitude (0x0002), RATIONAL(5), count 3 (24 bytes), offset = 102
  pushU16(0x0002);
  pushU16(5);
  pushU32(3);
  pushU32(102);
  // 3: GPSLongitudeRef (0x0003), ASCII(2), count 2, inline "W\0\0\0"
  pushU16(0x0003);
  pushU16(2);
  pushU32(2);
  buf.push(0x57, 0x00, 0x00, 0x00);
  // 4: GPSLongitude (0x0004), RATIONAL(5), count 3 (24 bytes), offset = 126
  pushU16(0x0004);
  pushU16(5);
  pushU32(3);
  pushU32(126);
  // Next IFD = 0
  pushU32(0);

  // Offset 102: Latitude 37 deg, 46 min, 29.64 sec
  pushU32(37);
  pushU32(1);
  pushU32(46);
  pushU32(1);
  pushU32(2964);
  pushU32(100);

  // Offset 126: Longitude 122 deg, 25 min, 9.84 sec
  pushU32(122);
  pushU32(1);
  pushU32(25);
  pushU32(1);
  pushU32(984);
  pushU32(100);

  // Wrap in APP1 marker: 0xFF 0xE1 + length(2 bytes) + "Exif\0\0" + TIFF payload
  const app1Header = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  const totalLen = 2 + app1Header.length + buf.length;
  const segment = new Uint8Array(2 + totalLen);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segment[2] = (totalLen >> 8) & 0xff;
  segment[3] = totalLen & 0xff;
  segment.set(app1Header, 4);
  segment.set(buf, 4 + app1Header.length);
  return segment;
}

export async function createSampleSensitivePdfItem(): Promise<ContentInputItem> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const page1 = doc.addPage([612, 792]);
  page1.drawText('PATIENT DISCHARGE & BILLING SUMMARY', {
    x: 56,
    y: 720,
    size: 16,
    font: fontBold,
    color: rgb(0.05, 0.09, 0.17),
  });
  const lines = [
    'Patient Name: Jordan Alvarez',
    'Medical Record No: MRN-8492014',
    'Diagnosis: Post-operative recovery follow-up',
    'Contact Email: jordan.alvarez@example.org',
    'Phone Number: +1 (415) 555-0148',
    'Residential Address: 742 Evergreen Terrace, Springfield, IL 62704',
    'National ID / SSN: 123-45-6789',
    'Insurance IBAN: DE89370400440532013000',
    'Portal Verification Code: 849201',
    'CONFIDENTIAL — DO NOT DISTRIBUTE OUTSIDE CARE TEAM',
  ];

  lines.forEach((line, idx) => {
    page1.drawText(line, {
      x: 56,
      y: 660 - idx * 30,
      size: 12,
      font: fontRegular,
      color: rgb(0.12, 0.16, 0.23),
    });
  });

  const page2 = doc.addPage([612, 792]);
  page2.drawText('PAGE 2 — GENERAL CARE INSTRUCTIONS (LOW RISK)', {
    x: 56,
    y: 720,
    size: 14,
    font: fontBold,
    color: rgb(0.05, 0.09, 0.17),
  });
  page2.drawText(
    'Rest for 48 hours and drink plenty of water. Follow up at the clinic next Tuesday.',
    {
      x: 56,
      y: 675,
      size: 12,
      font: fontRegular,
      color: rgb(0.2, 0.25, 0.33),
    }
  );

  const bytes = await doc.save();
  const file = new File([new Uint8Array(bytes)], 'clinic_billing_summary.pdf', {
    type: 'application/pdf',
  });

  return {
    id: `sample_pdf_${Date.now()}`,
    kind: 'pdf',
    name: file.name,
    mimeType: 'application/pdf',
    sizeBytes: file.size,
    file,
    addedAt: Date.now(),
  };
}

export function createSampleSensitiveTextItem(): ContentInputItem {
  const sampleText = [
    'Hey team, forwarding the staging login details before I head out:',
    'Email: alex.morgan@northstar.io',
    'Phone: +1 650-555-0183',
    'Password: S3cur3!Staging2026',
    'OTP Verification Code: 492817',
    'Corporate Card: 4532 0151 1283 0366',
    'Office Location: 37.7749, -122.4194',
  ].join('\n');

  return {
    id: `sample_text_${Date.now()}`,
    kind: 'text',
    name: 'Forwarded Team Message',
    mimeType: 'text/plain',
    sizeBytes: new Blob([sampleText]).size,
    textContent: sampleText,
    addedAt: Date.now(),
  };
}
