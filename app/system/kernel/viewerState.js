export const VS = { zoom: 100, cmpZoom: { photo: 100, doc: 100 }, docs: {}, photos: {}, openTabs: {}, cmpScroll: {}, cmpLeft: {} };
export function pinPage(st, page) {
    if (!st)
        return;
    if (page)
        st.page = page;
    st.pinned = true;
}
export function followScroll(st, cur) {
    if (!st || st.pinned || cur === st.page)
        return false;
    st.page = cur;
    return true;
}
let syncOn = false;
try {
    localStorage.removeItem('viewer.cmpSync');
}
catch { }
export function cmpSyncOn() {
    return syncOn;
}
export function setCmpSync(value) {
    syncOn = !!value;
}
export function ribbonSpot(stage, blkAttr) {
    const blocks = [...stage.querySelectorAll(`[${blkAttr}]`)];
    if (!blocks.length)
        return null;
    const top = stage.getBoundingClientRect().top;
    let at = 0;
    blocks.forEach((b, i) => { if (b.getBoundingClientRect().top - top <= 0)
        at = i; });
    const r = blocks[at].getBoundingClientRect();
    const frac = r.height ? Math.min(1, Math.max(0, (top - r.top) / r.height)) : 0;
    const w = stage.scrollWidth - stage.clientWidth;
    return { page: at + 1, frac, x: w > 0 ? stage.scrollLeft / w : 0 };
}
export function scrollToSpot(stage, blkAttr, spot) {
    const blocks = stage.querySelectorAll(`[${blkAttr}]`);
    if (!blocks.length || !spot)
        return stage.scrollTop;
    const b = blocks[Math.min(spot.page, blocks.length) - 1];
    const r = b.getBoundingClientRect();
    stage.scrollTop = Math.max(0, stage.scrollTop + (r.top - stage.getBoundingClientRect().top) + spot.frac * r.height);
    const w = stage.scrollWidth - stage.clientWidth;
    if (w > 0)
        stage.scrollLeft = spot.x * w;
    return stage.scrollTop;
}
export function viewerIntoOi(ui, oi) {
    const mode = ui.viewer && ui.viewer.mode;
    if (ui.viewerDoc && (mode === 'doc' || mode === 'compare'))
        return;
    ui.viewer = { mode: oi && oi.photos && Object.keys(oi.photos).length ? 'photo' : 'doc' };
}
