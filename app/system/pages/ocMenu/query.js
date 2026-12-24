import * as source from './source.js';
import { listQuery } from '../../kernel/api.js';
export { onChange, isLoading, isRefreshing, error, reset, retryFailed, createCard } from './source.js';
export function queryAll({ filter, sort, offset = 0, limit = 60, size }) {
    return source.queryPage({ filter, sort, offset, limit, size });
}
export function countAll(filter, sort, size) {
    return source.total(filter, sort, size);
}
export function loadedAll(filter, sort, size) {
    return source.loaded(filter, sort, size);
}
export function facetsAll(filter) {
    return source.facets(filter);
}
export function sliceCounts() {
    return source.slices();
}
export function locateAll(query) {
    return source.locate(query);
}
export function locateAllReady(query) {
    return source.locateReady(query);
}
export function summaryOf(typeId, id) {
    return source.summaryById(id);
}
export function exportQuery(filter, sort) {
    return listQuery({ filter: source.odataFilter(filter) || undefined, orderBy: source.orderBy(sort) });
}
