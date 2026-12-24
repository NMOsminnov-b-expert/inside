export function openMapApp(app, web) {
    if (!app) {
        window.open(web, '_blank', 'noopener');
        return;
    }
    let left = false;
    const away = () => { if (document.hidden)
        left = true; };
    document.addEventListener('visibilitychange', away);
    window.location.href = app;
    setTimeout(() => {
        document.removeEventListener('visibilitychange', away);
        if (!left && !document.hidden)
            window.open(web, '_blank', 'noopener');
    }, 1200);
}
let appLinks = false;
export function bindAppLinks() {
    if (appLinks || typeof document === 'undefined')
        return;
    appLinks = true;
    document.addEventListener('click', (e) => {
        const a = e.target instanceof Element ? e.target.closest('a[data-map-app]') : null;
        if (!a || !window.matchMedia?.('(max-width: 767px)').matches)
            return;
        e.preventDefault();
        openMapApp(a.dataset.mapApp, a.href);
    }, true);
}
