const FORMATS = {
    pdf: { ext: ['pdf'], mime: ['application/pdf'] },
    image: { ext: ['jpg', 'jpeg', 'png'], mime: ['image/jpeg', 'image/png'] },
    docx: { ext: ['docx'], mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'] },
    xlsx: { ext: ['xlsx'], mime: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] },
    csv: { ext: ['csv'], mime: ['text/csv', 'text/comma-separated-values'] },
    doc: { ext: ['doc'], mime: ['application/msword'] },
    xls: { ext: ['xls'], mime: ['application/vnd.ms-excel'] },
};
const PDF_ONLY = ['pdf'];
const OFFICE = ['pdf', 'image', 'docx', 'xlsx', 'csv', 'doc', 'xls'];
const STRICT_KINDS = new Set([14000, 14002]);
const STRICT_NAME = /гос\.?\s*акт|техпаспорт|технический паспорт/i;
const isDocKind = (id) => id >= 14000 && id < 14100;
export function isPdfOnlyKind(kindId, typeName = '') {
    const id = Number(kindId);
    if (isDocKind(id))
        return STRICT_KINDS.has(id);
    return STRICT_NAME.test(String(typeName || ''));
}
export function allowedFormatsFor(kindId, typeName = '') {
    return isPdfOnlyKind(kindId, typeName) ? PDF_ONLY : OFFICE;
}
export function kindTakesFiles(kindId, typeName, files) {
    if (!isPdfOnlyKind(kindId, typeName))
        return true;
    return (files || []).every((f) => {
        if (!f || (!f.name && !f.type))
            return true;
        return docFormatOf(f.name, f.type) === 'pdf';
    });
}
export function acceptFor(kindId, typeName) {
    return allowedFormatsFor(kindId, typeName)
        .flatMap((f) => [...FORMATS[f].ext.map((e) => '.' + e), ...FORMATS[f].mime]).join(',');
}
export function formatsLabel(kindId, typeName) {
    return allowedFormatsFor(kindId, typeName)
        .map((f) => (f === 'image' ? 'JPG, PNG' : f.toUpperCase())).join(', ');
}
export function docFormatOf(name, mime) {
    const m = /\.([^./\\]+)$/.exec(name || '');
    const ext = m ? m[1].toLowerCase() : '';
    const type = String(mime || '').toLowerCase();
    for (const [code, f] of Object.entries(FORMATS))
        if (ext && f.ext.includes(ext))
            return code;
    if (ext)
        return null;
    for (const [code, f] of Object.entries(FORMATS))
        if (f.mime.includes(type))
            return code;
    return null;
}
export const DOC_ACCEPT = acceptFor(null).split(',').filter((x) => !/jpe?g|png|image/.test(x)).join(',');
export function isAllowedDocFile(file, kindId, typeName) {
    if (!file)
        return false;
    const format = docFormatOf(file.name, file.type);
    if (!format)
        return false;
    if (kindId == null && !typeName)
        return format !== 'image';
    return allowedFormatsFor(kindId, typeName).includes(format);
}
export function contentTypeOf(file) {
    const format = docFormatOf(file.name, file.type);
    return format && format !== 'image' ? FORMATS[format].mime[0] : file.type || 'application/octet-stream';
}
