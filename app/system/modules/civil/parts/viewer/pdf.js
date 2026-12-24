import { paintPdfCanvases as paintIn } from '../../../../kernel/pdfRender.js';
export { getPdfPageCount, getPdfPageAspects, releasePdf, resolvePdfMeta } from '../../../../kernel/pdfRender.js';
export function paintPdfCanvases(ctx, zoom, root) {
    paintIn(root || ctx.scope.root, zoom);
}
