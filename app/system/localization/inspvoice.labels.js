import { getLocale } from './index.js';
const labels = {
    title: { ru: 'Голосовые заметки', en: 'Voice notes', ky: 'Үн жазмалар' },
    add: { ru: 'Добавить голосовую заметку', en: 'Add a voice note', ky: 'Үн жазма кошуу' },
    record: { ru: 'Записать', en: 'Record', ky: 'Жаздыруу' },
    choose: { ru: 'Выбрать файл', en: 'Choose a file', ky: 'Файл тандоо' },
    stop: { ru: 'Остановить', en: 'Stop', ky: 'Токтотуу' },
    send: { ru: 'Отправить', en: 'Send', ky: 'Жөнөтүү' },
    preview: { ru: 'Прослушайте запись перед отправкой', en: 'Listen before sending', ky: 'Жөнөтөрдөн мурун угуп көрүңүз' },
    wait: { ru: 'Ожидаем доступа к микрофону…', en: 'Waiting for microphone access…', ky: 'Микрофонго уруксат күтүлүүдө…' },
    recording: { ru: 'Идёт запись', en: 'Recording', ky: 'Жаздырылууда' },
    micError: { ru: 'Запись недоступна. Проверьте доступ к микрофону или выберите файл.', en: 'Recording unavailable. Check microphone access or choose a file.', ky: 'Жаздыруу мүмкүн эмес. Микрофонго уруксатты текшериңиз же файл тандаңыз.' },
    format: { ru: 'WebM, OGG, M4A, MP3 или WAV до 10 МБ', en: 'WebM, OGG, M4A, MP3 or WAV up to 10 MB', ky: 'WebM, OGG, M4A, MP3 же WAV, 10 МБ чейин' },
    invalid: { ru: 'Запись пустая или формат не поддерживается.', en: 'The recording is empty or unsupported.', ky: 'Жазма бош же форматы колдоого алынбайт.' },
    failed: { ru: 'Не удалось отправить запись. Повторите отправку.', en: 'Could not send the recording. Try again.', ky: 'Жазманы жөнөтүү мүмкүн болгон жок. Кайра аракет кылыңыз.' },
};
export const voiceLabel = (key) => labels[key][getLocale()] || labels[key].ru;
