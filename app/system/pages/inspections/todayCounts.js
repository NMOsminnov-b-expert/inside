import * as api from './api.js';
import { buildModel, groupCount, GROUPS } from './today.js';
export async function loadTodayCounts() {
    const soft = (e) => { if (e?.status === 404)
        return { items: [], total: 0 }; throw e; };
    const [signals, moves, docs, early] = await Promise.all([
        api.getSignals({ filter: api.scopeFilter({}) }).catch(soft),
        api.allOf(api.getMoveRequests, { filter: `state/id eq ${api.MOVE.waiting}`, orderBy: 'created asc' }).catch(soft),
        api.allOf(api.getQueue, { filter: api.queueFilter({ needsDocVisit: true }) }).catch(soft),
        api.allOf(api.getQueue, { filter: api.queueFilter({ early: 'early', eligible: true }) }).catch(soft),
    ]);
    const model = buildModel({ signals: signals.items, moves: moves.items, docs: docs.items, early: early.items });
    const [decide, terms, people] = GROUPS;
    return { decide: groupCount(model, decide), terms: groupCount(model, terms), people: groupCount(model, people) };
}
