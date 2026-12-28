const useEffect = () => { };
const SHEET = 'insideSheet';
const openSheets = new Map();
const bootMark = typeof history === 'undefined' ? undefined : history.state?.[SHEET];
let sheetSeq = bootMark || 0;
let lastHref = typeof location === 'undefined' ? '' : location.href;
let lastMark = bootMark;
let ownBack = false;
let carry = null;
if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
        const mark = history.state ? history.state[SHEET] : undefined;
        const same = location.href === lastHref;
        const fromMark = lastMark !== undefined;
        lastHref = location.href;
        lastMark = mark;
        if (ownBack) {
            ownBack = false;
            if (carry && carry !== location.href) {
                history.replaceState(history.state, '', carry);
                lastHref = carry;
            }
            carry = null;
            return;
        }
        const top = [...openSheets.keys()].pop();
        if (top !== undefined) {
            if (mark !== top) {
                const close = openSheets.get(top);
                openSheets.delete(top);
                close();
            }
            return;
        }
        if (same && fromMark)
            history.back();
    });
    window.addEventListener('hashchange', () => { lastHref = location.href; lastMark = history.state ? history.state[SHEET] : undefined; });
}
export function holdSheetHistory(close) {
    const id = ++sheetSeq;
    openSheets.set(id, close);
    const timer = setTimeout(() => {
        history.pushState({ ...(history.state || {}), [SHEET]: id }, '', location.href);
        lastHref = location.href;
        lastMark = id;
    });
    return () => {
        clearTimeout(timer);
        openSheets.delete(id);
        if (history.state && history.state[SHEET] === id) {
            ownBack = true;
            carry = location.href;
            history.back();
        }
    };
}
export function useSheetHistory(open, close) {
    useEffect(() => (open ? holdSheetHistory(close) : undefined), [open, close]);
}
