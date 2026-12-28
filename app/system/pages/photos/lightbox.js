import { photoFrame, takePhotoFrame } from '../../kernel/photoFrame.js';
import { saveLayout } from '../../kernel/layoutMemory.js';
import { dictionaryLabel } from '../../kernel/dictionaryLabels.js';
import { getFormatLocale, pageText } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtEni } from '../../kernel/fmt.js';
import { leave, stay } from '../../kernel/motion.js';
import { announce, openLayer } from '../../kernel/layers.js';
import { thumbUrl, promote } from '../../kernel/photoSize.js';
import { mountCardDocs } from './cardDocs.js';
import { isPhone, prefs } from './model.js';
export function createLightbox(ctx) {
    const calm = ctx.calm;
    const photoAt = (...a) => ctx.photoAt(...a);
    const renderData = (...a) => ctx.renderData(...a);
    const shots = (...a) => ctx.shots(...a);
    const shotsOffset = (...a) => ctx.shotsOffset(...a);
    const shotsTotal = (...a) => ctx.shotsTotal(...a);
    const stacksSig = (...a) => ctx.stacksSig(...a);
    const syncHash = (...a) => ctx.syncHash(...a);
    const scope = ctx.scope;
    let caught = false;
    function renderLight() {
        const box = scope.$('[data-region-light]');
        if (!box)
            return;
        if (ctx.closing) {
            if (ctx.openFrom === ctx.closing.from)
                return;
            if (ctx.light === ctx.closing.index && stay(ctx.closing.layer)) {
                stay(ctx.closing.img);
                ctx.closing.layer.classList.remove('is-leaving');
                ctx.closing = null;
                caught = true;
                holdLight(box);
                return;
            }
            ctx.closing = null;
        }
        ctx.zoom = { s: 1, x: 0, y: 0 };
        if (ctx.light == null) {
            box.innerHTML = '';
            releaseLight();
            return;
        }
        const p = photoAt(ctx.light);
        if (!p) {
            box.innerHTML = '';
            releaseLight();
            return;
        }
        const had = box.contains(document.activeElement)
            ? document.activeElement.getAttributeNames().find((n) => n.startsWith('data-light-')) : null;
        const where = [p.title, p.institution].filter(Boolean).join(' · ');
        const docsOn = prefs.docsMode && !isPhone() && !!p.cardId;
        const kept = box.querySelector('[data-pho-docs]');
        if (kept)
            kept.remove();
        if (isPhone()) {
            box.innerHTML = phoneLightHTML(p);
            if (p.url)
                promote(box.querySelector('[data-light-img]'), p.url, { hold: true });
            centerStrip(box);
            const again = had && box.querySelector(`[${had}]:not(:disabled)`);
            if (lightLayer)
                (again || box.querySelector('[data-light-close]')).focus({ preventScroll: true });
            else
                holdLight(box);
            return;
        }
        box.innerHTML = `<div class="pho-light${docsOn ? ' with-docs' : ''}" data-light data-light-shot="${esc(String(p.id))}" role="dialog" aria-modal="true" aria-labelledby="pho-light-title">
      <div class="pho-light-head">
        <div>
          <b id="pho-light-title">${esc(dictionaryLabel('PhotoCat', p.category))} · ${esc(p.fileName)}</b>
          <div class="pho-light-sub">${esc([p.eni ? fmtEni(p.eni) : '', where, p.date].filter(Boolean).join(' · '))}</div>
        </div>
        <div class="pho-light-actions">
          <span class="pho-light-sub">${lightPosition()}</span>
          ${p.cardId && !isPhone() ? `<button class="btn btn-ghost btn-sm pho-docs-toggle" data-light-docs aria-pressed="${docsOn}"
            title="${pageText('photos.docs.toggleHint')}">${pageText('photos.docs.toggle')}</button>` : ''}
          ${p.cardId && p.typeId ? `<button class="btn btn-ghost btn-sm" data-light-card>${pageText('pages.open.card')}</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-light-close>${pageText('pages.close')}</button>
        </div>
      </div>
      <div class="pho-light-body">
        <div class="pho-light-stage">
          <button class="pho-nav" data-light-prev ${ctx.light === 0 ? 'disabled' : ''} title="${pageText('pages.previous')}" aria-label="${pageText('pages.previous')}">‹</button>
          ${p.url ? `<img src="${esc(thumbUrl(p.url))}" alt="${esc(p.fileName)}" data-light-img>` : `<span class="pho-empty">${pageText('pages.photo.file.unavailable')}</span>`}
          <button class="pho-nav" data-light-next ${ctx.light >= shots().length - 1 ? 'disabled' : ''} title="${pageText('pages.next')}">›</button>
        </div>
        ${docsOn ? '<aside class="pho-docs" data-pho-docs></aside>' : ''}
      </div>
    </div>`;
        if (docsOn) {
            const slot = box.querySelector('[data-pho-docs]');
            if (kept && kept.dataset.card === String(p.cardId))
                slot.replaceWith(kept);
            else
                mountCardDocs(slot, p.cardId, { onClose: () => setDocsMode(false) });
        }
        if (p.url)
            promote(box.querySelector('[data-light-img]'), p.url, { hold: true });
        const again = had && box.querySelector(`[${had}]:not(:disabled)`);
        if (lightLayer)
            (again || box.querySelector('[data-light-close]')).focus({ preventScroll: true });
        else
            holdLight(box);
    }
    const STRIP_SPAN = 30;
    function stripHTML() {
        const all = shots().length;
        const from = Math.max(0, ctx.light - STRIP_SPAN);
        const to = Math.min(all, ctx.light + STRIP_SPAN + 1);
        const thumbs = [];
        for (let i = from; i < to; i++) {
            const s = photoAt(i);
            if (!s)
                continue;
            thumbs.push(`<button type="button" class="pl-thumb${i === ctx.light ? ' on' : ''}" data-light-go="${i}"
        ${i === ctx.light ? 'aria-current="true"' : ''} aria-label="${esc(`${shotsOffset() + i + 1} ${pageText('pages.of')} ${shotsTotal()}`)}">${s.url
                ? `<img src="${esc(thumbUrl(s.url))}" alt="" loading="lazy" decoding="async">` : ''}</button>`);
        }
        return thumbs.join('');
    }
    function phoneLightHTML(p) {
        const eni = p.eni ? fmtEni(p.eni) : (p.title || dictionaryLabel('PhotoCat', p.category));
        const canCard = p.cardId && p.typeId;
        const x = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        const more = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';
        return `<div class="pho-light pho-light-phone" data-light data-light-shot="${esc(String(p.id))}" role="dialog" aria-modal="true" aria-labelledby="pho-light-title">
      <div class="pl-top">
        <button type="button" class="pl-round" data-light-close aria-label="${pageText('pages.close')}">${x}</button>
        ${canCard ? `<button type="button" class="pl-obj" data-light-card id="pho-light-title" aria-label="${pageText('pages.open.card')}: ${esc(eni)}"><b>${esc(eni)}</b><span aria-hidden="true">›</span></button>`
            : `<span class="pl-obj" id="pho-light-title"><b>${esc(eni)}</b></span>`}
        <button type="button" class="pl-round" data-light-more aria-label="${pageText('pages.more')}" aria-haspopup="menu">${more}</button>
      </div>
      <div class="pho-light-body">
        <div class="pho-light-stage">
          ${p.url ? `<img src="${esc(thumbUrl(p.url))}" alt="${esc(p.fileName)}" data-light-img>` : `<span class="pho-empty">${pageText('pages.photo.file.unavailable')}</span>`}
        </div>
      </div>
      <div class="pl-foot">
        <span class="pl-count" data-light-count aria-live="polite">${lightPosition()}</span>
        <div class="pl-strip" data-light-strip>${stripHTML()}</div>
      </div>
    </div>`;
    }
    function centerStrip(box) {
        const strip = box.querySelector('[data-light-strip]');
        const on = strip && strip.querySelector('.pl-thumb.on');
        if (!on)
            return;
        strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    }
    function refreshStrip() {
        const box = scope.$('[data-region-light]');
        const strip = box && box.querySelector('[data-light-strip]');
        if (!strip)
            return;
        strip.innerHTML = stripHTML();
        const count = box.querySelector('[data-light-count]');
        if (count)
            count.textContent = lightPosition();
        centerStrip(box);
    }
    function lightMenuActions() {
        const p = photoAt(ctx.light);
        if (!p)
            return [];
        const info = [dictionaryLabel('PhotoCat', p.category), p.date].filter(Boolean).join(' · ');
        return [
            { key: 'info', label: info || p.fileName, disabled: true },
            { key: 'pos', label: lightPosition(), disabled: true },
            ...(p.title ? [{ key: 'where', label: p.title, disabled: true }] : []),
            { divider: true },
            ...(p.cardId && p.typeId ? [{ key: 'card', label: pageText('pages.open.card'), accent: true, icon: 'M14 3h7v7M10 14 21 3M19 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6' }] : []),
            { key: 'close', label: pageText('pages.close'), icon: 'M6 6l12 12M18 6 6 18' },
        ];
    }
    function setDocsMode(on) {
        prefs.docsMode = on;
        saveLayout('photos.docs', on);
        if (ctx.light != null && !ctx.closing)
            renderLight();
    }
    function holdLight(box) {
        if (lightLayer)
            return;
        lightLayer = openLayer({ root: () => scope.$('[data-light]'), modal: true, kind: 'lightbox', close: closeLight,
            initial: box.querySelector('[data-light-close]') });
    }
    let lightLayer = null;
    function releaseLight() {
        if (!lightLayer)
            return;
        const release = lightLayer;
        lightLayer = null;
        release();
    }
    function lightPosition() {
        return `${(shotsOffset() + ctx.light + 1).toLocaleString(getFormatLocale())} ${pageText('pages.of')} ${shotsTotal().toLocaleString(getFormatLocale())}`;
    }
    function tileFrame(img, at = ctx.openFrom) {
        return photoFrame(at, img.getBoundingClientRect());
    }
    function landingRect() {
        const seen = (el) => {
            if (!el)
                return null;
            const r = el.getBoundingClientRect();
            return r.width && r.height ? r : null;
        };
        if (ctx.deck) {
            const box = scope.$(`[data-pho-deck="${ctx.deck.cardId}"]`);
            if (!box)
                return null;
            return seen(box.querySelector(`[data-pho-shot="${ctx.deck.cardId}|${ctx.light}"]`))
                || seen([...box.querySelectorAll('[data-pho-shot]')].find((c) => c.style.getPropertyValue('--i').trim() === '0'))
                || seen(box.querySelector('.stack-face')) || seen(box);
        }
        const tile = scope.$(`[data-pho-open="${ctx.light}"]`);
        if (tile)
            return seen(tile);
        const row = scope.$(`.dtbl-tr[data-index="${ctx.light}"]`);
        if (!row)
            return null;
        return seen([...row.querySelectorAll('.pho-td-thumb, .pho-mobile-preview img')].find((i) => seen(i)) || row);
    }
    function animateOpen(later = false) {
        if (caught) {
            caught = false;
            return;
        }
        if (calm.matches || !ctx.openFrom)
            return;
        const img = scope.$('[data-light-img]');
        const back = scope.$('[data-light]');
        if (!img)
            return;
        if (back && !later)
            back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 215, easing: 'ease-out' });
        if (!img.complete || !img.naturalWidth) {
            img.style.opacity = '0';
            const go = () => { img.style.opacity = ''; animateOpen(true); };
            img.addEventListener('load', go, { once: true });
            img.addEventListener('error', () => { img.style.opacity = ''; }, { once: true });
            return;
        }
        const from = tileFrame(img);
        if (!from)
            return;
        img.animate([from, { transform: 'none', clipPath: 'inset(0px)' }], { duration: 310, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    function moveLight(step) {
        if (ctx.light == null)
            return;
        const next = ctx.light + step;
        if (next < 0 || next >= shots().length)
            return;
        ctx.light = next;
        ctx.openFrom = null;
        renderLight();
        syncHash();
        announce(lightPosition());
    }
    function closeLight() {
        if (ctx.closing || ctx.light == null)
            return;
        const layer = scope.$('[data-light]');
        const img = scope.$('[data-light-img]');
        if (!layer) {
            finishClose();
            return;
        }
        ctx.closing = { index: ctx.light, layer, img, from: ctx.openFrom };
        syncHash();
        releaseLight();
        layer.classList.add('is-leaving');
        const held = img && takePhotoFrame(img);
        const to = img && !calm.matches && tileFrame(img, landingRect());
        const fly = { duration: 290, easing: 'cubic-bezier(.3,0,.2,1)' };
        if (to)
            leave(img, [{ ...held, opacity: 1 }, { opacity: 1, offset: 0.85 }, { ...to, opacity: 0 }], fly);
        else if (img)
            leave(img, [{ ...held, opacity: 1 }, { ...held, opacity: 0 }], fly);
        const faded = parseFloat(getComputedStyle(layer).getPropertyValue('--light-fade'));
        leave(layer, [{ '--light-fade': Number.isFinite(faded) ? faded : 1 }, { '--light-fade': 0 }], { ...fly, done: () => {
                if (!ctx.closing || ctx.closing.layer !== layer)
                    return;
                ctx.closing = null;
                finishClose();
            } });
    }
    function finishClose() {
        ctx.light = null;
        ctx.openFrom = null;
        const was = ctx.deck;
        ctx.deck = null;
        if (was && stacksSig() !== ctx.deckSig) {
            renderData();
            return;
        }
        renderLight();
        syncHash();
    }
    return {
        renderLight, setDocsMode, holdLight, lightLayer, releaseLight, lightPosition, tileFrame,
        landingRect, animateOpen, moveLight, closeLight, finishClose, caught, lightMenuActions, refreshStrip,
    };
}
