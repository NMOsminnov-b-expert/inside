import { createStore } from './store.js';
const KEY = 'inside.analytics';
function stored() {
    try {
        return localStorage.getItem(KEY) === '1';
    }
    catch {
        return false;
    }
}
export const analyticsStore = createStore({ on: stored() });
export const analyticsOn = () => !!analyticsStore.state.on;
export function setAnalytics(on) {
    analyticsStore.set({ on: !!on });
    try {
        localStorage.setItem(KEY, on ? '1' : '0');
    }
    catch { }
}
