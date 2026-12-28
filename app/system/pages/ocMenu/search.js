export function parseSearch(term) {
    const text = (term || '').trim().toLowerCase();
    if (!text)
        return { text: '', digits: '' };
    const digits = /\p{L}/u.test(text) ? '' : text.replace(/\D/g, '');
    return { text, digits };
}
