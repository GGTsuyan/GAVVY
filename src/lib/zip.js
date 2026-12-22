// Puts files together in a zip, without squeezing them: photos and videos don't get smaller anyway.
// Everything stays a Blob, so only one file at a time is in memory.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
export function crc32(bytes) {
  let c = 0xFFFFFFFF
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xFFFFFFFF) >>> 0
}

const dosTime = (d) => {
  const y = Math.min(2107, Math.max(1980, d.getFullYear()))
  return [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()]
}

// const zip = createZip(); await zip.add('Folder/name.jpg', blob, date); zip.finish() -> Blob
export function createZip() {
  const parts = [], index = []
  let at = 0, count = 0
  return {
    get size() { return at },
    async add(name, blob, date = new Date()) {
      const path = new TextEncoder().encode(name)
      const crc = crc32(new Uint8Array(await blob.arrayBuffer()))
      const [time, day] = dosTime(date)
      const info = (v, o) => { // the part both headers share
        v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true) // the name is UTF-8
        v.setUint16(o + 6, time, true); v.setUint16(o + 8, day, true)
        v.setUint32(o + 10, crc, true); v.setUint32(o + 14, blob.size, true); v.setUint32(o + 18, blob.size, true)
        v.setUint16(o + 22, path.length, true)
      }
      const head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46))
      head.setUint32(0, 0x04034B50, true); info(head, 4)
      entry.setUint32(0, 0x02014B50, true); entry.setUint16(4, 20, true); info(entry, 6); entry.setUint32(42, at, true)
      parts.push(head, path, blob)
      index.push(entry, path)
      at += 30 + path.length + blob.size
      count++
    },
    finish() {
      const size = index.reduce((n, p) => n + p.byteLength, 0), end = new DataView(new ArrayBuffer(22))
      end.setUint32(0, 0x06054B50, true); end.setUint16(8, count, true); end.setUint16(10, count, true)
      end.setUint32(12, size, true); end.setUint32(16, at, true)
      return new Blob([...parts, ...index, end], { type: 'application/zip' })
    },
  }
}
