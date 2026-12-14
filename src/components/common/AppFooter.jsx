import { Mail, Phone, BookOpen, ShieldCheck } from 'lucide-react';
import { useUiConfig } from '../../context/UiConfigContext';

const AppFooter = () => {
    const { uiConfig } = useUiConfig();
    const footer = uiConfig?.footer;
    if (!footer?.enabled) return null;

    const hasLinks = footer.supportEmail || footer.supportPhone || footer.guideUrl || footer.privacyPolicyUrl;

    return (
        <footer className="mt-auto border-t border-platinum-tint bg-white/80 px-4 md:px-6 py-3 text-xs text-slate-blue">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-medium text-midnight-indigo/80">
                    {footer.copyrightText || `© ${new Date().getFullYear()} ${uiConfig?.branding?.systemName || 'VISMA IVA'}`}
                </span>
                {hasLinks && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        {footer.supportEmail && (
                            <a
                                href={`mailto:${footer.supportEmail}`}
                                className="inline-flex items-center gap-1 hover:text-action-blue transition-colors"
                            >
                                <Mail className="w-3.5 h-3.5" />
                                {footer.supportEmail}
                            </a>
                        )}
                        {footer.supportPhone && (
                            <a
                                href={`tel:${footer.supportPhone}`}
                                className="inline-flex items-center gap-1 hover:text-action-blue transition-colors"
                            >
                                <Phone className="w-3.5 h-3.5" />
                                {footer.supportPhone}
                            </a>
                        )}
                        {footer.guideUrl && (
                            <a
                                href={footer.guideUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:text-action-blue transition-colors"
                            >
                                <BookOpen className="w-3.5 h-3.5" />
                                Hướng dẫn sử dụng
                            </a>
                        )}
                        {footer.privacyPolicyUrl && (
                            <a
                                href={footer.privacyPolicyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:text-action-blue transition-colors"
                            >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Chính sách bảo mật
                            </a>
                        )}
                    </div>
                )}
            </div>
        </footer>
    );
};

export default AppFooter;
