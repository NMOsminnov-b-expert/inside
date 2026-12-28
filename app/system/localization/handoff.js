export const HANDOFF_KEY = 'inside.relang';
export function pathOf(node, root) {
    const path = [];
    for (let n = node; n && n !== root; n = n.parentElement) {
        if (!n.parentElement)
            return null;
        path.unshift([...n.parentElement.children].indexOf(n));
    }
    return path;
}
export function nodeAt(root, path) {
    let n = root;
    for (const i of path || []) {
        n = n && n.children[i];
    }
    return n || null;
}
export function captureForReload(focused = document.activeElement) {
    try {
        const root = document.getElementById('root');
        if (!root)
            return;
        const copy = root.cloneNode(true);
        const originals = root.querySelectorAll('input, textarea, select');
        copy.querySelectorAll('input, textarea, select').forEach((el, index) => {
            const original = originals[index];
            if (el.type === 'password' || el.type === 'file') {
                el.removeAttribute('value');
                el.value = '';
            }
            else if (el.type === 'checkbox' || el.type === 'radio') {
                el.toggleAttribute('checked', original.checked);
            }
            else if (el.tagName === 'TEXTAREA') {
                el.textContent = original.value;
            }
            else if (el.tagName === 'SELECT') {
                [...el.options].forEach((option, i) => option.toggleAttribute('selected', original.options[i].selected));
            }
            else
                el.setAttribute('value', original.value);
        });
        let css = '';
        for (const sheet of document.styleSheets) {
            try {
                for (const rule of sheet.cssRules)
                    css += `${rule.cssText}\n`;
            }
            catch { }
        }
        const scroll = [];
        root.querySelectorAll('*').forEach((el) => {
            if (el.scrollTop > 0 || el.scrollLeft > 0) {
                scroll.push({ path: pathOf(el, root), top: el.scrollTop, left: el.scrollLeft });
            }
        });
        sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
            at: Date.now(),
            cls: root.className,
            html: copy.innerHTML,
            css,
            body: { ...document.body.dataset },
            scrollY: window.scrollY,
            scroll,
            focus: focused && root.contains(focused) ? pathOf(focused, root) : null,
            drawer: !!root.querySelector('.notes-drawer.open'),
        }));
    }
    catch {
        try {
            sessionStorage.removeItem(HANDOFF_KEY);
        }
        catch { }
    }
}
