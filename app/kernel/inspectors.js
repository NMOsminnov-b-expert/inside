// Все осмотрщики объекта — для реестра (фильтр, фасет, столбец «Осмотрщик»). Функцию регистрирует
// kernel/inspections.js (inspectorsOf там же): модули и реестр берут её отсюда, без импорта inspections.js —
// тот при загрузке обращается к реестру типов, а реестр грузит модули (круг импортов, «OC_TYPES before
// initialization»). До регистрации — только resp.insp.
let impl = (typeId, ocId, resp) => (resp && resp.insp ? [resp.insp] : []);
export const setInspectorsOf = (fn) => { impl = fn; };
export const inspectorsOf = (typeId, ocId, resp) => impl(typeId, ocId, resp);
