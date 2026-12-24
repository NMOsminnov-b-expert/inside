export function holdScroll(stage, want, ttl = 4000, wantLeft = 0) {
    let restoring = false;
    let touched = false;
    let ro = null;
    const stop = () => { touched = true; if (ro)
        ro.disconnect(); };
    const there = () => Math.abs(stage.scrollTop - want) < 1 && Math.abs(stage.scrollLeft - wantLeft) < 1;
    const restore = () => {
        if (touched)
            return;
        if (!there()) {
            restoring = true;
            stage.scrollTop = want;
            stage.scrollLeft = wantLeft;
            requestAnimationFrame(() => { restoring = false; });
        }
        if (there())
            stop();
    };
    restore();
    if (touched)
        return { restoring: () => restoring };
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((type) => stage.addEventListener(type, stop, { passive: true, once: true }));
    const ribbon = stage.firstElementChild;
    if (ribbon && typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(restore);
        ro.observe(ribbon);
    }
    setTimeout(stop, ttl);
    return { restoring: () => restoring };
}
