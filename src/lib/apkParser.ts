/**
 * Minimal client-side APK metadata parser.
 *
 * APKs are ZIP files containing `AndroidManifest.xml` in Android Binary XML
 * (AXML) format. We unzip just that one entry and walk the AXML chunks to
 * extract the attributes we need (package, versionName, versionCode,
 * minSdkVersion, targetSdkVersion).
 *
 * This keeps the parser under ~250 lines, avoids a heavy dependency like
 * `app-info-parser`, and runs entirely in the browser so users can see
 * detected values before committing to upload.
 *
 * Not supported (intentionally): resolving resource references, icon
 * extraction, localized labels, xml:space handling, styles. Those require
 * pulling in `resources.arsc` and a much larger implementation surface;
 * we let the user upload an icon separately and type a display name.
 */

import { unzip as fflateUnzip } from "fflate";

export interface ApkMetadata {
  package_name?: string;
  version_name?: string;
  version_code?: number;
  min_sdk?: number;
  target_sdk?: number;
  size_bytes: number;
  sha256?: string;
}

// AXML chunk types
const RES_STRING_POOL_TYPE = 0x0001;
const RES_XML_TYPE = 0x0003;
const RES_XML_START_ELEMENT_TYPE = 0x0102;
const RES_XML_RESOURCE_MAP_TYPE = 0x0180;

// AXML attribute typed-value types
const TYPE_STRING = 0x03;
const TYPE_INT_DEC = 0x10;
const TYPE_INT_HEX = 0x11;
const TYPE_INT_BOOLEAN = 0x12;

// String pool flags
const UTF8_FLAG = 1 << 8;

function readString(buf: Uint8Array, offset: number, isUtf8: boolean): string {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (isUtf8) {
    // utf16 length, utf8 length; each may be 1 or 2 bytes if high bit set.
    let off = offset;
    let u16len = buf[off++];
    if (u16len & 0x80) u16len = ((u16len & 0x7f) << 8) | buf[off++];
    let u8len = buf[off++];
    if (u8len & 0x80) u8len = ((u8len & 0x7f) << 8) | buf[off++];
    return new TextDecoder("utf-8").decode(buf.subarray(off, off + u8len));
  } else {
    let off = offset;
    let len = dv.getUint16(off, true);
    off += 2;
    if (len & 0x8000) {
      len = ((len & 0x7fff) << 16) | dv.getUint16(off, true);
      off += 2;
    }
    return new TextDecoder("utf-16le").decode(buf.subarray(off, off + len * 2));
  }
}

function parseStringPool(buf: Uint8Array, chunkOffset: number): string[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // header: type(u16) headerSize(u16) size(u32)
  const stringCount = dv.getUint32(chunkOffset + 8, true);
  const flags = dv.getUint32(chunkOffset + 16, true);
  const stringsStart = dv.getUint32(chunkOffset + 20, true);
  const isUtf8 = (flags & UTF8_FLAG) !== 0;

  const offsets: number[] = [];
  const offsetsStart = chunkOffset + 28;
  for (let i = 0; i < stringCount; i++) {
    offsets.push(dv.getUint32(offsetsStart + i * 4, true));
  }

  const strings: string[] = [];
  for (const off of offsets) {
    strings.push(readString(buf, chunkOffset + stringsStart + off, isUtf8));
  }
  return strings;
}

interface Attribute {
  name: string;
  // raw typed value: dataType + data
  type: number;
  data: number;
  rawString?: string;
}

function parseAxml(buf: Uint8Array): Map<string, Attribute[]> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const rootType = dv.getUint16(0, true);
  if (rootType !== RES_XML_TYPE) {
    throw new Error("not an AXML chunk");
  }
  const rootHeaderSize = dv.getUint16(2, true);
  const totalSize = dv.getUint32(4, true);

  // Walk sub-chunks
  let offset = rootHeaderSize;
  let strings: string[] = [];
  const elements = new Map<string, Attribute[]>();

  while (offset < totalSize) {
    const type = dv.getUint16(offset, true);
    const headerSize = dv.getUint16(offset + 2, true);
    const size = dv.getUint32(offset + 4, true);

    if (type === RES_STRING_POOL_TYPE) {
      strings = parseStringPool(buf, offset);
    } else if (type === RES_XML_RESOURCE_MAP_TYPE) {
      // resource map — array of resource IDs, one per string index; we ignore.
    } else if (type === RES_XML_START_ELEMENT_TYPE) {
      // StartElement: after node header comes:
      //   ns(i32), name(i32), attrStart(u16), attrSize(u16), attrCount(u16),
      //   idIdx(u16), classIdx(u16), styleIdx(u16), then attributes.
      const base = offset + headerSize;
      const nameIdx = dv.getInt32(base + 4, true);
      const attrStart = dv.getUint16(base + 8, true);
      const attrSize = dv.getUint16(base + 10, true);
      const attrCount = dv.getUint16(base + 12, true);
      const attrs: Attribute[] = [];
      const attrBase = base + attrStart;
      for (let i = 0; i < attrCount; i++) {
        const a = attrBase + i * attrSize;
        // ns(i32), name(i32), rawValue(i32), typedValue(size u16, res0 u8, dataType u8, data u32)
        const nameI = dv.getInt32(a + 4, true);
        const rawValueI = dv.getInt32(a + 8, true);
        const dataType = dv.getUint8(a + 15);
        const data = dv.getUint32(a + 16, true);
        const rawString = rawValueI >= 0 ? strings[rawValueI] : undefined;
        const name = nameI >= 0 ? strings[nameI] : "";
        attrs.push({ name, type: dataType, data, rawString });
      }
      const elName = nameIdx >= 0 ? strings[nameIdx] : "";
      // Only keep the first occurrence of each interesting element.
      if (!elements.has(elName)) elements.set(elName, attrs);
    }

    if (size === 0) break;
    offset += size;
  }
  return elements;
}

function getAttr(attrs: Attribute[] | undefined, name: string): Attribute | undefined {
  return attrs?.find((a) => a.name === name);
}

function attrAsString(a?: Attribute): string | undefined {
  if (!a) return undefined;
  if (a.type === TYPE_STRING && a.rawString !== undefined) return a.rawString;
  if (a.rawString) return a.rawString;
  return undefined;
}

function attrAsInt(a?: Attribute): number | undefined {
  if (!a) return undefined;
  if (a.type === TYPE_INT_DEC || a.type === TYPE_INT_HEX || a.type === TYPE_INT_BOOLEAN) {
    return a.data; // version codes / SDK versions fit comfortably in unsigned 32-bit.
  }
  return undefined;
}

async function unzipManifest(data: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    fflateUnzip(
      data,
      { filter: (f) => f.name === "AndroidManifest.xml" },
      (err, files) => {
        if (err) return reject(err);
        const manifest = files?.["AndroidManifest.xml"];
        if (!manifest) return reject(new Error("AndroidManifest.xml not found in APK"));
        resolve(manifest);
      },
    );
  });
}

export async function parseApkFile(file: File, opts: { computeSha256?: boolean } = {}): Promise<ApkMetadata> {
  const buf = new Uint8Array(await file.arrayBuffer());

  // Basic ZIP magic check (APK is ZIP; PK\x03\x04)
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
    throw new Error("Not an APK (missing ZIP signature)");
  }

  const manifest = await unzipManifest(buf);
  const elements = parseAxml(manifest);

  const manifestAttrs = elements.get("manifest");
  const usesSdkAttrs = elements.get("uses-sdk");

  const meta: ApkMetadata = {
    size_bytes: file.size,
    package_name: attrAsString(getAttr(manifestAttrs, "package")),
    version_name: attrAsString(getAttr(manifestAttrs, "versionName")),
    version_code: attrAsInt(getAttr(manifestAttrs, "versionCode")),
    min_sdk: attrAsInt(getAttr(usesSdkAttrs, "minSdkVersion")),
    target_sdk: attrAsInt(getAttr(usesSdkAttrs, "targetSdkVersion")),
  };

  if (opts.computeSha256) {
    const digest = await crypto.subtle.digest("SHA-256", buf);
    meta.sha256 = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  return meta;
}

/**
 * Derive a clean slug from a package name, e.g.
 *   "com.nonsc.focusbox" → "focusbox"
 *   "org.mozilla.firefox_beta" → "firefox-beta"
 */
export function slugFromPackage(pkg: string): string {
  const last = pkg.split(".").pop() ?? pkg;
  return last
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/**
 * Friendly display name from a package name: last segment, title-cased.
 */
export function nameFromPackage(pkg: string): string {
  const last = pkg.split(".").pop() ?? pkg;
  return last
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
