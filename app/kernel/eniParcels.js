// Участки карточки — по кодам ЕНИ.
//
// У карточки бывает несколько кодов: собственные (eniList, в госакте у объекта
// оценки не один код) и коды объектов имущества. Участок кода — первые 13 цифр:
// Кадастр знает участок по 13-значному коду (kernel/cadastreGeo.js, geoByEni),
// хвост длиннее — здание или помещение на нём. Разных участков больше одного —
// на экране осмотрщика и в панели регионала переключатель по участкам: адрес,
// карта и сведения Кадастра выбранного участка; участок один — ничего не
// меняется (пользователь 07.12.2026: «Если участок 1, то не меняется ничего.
// Если несколько, можем дать возможность выбора»; граф — запись
// neskolko-uchastkov-u-kartochki-s-neskolkimi-eni-pereklyuchatel-na-ekra).
//
// Сведения Кадастра первого участка — rec.geo (как было: на него смотрят карта
// макета, архив и маршрут), остальных — rec.geoBy[код участка].
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: сведения участков — кэш ответов Кадастра в записи
// карточки; на сервере — отдельная таблица «участок по ЕНИ» с датой запроса,
// общая для карточек с тем же участком, или запрос по требованию без хранения.
import { recEniCodes } from './eniFold.js';
import { ocAddressTop, groupedOiAddresses, ocFullAddress } from './address.js';
import { fmtEni } from './fmt.js';
import { parcelRows } from './cadastreTip.js';

const digits = (v) => String(v == null ? '' : v).replace(/\D/g, '');

// Код участка по коду ЕНИ: первые 13 цифр; код короче — участка нет.
export const parcelCodeOf = (eni) => { const d = digits(eni); return d.length >= 13 ? d.slice(0, 13) : ''; };

// Первый участок записи — к нему относится rec.geo, если в нём не записан код.
const firstParcel = (rec) => parcelCodeOf(recEniCodes(rec)[0] || ((rec && rec.oi) || []).map((o) => o && o.eni).find(Boolean));

// Сведения Кадастра участка записи (или null — ещё не подтянуты).
export function geoOfParcel(rec, code) {
  if (!rec || !code) return null;
  if (rec.geoBy && rec.geoBy[code]) return rec.geoBy[code];
  const g = rec.geo;
  if (!g) return null;
  const own = parcelCodeOf(g.eni);
  return (own ? own === code : firstParcel(rec) === code) ? g : null;
}

// Сведения участка по Кадастру строками { label, value } (cadastreTip.js, parcelRows); не подтянут — пусто.
export const parcelFacts = (g) => (g && g.extent ? parcelRows({ NAZNACHENI: g.purpose, PROPFOR_NAME: g.use, PROPFORM_NAME: g.ownForm, DOMCODE: g.house, ...(g.props || {}) },
  g.contour ? { type: 'MultiPolygon', coordinates: g.contour } : null, g.builds || []) : []);

// Записать сведения участка: первый — в rec.geo, остальные — в rec.geoBy.
export function putParcelGeo(rec, code, geo) {
  if (!rec || !code) return;
  if (code === firstParcel(rec)) rec.geo = geo;
  else rec.geoBy = { ...(rec.geoBy || {}), [code]: geo };
}

// Участки записи по порядку кодов: { code, label, own, oiIds, address, place, geo }; place — улица и дом без верха.
// label — код участка в принятом виде (1-01-01-0001-0001); address — адрес
// объектов имущества на участке, а если их улица не записана — адрес записи.
export function recParcels(rec) {
  if (!rec) return [];
  const out = [];
  const get = (code) => {
    let p = out.find((x) => x.code === code);
    if (!p) { p = { code, own: false, oiIds: [] }; out.push(p); }
    return p;
  };
  recEniCodes(rec).forEach((c) => { const k = parcelCodeOf(c); if (k) get(k).own = true; });
  (rec.oi || []).forEach((o) => { const k = o && parcelCodeOf(o.eni); if (k) get(k).oiIds.push(o.id); });
  return out.map((p) => {
    const parts = groupedOiAddresses({ oi: (rec.oi || []).filter((o) => p.oiIds.includes(o.id)) });
    const address = out.length > 1 && parts.length ? [ocAddressTop(rec), parts.join('; ')].filter(Boolean).join(', ') : (rec.address || ocFullAddress(rec));
    return { ...p, label: fmtEni(p.code), address, place: parts.join('; '), geo: geoOfParcel(rec, p.code) };
  });
}
