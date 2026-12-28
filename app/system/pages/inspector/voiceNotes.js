import { __css } from '../../env.js';
import { t } from '../../localization/index.js';
import { voiceLabel as label } from '../../localization/inspvoice.labels.js';
import { apiPost } from '../../kernel/api.js';
import { ITEM_STATUS } from '../../kernel/cardStatus.js';
import { openModal } from '../../kernel/dialog.js';
import { esc } from '../../kernel/dom.js';
import { pickFile, putFile } from '../../kernel/fileUpload.js';
import { fmtBishkekDateTime } from '../../kernel/fmt.js';
import { groupHeadHTML, CHEV } from '../../kernel/phoneKit.js';
import { assignedItems, inspections, isLive, itemOf, VISIT } from '../../kernel/phoneInspections.js';
import { session } from '../../kernel/session.js';
await __css(new URL('./voiceNotes.css', import.meta.url).href);
const MAX_BYTES = 10 * 1024 * 1024;
const types = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];
const aliases = { 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/x-wav': 'audio/wav', 'audio/mp3': 'audio/mpeg' };
const extensions = { m4a: 'audio/mp4', wav: 'audio/wav', mp3: 'audio/mpeg', webm: 'audio/webm', ogg: 'audio/ogg' };
const micType = () => navigator.mediaDevices?.getUserMedia && typeof globalThis.MediaRecorder?.isTypeSupported === 'function'
    && ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((type) => MediaRecorder.isTypeSupported(type));
function audioType(file) {
    const type = file.type.split(';')[0].trim().toLowerCase();
    return type ? aliases[type] || type : extensions[file.name?.split('.').at(-1).toLowerCase()];
}
const player = (url, title) => `<audio controls preload="none" aria-label="${esc(title)}" src="${esc(url)}"></audio>`;
export function voiceNotesHTML(d, oi) {
    const { visit, summary } = d;
    const item = itemOf(summary, oi.id);
    const me = Number(session.state.userId);
    if (!item || visit.purpose !== 'inspect' || Number(visit.inspector?.id) !== me || !assignedItems(visit, [oi]).length)
        return '';
    const notes = (item.audio || []).filter((n) => String(n.visit_id) === String(visit.id) && Number(n.inspector?.id) === me && n.url);
    const locked = [ITEM_STATUS.INSPECTED, ITEM_STATUS.EXCLUDED].includes(item.status?.id)
        || item.reviews?.some((r) => r.accepted && (r.inspector_id == null || Number(r.inspector_id) === me));
    const live = isLive(visit) && !locked;
    if (!live && !notes.length)
        return '';
    return `${groupHeadHTML(label('title'), notes.length || '')}<div class="ps-gl">${notes.map((n) => {
        const title = [n.inspector.full_name, fmtBishkekDateTime(n.created)].filter(Boolean).join(' · ');
        return `<div class="iv-voice-entry"><small>${esc(title)}</small>${player(n.url, title)}</div>`;
    }).join('')}${live ? `<button type="button" class="ps-r iv-voice-add" data-iv-voice><span class="ps-tx">${esc(label('add'))}</span>${CHEV}</button>` : ''}</div>`;
}
export function bindVoiceNotes(root, d, oi, { render, onVisitChange }) {
    root.querySelector('[data-iv-voice]')?.addEventListener('click', () => {
        const path = `/inspections/visits/${d.visit.id}/items/${oi.id}/audio`;
        openVoiceSheet(path, (note) => {
            const item = itemOf(d.summary, oi.id);
            if (item && !item.audio?.some((n) => n.id === note.id))
                (item.audio ||= []).push(note);
            if (d.visit.state.id === VISIT.assigned) {
                d.visit.state = { id: VISIT.work };
                inspections.set({ visits: null });
                onVisitChange?.();
            }
            if (root.isConnected)
                render();
        });
    });
}
function openVoiceSheet(path, saved) {
    const type = micType();
    let recorder, stream, timer, file, url, uploadedId;
    let closed = false;
    let busy = false;
    const release = () => {
        clearInterval(timer);
        stream?.getTracks().forEach((track) => track.stop());
        stream = null;
    };
    const dismiss = (close) => {
        if (closed)
            return;
        closed = true;
        if (recorder) {
            recorder.onstop = null;
            if (recorder.state === 'recording')
                recorder.stop();
        }
        release();
        if (url)
            URL.revokeObjectURL(url);
        close();
    };
    openModal(`<div class="modal-head">${esc(label('add'))}</div>
    <div class="modal-body">
      <div class="iv-voice-actions">
        ${type ? `<button type="button" class="btn btn-primary" data-voice-record>${esc(label('record'))}</button>` : ''}
        <button type="button" class="btn" data-voice-file>${esc(label('choose'))}</button>
      </div>
      <small>${esc(label('format'))}</small>
      <div role="alert" hidden></div>
      <div data-voice-status role="status" hidden></div>
      <button type="button" class="btn btn-danger" data-voice-stop hidden>${esc(label('stop'))}</button>
      <div data-voice-preview hidden></div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-voice-cancel>${esc(t('cards.cancel'))}</button>
      <button type="button" class="btn btn-primary" data-voice-send hidden>${esc(label('send'))}</button>
    </div>`, {
        history: true, dismiss, canClose: () => !busy,
        onMount(back, close) {
            const find = (selector) => back.querySelector(selector);
            find('.modal').classList.add('iv-voice-dialog');
            const actions = find('.iv-voice-actions');
            const error = find('[role=alert]');
            const status = find('[data-voice-status]');
            const stop = find('[data-voice-stop]');
            const preview = find('[data-voice-preview]');
            const send = find('[data-voice-send]');
            const cancel = find('[data-voice-cancel]');
            cancel.onclick = () => dismiss(close);
            function fail(message) {
                release();
                status.hidden = stop.hidden = true;
                actions.hidden = !!file;
                status.classList.remove('iv-voice-time');
                error.hidden = false;
                error.textContent = message;
            }
            function prepare(blob) {
                if (closed)
                    return;
                const mime = audioType(blob);
                if (!blob.size || !types.includes(mime))
                    return fail(label('invalid'));
                if (blob.size > MAX_BYTES)
                    return fail(t('cards.fileTooLarge', { mb: 10 }));
                file = blob.type === mime ? blob : blob.slice(0, blob.size, mime);
                url = URL.createObjectURL(file);
                actions.hidden = error.hidden = stop.hidden = true;
                preview.innerHTML = player(url, label('preview'));
                status.classList.remove('iv-voice-time');
                status.textContent = label('preview');
                status.hidden = preview.hidden = send.hidden = false;
            }
            find('[data-voice-file]').onclick = async () => {
                const chosen = await pickFile(types.join(',') + ',.m4a,.mp3,.wav,.webm,.ogg', { exclusive: true });
                if (chosen)
                    prepare(chosen);
            };
            if (type)
                find('[data-voice-record]').onclick = async () => {
                    actions.hidden = error.hidden = true;
                    status.hidden = false;
                    status.textContent = label('wait');
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                        if (closed)
                            return release();
                        recorder = new MediaRecorder(stream, { mimeType: type });
                        const chunks = [];
                        let bytes = 0;
                        recorder.ondataavailable = ({ data }) => {
                            bytes += data.size;
                            if (bytes <= MAX_BYTES)
                                chunks.push(data);
                            else if (recorder.state === 'recording')
                                recorder.stop();
                        };
                        recorder.onstop = () => {
                            release();
                            if (bytes > MAX_BYTES)
                                return fail(t('cards.fileTooLarge', { mb: 10 }));
                            prepare(new Blob(chunks, { type }));
                        };
                        recorder.onerror = () => {
                            recorder.onstop = null;
                            fail(label('micError'));
                        };
                        recorder.start(1000);
                        const started = Date.now();
                        const tick = () => {
                            const s = Math.floor((Date.now() - started) / 1000);
                            status.textContent = `${label('recording')} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
                        };
                        status.classList.add('iv-voice-time');
                        tick();
                        timer = setInterval(tick, 1000);
                        stop.hidden = false;
                        stop.onclick = () => {
                            stop.hidden = true;
                            if (recorder.state === 'recording')
                                recorder.stop();
                        };
                    }
                    catch {
                        fail(label('micError'));
                    }
                };
            send.onclick = async () => {
                if (!file || busy || closed)
                    return;
                busy = cancel.disabled = send.disabled = error.hidden = true;
                send.textContent = '…';
                let note;
                try {
                    if (uploadedId == null) {
                        const slot = await apiPost(path, { content_type: file.type });
                        await putFile(slot.upload_url, file, (n) => { send.textContent = `${Math.round(n * 100)}%`; });
                        uploadedId = slot.id;
                    }
                    note = await apiPost(`${path}/${uploadedId}/confirm`);
                }
                catch {
                    busy = cancel.disabled = send.disabled = false;
                    send.textContent = label('send');
                    fail(label('failed'));
                    return;
                }
                dismiss(close);
                saved(note);
            };
        },
    });
}
