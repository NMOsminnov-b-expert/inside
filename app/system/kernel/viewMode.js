const KEY = (section) => `inside.${section}.view`;
export function loadViewMode(section) {
    try {
        return localStorage.getItem(KEY(section)) === 'stacks';
    }
    catch {
        return false;
    }
}
export function saveViewMode(section, stacks) {
    try {
        localStorage.setItem(KEY(section), stacks ? 'stacks' : 'all');
    }
    catch { }
}
