import { t as translate } from '../localization/index.js';
function place(pop, anchor) {
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const gap = 6;
    let left = r.left;
    left = Math.min(left, window.innerWidth - w - 8);
    left = Math.max(8, left);
    let top = r.bottom + gap;
    if (top + h > window.innerHeight - 8)
        top = Math.max(8, r.top - gap - h);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
}
function openOptionWheel({ anchor, options, title = translate('cards.selection'), value = null }) {
    return new Promise((resolve) => {
        if (!options || !options.length) {
            resolve(null);
            return;
        }
        let active = Math.max(0, options.indexOf(value));
        const back = document.createElement('div');
        back.className = 'ow-back';
        const pop = document.createElement('div');
        pop.className = 'ow-pop';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', title);
        pop.innerHTML = `
      <div class="ow-head">${title}</div>
      <div class="ow-list" data-ow-list tabindex="0" role="listbox" aria-label="${title}"></div>`;
        const list = pop.querySelector('[data-ow-list]');
        options.forEach((opt, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ow-opt';
            b.dataset.owOpt = String(i);
            b.setAttribute('role', 'option');
            b.textContent = opt;
            b.title = opt;
            list.appendChild(b);
        });
        document.body.appendChild(back);
        document.body.appendChild(pop);
        const paint = () => {
            Array.from(list.querySelectorAll('[data-ow-opt]')).forEach((el, i) => {
                el.classList.toggle('active', i === active);
                el.setAttribute('aria-selected', i === active ? 'true' : 'false');
                el.tabIndex = i === active ? 0 : -1;
            });
            const el = list.querySelector('.ow-opt.active');
            if (el && el.scrollIntoView)
                el.scrollIntoView({ block: 'nearest' });
        };
        const move = (n) => { active = Math.min(options.length - 1, Math.max(0, n)); paint(); };
        paint();
        place(pop, anchor);
        list.focus();
        let done = false;
        const close = (result) => {
            if (done)
                return;
            done = true;
            window.removeEventListener('resize', reposition, true);
            window.removeEventListener('scroll', reposition, true);
            back.remove();
            pop.remove();
            resolve(result);
        };
        const reposition = () => place(pop, anchor);
        window.addEventListener('resize', reposition, true);
        window.addEventListener('scroll', reposition, true);
        back.onclick = () => close(null);
        list.onclick = (e) => {
            const b = e.target.closest('[data-ow-opt]');
            if (!b)
                return;
            close(options[Number(b.dataset.owOpt)]);
        };
        list.onkeydown = (e) => {
            switch (e.key) {
                case 'ArrowDown':
                    e.preventDefault();
                    move(active + 1);
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    move(active - 1);
                    break;
                case 'Home':
                    e.preventDefault();
                    move(0);
                    break;
                case 'End':
                    e.preventDefault();
                    move(options.length - 1);
                    break;
                case 'Enter':
                case ' ':
                    e.preventDefault();
                    close(options[active]);
                    break;
                case 'Escape':
                    e.preventDefault();
                    e.stopPropagation();
                    close(null);
                    break;
                default: break;
            }
        };
    });
}
export function installCategoryWheel() {
    if (document.documentElement.dataset.owInstalled === '1')
        return;
    document.documentElement.dataset.owInstalled = '1';
    document.addEventListener('click', async (e) => {
        const trigger = e.target.closest && e.target.closest('[data-cat-wheel]');
        if (!trigger)
            return;
        e.preventDefault();
        e.stopPropagation();
        const menu = trigger.parentElement && trigger.parentElement.querySelector('[data-cat-source]');
        if (!menu)
            return;
        const buttons = Array.from(menu.querySelectorAll('[data-add-photo]'));
        const options = buttons.map((b) => b.dataset.addPhoto);
        const picked = await openOptionWheel({
            anchor: trigger,
            options,
            title: trigger.dataset.catWheel || translate('cards.photoCategory'),
        });
        if (picked == null) {
            trigger.focus();
            return;
        }
        const target = buttons.find((b) => b.dataset.addPhoto === picked);
        if (target)
            target.click();
    }, true);
}
