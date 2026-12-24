export const TOKEN_KEY = 'inside.auth';
export function readAuth() {
    try {
        const raw = localStorage.getItem(TOKEN_KEY);
        return raw ? JSON.parse(raw) : null;
    }
    catch {
        return null;
    }
}
