// Song ngữ VI | EN. Khóa dịch = chính câu tiếng Việt: thiếu bản dịch thì vẫn hiện tiếng Việt, không vỡ trang.
// Thêm bản dịch: bọc chữ bằng t('...') hoặc <Tr>...</Tr>, rồi thêm dòng vào en.js.
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en';
import { createDomTranslator, createTranslator } from './domTranslator';

export const LANGUAGES = ['vi', 'en'];
const STORAGE_KEY = 'savp.lang';

const savedLanguage = () => {
    try {
        const v = localStorage.getItem(STORAGE_KEY);
        return LANGUAGES.includes(v) ? v : 'vi';
    } catch {
        return 'vi';
    }
};

i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, vi: { translation: {} } },
    lng: savedLanguage(),
    fallbackLng: false,
    // Câu tiếng Việt có dấu ':' '.' → tắt tách khóa để dùng nguyên câu làm khóa.
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false },
    returnEmptyString: false,
    react: { useSuspense: false },
});

// Dịch toàn trang (text + placeholder/title/aria-label) khi chọn EN. Từ điển lớn (en.auto.json) tải riêng,
// chỉ khi cần, để trang tiếng Việt không phải tải thêm.
// Giữ lại lượt tải (không chỉ kết quả): bấm EN lần nữa khi đang tải mà tạo bộ dịch thứ hai thì về VI chỉ tắt
// được một bộ, trang kẹt tiếng Anh.
export const templatesOf = (dict) => Object.entries(dict).filter(([vi]) => /\{\d+\}/.test(vi));
let domTranslator = null;
let loading = null;
export const loadDomTranslator = () => {
    loading = loading || import('./en.auto.json').then(({ default: auto }) => {
        domTranslator = createDomTranslator(createTranslator({
            statics: { ...auto.statics, ...en },
            templates: [...auto.templates, ...templatesOf(en)],
        }));
        return domTranslator;
    }).catch((e) => { loading = null; throw e; }); // mất mạng: lần bấm sau tải lại
    return loading;
};

const applyLanguage = (lng) => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lng;
    if (typeof MutationObserver === 'undefined') return;
    if (lng === 'en') loadDomTranslator().then((d) => { if (i18n.language === 'en') d.start(); }).catch(() => {});
    else domTranslator?.stop();
};
applyLanguage(i18n.language);
i18n.on('languageChanged', (lng) => {
    applyLanguage(lng);
    try { localStorage.setItem(STORAGE_KEY, lng); } catch { /* chế độ riêng tư: bỏ qua */ }
});

export default i18n;
