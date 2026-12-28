import { session } from './session.js';
export const RECENT_MAX = 6;
const recentKey = () => `inside.ocMenu.recent.${session.state.login || ''}`;
export function recentCards() {
    try {
        const list = JSON.parse(localStorage.getItem(recentKey()) || '[]');
        return Array.isArray(list) ? list.filter((r) => r && r.id && r.typeId)
            .map((r) => (r.typeId === 'production' ? { ...r, typeId: 'civil', typeIcon: 'civil' } : r))
            .slice(0, RECENT_MAX) : [];
    }
    catch {
        return [];
    }
}
export function saveRecentCards(list) {
    try {
        localStorage.setItem(recentKey(), JSON.stringify(list.slice(0, RECENT_MAX)));
    }
    catch { }
}
export function rememberCard(card) {
    if (!card || !card.id || !card.typeId)
        return;
    const list = recentCards();
    const was = list.find((r) => String(r.id) === String(card.id)) || {};
    const entry = { ...was, ...Object.fromEntries(Object.entries(card).filter(([, v]) => v)), id: String(card.id) };
    saveRecentCards([entry, ...list.filter((r) => String(r.id) !== String(card.id))]);
}
