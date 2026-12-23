import { useTranslation } from 'react-i18next';
import { LANGUAGES, loadDomTranslator } from './index';

// Nút đổi ngôn ngữ kiểu "EN | VI" (như uel.edu.vn). dark: dùng trên nền tối (sidebar quản trị).
const LanguageSwitcher = ({ dark = false, className = '' }) => {
    const { i18n, t } = useTranslation();
    const current = i18n.resolvedLanguage || i18n.language;
    return (
        <div role="group" aria-label={t('Ngôn ngữ')} className={`inline-flex items-center gap-1 text-xs font-bold ${className}`}>
            {[...LANGUAGES].reverse().map((lng, i) => (
                <span key={lng} className="inline-flex items-center gap-1">
                    {i > 0 && <span aria-hidden="true" className={dark ? 'text-white/40' : 'text-slate-300'}>|</span>}
                    <button
                        type="button"
                        lang={lng}
                        aria-pressed={current === lng}
                        // Tải từ điển ngay khi rê chuột/chạm vào EN để lúc bấm thì đã gần xong.
                        onPointerEnter={lng === 'en' ? () => loadDomTranslator().catch(() => {}) : undefined}
                        onClick={() => i18n.changeLanguage(lng)}
                        className={`px-1 py-0.5 rounded transition-colors ${current === lng
                            ? (dark ? 'text-white underline underline-offset-4' : 'text-action-blue underline underline-offset-4')
                            : (dark ? 'text-white/60 hover:text-white' : 'text-slate-blue hover:text-midnight-indigo')}`}
                    >
                        {lng.toUpperCase()}
                    </button>
                </span>
            ))}
        </div>
    );
};

export default LanguageSwitcher;
