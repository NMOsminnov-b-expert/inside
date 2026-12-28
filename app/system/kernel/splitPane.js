export function bindSplitHandle(el, measure, onDrag, onEnd) {
    let finish = null;
    el.ondragstart = (e) => e.preventDefault();
    el.onpointerdown = (e) => {
        if (e.button !== 0)
            return;
        e.preventDefault();
        finish?.();
        getSelection()?.removeAllRanges();
        const id = e.pointerId;
        try {
            el.setPointerCapture(id);
        }
        catch { }
        const m = measure(e);
        const max = Math.max(m.min, m.max);
        const move = (ev) => {
            if (ev.pointerId !== id)
                return;
            onDrag(Math.min(max, Math.max(m.min, ev.clientX - m.from)), m);
        };
        const end = (ev) => {
            if (ev?.pointerId != null && ev.pointerId !== id)
                return;
            done();
        };
        const userSelect = document.body.style.userSelect;
        const done = () => {
            if (finish !== done)
                return;
            finish = null;
            el.removeEventListener('pointermove', move);
            el.removeEventListener('pointerup', end);
            el.removeEventListener('pointercancel', end);
            el.removeEventListener('lostpointercapture', end);
            window.removeEventListener('blur', done);
            document.body.style.userSelect = userSelect;
            try {
                if (el.hasPointerCapture?.(id))
                    el.releasePointerCapture(id);
            }
            catch { }
            onEnd?.();
        };
        finish = done;
        document.body.style.userSelect = 'none';
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        el.addEventListener('lostpointercapture', end);
        window.addEventListener('blur', done);
    };
}
