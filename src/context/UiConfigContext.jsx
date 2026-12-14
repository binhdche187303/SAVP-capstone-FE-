import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { get, patch, post } from '../utils/request';

const CACHE_KEY = 'ui_appearance_config_cache';

export const DEFAULT_UI_CONFIG = {
    branding: {
        systemName: 'VISMA IVA',
        tagline: 'Hệ thống nhận diện thông minh',
        organizationName: 'Trường Đại học Kinh tế - Luật',
        logoUrl: '',
        faviconUrl: '',
    },
    header: {
        showLanguageSwitcher: true,
        showNotifications: true,
        showRoleLabel: true,
        sidebarDefaultCollapsed: false,
    },
    footer: {
        enabled: true,
        copyrightText: '© 2026 VISMA IVA – Trường Đại học Kinh tế - Luật',
        supportEmail: '',
        supportPhone: '',
        guideUrl: '',
        privacyPolicyUrl: '',
    },
    login: {
        bannerUrl: '',
        welcomeTitle: 'Hệ thống nhận diện thông minh',
        welcomeSubtitle: 'Quản lý lịch họp, điểm danh khuôn mặt và giám sát an ninh khuôn viên.',
    },
};

export const mergeUiConfig = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        branding: { ...DEFAULT_UI_CONFIG.branding, ...(src.branding || {}) },
        header: { ...DEFAULT_UI_CONFIG.header, ...(src.header || {}) },
        footer: { ...DEFAULT_UI_CONFIG.footer, ...(src.footer || {}) },
        login: { ...DEFAULT_UI_CONFIG.login, ...(src.login || {}) },
    };
};

const readCached = () => {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        return raw ? mergeUiConfig(JSON.parse(raw)) : DEFAULT_UI_CONFIG;
    } catch {
        return DEFAULT_UI_CONFIG;
    }
};

export const fetchPublicUiConfig = () => get('/public/ui-config', { skipToast: true });
export const updateUiAppearanceConfig = (payload) => patch('/system-configurations/ui-appearance', payload);
export const resetUiAppearanceConfig = () => post('/system-configurations/ui-appearance/reset', {});

const UiConfigContext = createContext({
    uiConfig: DEFAULT_UI_CONFIG,
    setUiConfig: () => {},
    reloadUiConfig: async () => DEFAULT_UI_CONFIG,
    loaded: false,
});

const applyFaviconAndTitle = (branding) => {
    if (typeof document === 'undefined') return;
    if (branding?.systemName) {
        const base = branding.tagline ? `${branding.systemName} – ${branding.tagline}` : branding.systemName;
        document.title = base;
    }
    if (branding?.faviconUrl) {
        let link = document.querySelector("link[rel~='icon']");
        if (!link) {
            link = document.createElement('link');
            link.rel = 'icon';
            document.head.appendChild(link);
        }
        link.href = branding.faviconUrl;
    }
};

export const UiConfigProvider = ({ children }) => {
    const [uiConfig, setUiConfigState] = useState(readCached);
    const [loaded, setLoaded] = useState(false);

    const setUiConfig = useCallback((next) => {
        const merged = mergeUiConfig(next);
        setUiConfigState(merged);
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(merged));
        } catch {
            // ignore storage quota errors
        }
        applyFaviconAndTitle(merged.branding);
    }, []);

    const reloadUiConfig = useCallback(async () => {
        try {
            const res = await fetchPublicUiConfig();
            if (res?.success && res?.data) {
                setUiConfig(res.data);
                setLoaded(true);
                return mergeUiConfig(res.data);
            }
        } catch {
            // fallback to cached/defaults silently
        }
        setLoaded(true);
        return uiConfig;
    }, [setUiConfig, uiConfig]);

    useEffect(() => {
        applyFaviconAndTitle(uiConfig.branding);
        let cancelled = false;
        fetchPublicUiConfig()
            .then((res) => {
                if (!cancelled && res?.success && res?.data) {
                    setUiConfig(res.data);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoaded(true);
            });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <UiConfigContext.Provider value={{ uiConfig, setUiConfig, reloadUiConfig, loaded }}>
            {children}
        </UiConfigContext.Provider>
    );
};

export const useUiConfig = () => useContext(UiConfigContext);

export default UiConfigContext;

