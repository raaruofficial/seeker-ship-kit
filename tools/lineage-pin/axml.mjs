// Minimal binary AndroidManifest.xml (AXML) reader — extracts the
// package name from an APK without aapt, the Android SDK, or any
// dependency. The lineage pin must run anywhere (a laptop, a CI
// runner, a droplet), so it carries its own parser.
//
// AXML layout used here:
//   file chunk (0x0003) -> string pool chunk (0x0001) -> start-element
//   chunks (0x0102). The first start element is <manifest>; its
//   "package" attribute is the application id.

import { inflateRawSync } from "node:zlib";

export function extractEntryFromZip(zip, wantedName) {
  // End of central directory: scan the tail for the EOCD signature.
  const tailStart = Math.max(0, zip.length - 65557);
  let eocd = -1;
  for (let i = zip.length - 22; i >= tailStart; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file (no end-of-central-directory record)");
  const cdCount = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < cdCount; n++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("corrupt central directory");
    const method = zip.readUInt16LE(p + 10);
    const compSize = zip.readUInt32LE(p + 20);
    const nameLen = zip.readUInt16LE(p + 28);
    const extraLen = zip.readUInt16LE(p + 30);
    const commentLen = zip.readUInt16LE(p + 32);
    const localOff = zip.readUInt32LE(p + 42);
    const name = zip.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    if (name === wantedName) {
      const lNameLen = zip.readUInt16LE(localOff + 26);
      const lExtraLen = zip.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const data = zip.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data);
      throw new Error(`unsupported zip compression method ${method}`);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function readStringPool(buf, chunkStart) {
  const size = buf.readUInt32LE(chunkStart + 4);
  const stringCount = buf.readUInt32LE(chunkStart + 8);
  const flags = buf.readUInt32LE(chunkStart + 16);
  const stringsStart = buf.readUInt32LE(chunkStart + 20);
  const utf8 = (flags & 0x100) !== 0;
  const strings = [];
  for (let i = 0; i < stringCount; i++) {
    const off = chunkStart + stringsStart + buf.readUInt32LE(chunkStart + 28 + i * 4);
    if (utf8) {
      let p = off;
      // skip UTF-16 length, then UTF-8 length (each 1-2 bytes), then bytes
      for (let k = 0; k < 2; k++) {
        const b = buf[p++];
        if (b & 0x80) p++;
      }
      let end = p;
      while (buf[end] !== 0) end++;
      strings.push(buf.subarray(p, end).toString("utf8"));
    } else {
      let len = buf.readUInt16LE(off);
      let p = off + 2;
      if (len & 0x8000) {
        len = ((len & 0x7fff) << 16) | buf.readUInt16LE(p);
        p += 2;
      }
      strings.push(buf.subarray(p, p + len * 2).toString("utf16le"));
    }
  }
  return { strings, nextOffset: chunkStart + size };
}

export function packageNameFromManifest(axml) {
  if (axml.readUInt16LE(0) !== 0x0003) throw new Error("not a binary AndroidManifest.xml");
  let offset = axml.readUInt16LE(2); // file header size (usually 8)
  let strings = null;
  while (offset + 8 <= axml.length) {
    const type = axml.readUInt16LE(offset);
    const chunkSize = axml.readUInt32LE(offset + 4);
    if (chunkSize <= 0) break;
    if (type === 0x0001) {
      strings = readStringPool(axml, offset).strings;
    } else if (type === 0x0102) {
      // start element
      const nameIdx = axml.readUInt32LE(offset + 20);
      const elementName = strings?.[nameIdx];
      if (elementName !== "manifest") throw new Error(`first element is '${elementName}', not 'manifest'`);
      const attrCount = axml.readUInt16LE(offset + 24 + 4); // after header(16)+ns(4)+name(4): attributeStart.. — see below
      // Attribute list location: header(16) + ns(4) + name(4) + attributeStart(2)
      // + attributeSize(2) + attributeCount(2) + idIndex(2) + classIndex(2) + styleIndex(2)
      const attrStartRel = axml.readUInt16LE(offset + 24);
      const count = axml.readUInt16LE(offset + 28);
      void attrCount;
      const attrsBase = offset + 16 + attrStartRel;
      for (let i = 0; i < count; i++) {
        const a = attrsBase + i * 20;
        const attrName = strings?.[axml.readUInt32LE(a + 4)];
        if (attrName === "package") {
          const rawValue = axml.readUInt32LE(a + 8);
          if (rawValue !== 0xffffffff) return strings[rawValue];
          const dataType = axml[a + 8 + 7];
          const data = axml.readUInt32LE(a + 8 + 8);
          if (dataType === 0x03) return strings[data];
          throw new Error("package attribute has no readable string value");
        }
      }
      throw new Error("manifest element carries no package attribute");
    }
    offset += chunkSize;
  }
  throw new Error("no manifest start element found");
}

export function packageNameFromApk(apkBuffer) {
  const manifest = extractEntryFromZip(apkBuffer, "AndroidManifest.xml");
  if (!manifest) throw new Error("APK contains no AndroidManifest.xml");
  return packageNameFromManifest(manifest);
}
