export const PHOTO_MAX_SIDE = 2560;
const PHOTO_QUALITY = 0.85;
const THUMB_SIDE = 384;
const THUMB_QUALITY = 0.7;
const EXIF_HEAD = 256 * 1024;
function readTiff(view, tiff) {
    const little = view.getUint16(tiff) === 0x4949;
    const u16 = (o) => view.getUint16(o, little);
    const u32 = (o) => view.getUint32(o, little);
    if (u16(tiff + 2) !== 0x2a)
        return null;
    const ifd = (at) => {
        const out = new Map();
        if (!at || tiff + at + 2 > view.byteLength)
            return out;
        const n = u16(tiff + at);
        for (let i = 0; i < n; i++) {
            const e = tiff + at + 2 + i * 12;
            if (e + 12 > view.byteLength)
                break;
            out.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 });
        }
        return out;
    };
    const place = (t, size) => (size > 4 ? tiff + u32(t.at) : t.at);
    const num = (t) => {
        if (!t)
            return null;
        if (t.type === 3)
            return u16(t.at);
        if (t.type === 4)
            return u32(t.at);
        return null;
    };
    const ascii = (t) => {
        if (!t || t.type !== 2)
            return null;
        const at = place(t, t.count);
        let s = '';
        for (let i = 0; i < t.count - 1 && at + i < view.byteLength; i++)
            s += String.fromCharCode(view.getUint8(at + i));
        return s;
    };
    const rationals = (t) => {
        if (!t || t.type !== 5)
            return null;
        const at = place(t, t.count * 8);
        const out = [];
        for (let i = 0; i < t.count; i++) {
            const d = u32(at + i * 8 + 4);
            out.push(d ? u32(at + i * 8) / d : 0);
        }
        return out;
    };
    const main = ifd(u32(tiff + 4));
    const exif = ifd(num(main.get(0x8769)));
    const gps = ifd(num(main.get(0x8825)));
    const orientation = num(main.get(0x0112)) || 1;
    const taken = ascii(exif.get(0x9003)) || ascii(main.get(0x0132));
    const m = taken && /^(\d{4}):(\d{2}):(\d{2})/.exec(taken);
    let point = null;
    const lat = rationals(gps.get(2));
    const lon = rationals(gps.get(4));
    if (lat && lon && lat.length === 3 && lon.length === 3) {
        const deg = (v) => v[0] + v[1] / 60 + v[2] / 3600;
        const latRef = ascii(gps.get(1));
        const lonRef = ascii(gps.get(3));
        point = {
            lat: deg(lat) * (latRef === 'S' ? -1 : 1),
            lon: deg(lon) * (lonRef === 'W' ? -1 : 1),
        };
    }
    return {
        orientation,
        takenOn: m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}` : null,
        width: num(exif.get(0xa002)),
        height: num(exif.get(0xa003)),
        gps: point,
    };
}
export function parseExif(buffer) {
    const view = new DataView(buffer);
    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8)
        return null;
    let at = 2;
    while (at + 4 <= view.byteLength) {
        const marker = view.getUint16(at);
        if ((marker & 0xff00) !== 0xff00)
            return null;
        const size = view.getUint16(at + 2);
        if (marker === 0xffe1 && at + 10 <= view.byteLength && view.getUint32(at + 4) === 0x45786966 && view.getUint16(at + 8) === 0) {
            try {
                return readTiff(view, at + 10);
            }
            catch {
                return null;
            }
        }
        if (marker === 0xffda)
            return null;
        at += 2 + size;
    }
    return null;
}
async function readExif(file) {
    try {
        return parseExif(await file.slice(0, EXIF_HEAD).arrayBuffer());
    }
    catch {
        return null;
    }
}
export function fitSize(w, h, max) {
    const k = Math.min(1, max / Math.max(w, h));
    return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}
const swaps = (o) => o >= 5 && o <= 8;
function orient(g, o, w, h) {
    switch (o) {
        case 2:
            g.setTransform(-1, 0, 0, 1, w, 0);
            break;
        case 3:
            g.setTransform(-1, 0, 0, -1, w, h);
            break;
        case 4:
            g.setTransform(1, 0, 0, -1, 0, h);
            break;
        case 5:
            g.setTransform(0, 1, 1, 0, 0, 0);
            break;
        case 6:
            g.setTransform(0, 1, -1, 0, h, 0);
            break;
        case 7:
            g.setTransform(0, -1, -1, 0, h, w);
            break;
        case 8:
            g.setTransform(0, -1, 1, 0, 0, w);
            break;
        default: break;
    }
}
function needsTurn(bitmap, exif) {
    if (!exif || !swaps(exif.orientation) || !exif.width || !exif.height)
        return false;
    return bitmap.width === exif.width && bitmap.height === exif.height && exif.width !== exif.height;
}
function defaultDecode(file) {
    return createImageBitmap(file, { imageOrientation: 'from-image' });
}
function defaultCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined')
        return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}
function defaultEncode(canvas, quality) {
    if (canvas.convertToBlob)
        return canvas.convertToBlob({ type: 'image/jpeg', quality });
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', quality));
}
function draw(bitmap, target, turn, orientation, make) {
    const canvas = make(target.width, target.height);
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    if (turn) {
        const raw = swaps(orientation) ? { w: target.height, h: target.width } : { w: target.width, h: target.height };
        orient(g, orientation, raw.w, raw.h);
        g.drawImage(bitmap, 0, 0, raw.w, raw.h);
    }
    else {
        g.drawImage(bitmap, 0, 0, target.width, target.height);
    }
    return canvas;
}
function release(canvas) {
    try {
        canvas.width = 0;
        canvas.height = 0;
    }
    catch { }
}
const jpegName = (name) => `${(name || 'photo').replace(/\.[^.]+$/, '') || 'photo'}.jpg`;
export async function shrinkPhoto(file, opts = {}) {
    const { maxSide = PHOTO_MAX_SIDE, quality = PHOTO_QUALITY, thumbSide = THUMB_SIDE, decode = defaultDecode, canvas: make = defaultCanvas, encode = defaultEncode, now = () => performance.now(), } = opts;
    const started = now();
    const exif = await readExif(file);
    let bitmap;
    try {
        bitmap = await decode(file);
    }
    catch {
        return { blob: file, thumb: null, name: file.name || 'photo', type: file.type || 'application/octet-stream',
            width: null, height: null, exif, shrunk: false, ms: now() - started };
    }
    try {
        const turn = needsTurn(bitmap, exif);
        const w = turn ? bitmap.height : bitmap.width;
        const h = turn ? bitmap.width : bitmap.height;
        const target = fitSize(w, h, maxSide);
        const keep = target.width === w && target.height === h && !turn
            && file.type === 'image/jpeg' && (!exif || exif.orientation <= 1);
        let blob = file;
        if (!keep) {
            const big = draw(bitmap, target, turn, exif?.orientation, make);
            blob = await encode(big, quality);
            release(big);
        }
        let thumb = null;
        if (thumbSide > 0) {
            const small = draw(bitmap, fitSize(w, h, thumbSide), turn, exif?.orientation, make);
            thumb = await encode(small, THUMB_QUALITY);
            release(small);
        }
        return {
            blob, thumb,
            name: keep ? (file.name || 'photo.jpg') : jpegName(file.name),
            type: keep ? file.type : 'image/jpeg',
            width: target.width, height: target.height,
            exif, shrunk: !keep, ms: now() - started,
        };
    }
    finally {
        bitmap.close?.();
    }
}
