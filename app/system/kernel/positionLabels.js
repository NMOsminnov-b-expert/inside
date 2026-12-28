import { t } from '../localization/index.js';
const keys = new Map([
    [
        "Администратор системы",
        "pages.position.admin"
    ],
    [
        "Оператор ЦОД",
        "pages.position.operator"
    ],
    [
        "Осмотрщик",
        "pages.position.inspector"
    ],
    [
        "Оценщик",
        "pages.position.valuer"
    ],
    [
        "Ответственный от учреждения",
        "pages.position.responsible"
    ],
    [
        "Оператор ЦОД и оценщик",
        "pages.position.operatorValuer"
    ],
    [
        "Оператор ЦОД, осмотрщик",
        "pages.position.operatorInspector"
    ],
    [
        "Оценщик, оператор ЦОД",
        "pages.position.valuerOperator"
    ],
    [
        "Владелец продукта",
        "pages.position.owner"
    ]
]);
export function positionLabel(name) {
    const key = keys.get(name);
    return key ? t(key) : name;
}
