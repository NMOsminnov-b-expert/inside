import { apiGet } from './api.js';
import { reportLoadFailure } from './failure.js';
let values = null;
let pending = null;
export function ensureSubordination() {
    if (values)
        return Promise.resolve(values);
    if (pending)
        return pending;
    pending = apiGet('/dictionaries/Subordination/values')
        .then((body) => {
        values = (body.values || []).map((v) => ({ id: v.id, name: v.name }));
        return values;
    })
        .catch((e) => { reportLoadFailure('Виды подчинения', e); values = []; return values; })
        .finally(() => { pending = null; });
    return pending;
}
export function subordinationValues() {
    return values || [];
}
