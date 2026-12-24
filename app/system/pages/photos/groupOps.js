import { dictionaryLabel } from '../../kernel/dictionaryLabels.js';
import { t as translateText } from '../../localization/index.js';
import { refresh } from './source.js';
import { formDialog } from '../../kernel/dialog.js';
import { toast } from '../../kernel/toast.js';
import { photoCategories } from '../../kernel/fileUpload.js';
import { patchPhotos, sameCard, cardLetters } from './batch.js';
import { prefs } from './model.js';
export function createGroupOps(ctx) {
    const renderSel = (...a) => ctx.renderSel(...a);
    const picked = ctx.picked;
    const reasonOf = (failed) => (failed[0] && failed[0].error && failed[0].error.message) || translateText('photos.move.noReason');
    async function runGroup(where, list, okText) {
        ctx.groupBusy = true;
        renderSel();
        let res;
        try {
            res = await patchPhotos(list, where);
        }
        finally {
            ctx.groupBusy = false;
        }
        res.done.forEach((id) => picked.delete(id));
        if (!res.failed.length)
            toast(okText(res.done.length), 'ok');
        else if (res.done.length) {
            toast(translateText('photos.group.partial', { done: res.done.length, total: list.length, n: res.failed.length, reason: reasonOf(res.failed) }), 'warn');
        }
        else {
            toast(translateText('photos.group.failed', { n: res.failed.length, reason: reasonOf(res.failed) }), 'warn');
        }
        if (res.done.length)
            refresh();
        else
            renderSel();
    }
    const categoryField = (options, required) => ({
        key: 'cat', label: translateText('photos.group.category'), required, value: '',
        placeholder: required ? '' : translateText('photos.group.keepCategory'),
        options: options.map((name) => ({ value: name, label: dictionaryLabel('PhotoCat', name) })),
    });
    async function moveToLetter() {
        const list = [...picked.values()];
        const cardId = sameCard(list);
        if (!cardId) {
            toast(translateText('photos.group.differentCards'), 'warn');
            return;
        }
        let letters;
        try {
            letters = await cardLetters(cardId);
        }
        catch (e) {
            toast(translateText('photos.group.lettersFailed', { reason: (e && e.message) || translateText('photos.move.noReason') }), 'warn');
            return;
        }
        if (!letters.length) {
            toast(translateText('photos.group.noLetters'), 'warn');
            return;
        }
        const cats = await photoCategories(list[0].typeCode || undefined).catch(() => []);
        const values = await formDialog({
            title: translateText('photos.group.toLetterTitle', { n: list.length }),
            okLabel: translateText('photos.group.move'),
            fields: [
                { key: 'oi', label: translateText('photos.unassigned.letter'), required: true, value: '',
                    options: letters.map((l) => ({ value: l.id, label: l.label })) },
                categoryField(cats.map((c) => c.name), false),
            ],
        });
        if (!values)
            return;
        const letter = letters.find((l) => l.id === values.oi);
        await runGroup({ cardItemId: values.oi, category: values.cat || null }, list, (n) => translateText('photos.group.moved', { n, name: letter ? letter.label : '' }));
    }
    async function changeCategory() {
        const list = [...picked.values()];
        const cats = await photoCategories(list[0].typeCode || undefined).catch(() => []);
        const names = cats.length ? cats.map((c) => c.name) : prefs.categories;
        const values = await formDialog({
            title: translateText('photos.group.toCategoryTitle', { n: list.length }),
            okLabel: translateText('photos.group.apply'),
            fields: [categoryField(names, true)],
        });
        if (!values)
            return;
        await runGroup({ category: values.cat }, list, (n) => translateText('photos.group.recategorized', { n, cat: dictionaryLabel('PhotoCat', values.cat) }));
    }
    return {
        reasonOf, runGroup, categoryField, moveToLetter, changeCategory,
    };
}
