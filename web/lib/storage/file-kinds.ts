import type { FileKind } from "@/lib/services/form-types";

type Spec = { ext: string; mime: string; magic?: (b: Uint8Array) => boolean };

const startsWith = (sig: number[]) => (b: Uint8Array) => sig.every((v, i) => b[i] === v);
const isPdf = startsWith([0x25, 0x50, 0x44, 0x46]); // %PDF
const isZip = startsWith([0x50, 0x4b, 0x03, 0x04]); // PK (docx, xlsx)
const isOle = startsWith([0xd0, 0xcf, 0x11, 0xe0]); // xls القديم
const isDwg = startsWith([0x41, 0x43, 0x31]); // AC1xxx
const isPng = startsWith([0x89, 0x50, 0x4e, 0x47]);
const isJpg = startsWith([0xff, 0xd8, 0xff]);
const isWebp = (b: Uint8Array) => startsWith([0x52, 0x49, 0x46, 0x46])(b) && b[8] === 0x57 && b[9] === 0x45;
/** ملف نصي (DXF / CSV): لا يحتوي بايتات تحكم ثنائية في البداية */
const isText = (b: Uint8Array) => b.length > 0 && Array.from(b.slice(0, 64)).every((c) => c === 9 || c === 10 || c === 13 || c >= 32);

export const fileSpecs: Record<FileKind, { label: string; maxMB: number; types: Spec[] }> = {
  drawing: {
    label: "PDF, DWG, DXF",
    maxMB: 50,
    types: [
      { ext: "pdf", mime: "application/pdf", magic: isPdf },
      { ext: "dwg", mime: "image/vnd.dwg", magic: isDwg },
      { ext: "dxf", mime: "image/vnd.dxf", magic: isText },
    ],
  },
  image: {
    label: "JPG, PNG, WEBP",
    maxMB: 10,
    types: [
      { ext: "jpg", mime: "image/jpeg", magic: isJpg },
      { ext: "jpeg", mime: "image/jpeg", magic: isJpg },
      { ext: "png", mime: "image/png", magic: isPng },
      { ext: "webp", mime: "image/webp", magic: isWebp },
    ],
  },
  sheet: {
    label: "XLSX, XLS, CSV",
    maxMB: 20,
    types: [
      { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: isZip },
      { ext: "xls", mime: "application/vnd.ms-excel", magic: isOle },
      { ext: "csv", mime: "text/csv", magic: isText },
    ],
  },
  doc: {
    label: "PDF, DOCX",
    maxMB: 20,
    types: [
      { ext: "pdf", mime: "application/pdf", magic: isPdf },
      { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: isZip },
    ],
  },
};

/** مخرجات المهندس: تقبل كل الأنواع (منها ZIP لملفات CAD المجمعة) */
export const deliverableKinds: FileKind[] = ["drawing", "image", "sheet", "doc"];

export function extOf(name: string) {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function matchSpec(kinds: FileKind[], name: string) {
  const ext = extOf(name);
  for (const kind of kinds) {
    const spec = fileSpecs[kind].types.find((t) => t.ext === ext);
    if (spec) return { kind, spec, maxBytes: fileSpecs[kind].maxMB * 1024 * 1024 };
  }
  return null;
}

export function acceptAttr(kinds: FileKind[]) {
  return [...new Set(kinds.flatMap((k) => fileSpecs[k].types.map((t) => `.${t.ext}`)))].join(",");
}

export function acceptLabel(kinds: FileKind[]) {
  const exts = [...new Set(kinds.flatMap((k) => fileSpecs[k].types.map((t) => t.ext.toUpperCase())))].filter((e) => e !== "JPEG");
  const max = Math.max(...kinds.map((k) => fileSpecs[k].maxMB));
  return `${exts.join("، ")} — حتى ${max} ميغابايت للملف`;
}
