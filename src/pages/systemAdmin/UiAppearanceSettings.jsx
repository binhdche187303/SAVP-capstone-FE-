import { useEffect, useState } from 'react';
import {
    AlertCircle,
    CheckCircle,
    Image as ImageIcon,
    Layout,
    LogIn,
    Palette,
    PanelBottom,
    RotateCcw,
    Save,
    Upload,
    X,
} from 'lucide-react';
import defaultLogo from '../../assets/images/logo.png';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import LoadingState from '../../components/common/LoadingState';
import {
    DEFAULT_UI_CONFIG,
    fetchPublicUiConfig,
    mergeUiConfig,
    resetUiAppearanceConfig,
    updateUiAppearanceConfig,
    useUiConfig,
} from '../../context/UiConfigContext';

const MAX_FILE_BYTES = {
    logo: 400 * 1024,
    favicon: 200 * 1024,
    banner: 900 * 1024,
};

const readAsDataUrl = (file, maxBytes) =>
    new Promise((resolve, reject) => {
        if (file.size > maxBytes) {
            reject(new Error(`Ảnh vượt quá giới hạn ${Math.round(maxBytes / 1024)}KB. Vui lòng chọn ảnh nhẹ hơn.`));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
        reader.readAsDataURL(file);
    });

const ToggleRow = ({ label, desc, checked, onChange, disabled }) => (
    <div className="flex items-center justify-between gap-4 py-2.5 border-b border-platinum-tint/60 last:border-b-0">
        <div>
            <p className="text-sm font-semibold text-midnight-indigo">{label}</p>
            {desc && <p className="text-xs text-slate-blue mt-0.5">{desc}</p>}
        </div>
        <button
            type="button"
            role="switch"
            aria-label={label}
            aria-checked={!!checked}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                checked ? 'bg-emerald-500' : 'bg-slate-300'
            }`}
        >
            <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    checked ? 'translate-x-5' : 'translate-x-0.5'
                }`}
            />
        </button>
    </div>
);

const ImageField = ({ label, value, onChange, onUpload, placeholder, previewSrc, previewClass = 'w-12 h-12', disabled }) => (
    <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-slate-600">{label}</label>
        <div className="flex items-center gap-3">
            <div className={`${previewClass} rounded-xl border border-platinum-tint bg-slate-50 flex items-center justify-center overflow-hidden shrink-0`}>
                {previewSrc ? (
                    <img src={previewSrc} alt={label} className="w-full h-full object-contain p-1" />
                ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                )}
            </div>
            <div className="flex-1 flex flex-wrap items-center gap-2 min-w-0">
                <input
                    type="text"
                    value={value}
                    disabled={disabled}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    className="flex-1 min-w-[180px] px-3 py-2 border border-platinum-tint rounded-lg text-sm text-midnight-indigo focus:outline-none focus:border-action-blue disabled:bg-slate-50"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-platinum-tint text-xs font-semibold text-midnight-indigo hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Tải ảnh
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon" className="hidden" disabled={disabled} onChange={onUpload} />
                </label>
                {value && (
                    <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange('')}
                        title="Xóa ảnh tùy chỉnh (dùng mặc định)"
                        className="p-2 rounded-lg border border-platinum-tint text-slate-500 hover:text-red-600 hover:bg-red-50"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
        </div>
    </div>
);

const UiAppearanceSettings = () => {
    const { uiConfig, setUiConfig } = useUiConfig();
    const [form, setForm] = useState(() => mergeUiConfig(uiConfig));
    const [savedJson, setSavedJson] = useState(() => JSON.stringify(mergeUiConfig(uiConfig)));
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);
    const [confirmReset, setConfirmReset] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        fetchPublicUiConfig()
            .then((res) => {
                if (cancelled) return;
                if (res?.success && res?.data) {
                    const merged = mergeUiConfig(res.data);
                    setForm(merged);
                    setSavedJson(JSON.stringify(merged));
                    setUiConfig(merged);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, [setUiConfig]);

    const patchSection = (section, patchObj) => {
        setForm((prev) => ({
            ...prev,
            [section]: { ...prev[section], ...patchObj },
        }));
    };

    const handleUpload = (section, field, maxBytes) => async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setNotice(null);
        try {
            const dataUrl = await readAsDataUrl(file, maxBytes);
            patchSection(section, { [field]: dataUrl });
        } catch (err) {
            setNotice({ type: 'error', text: err.message || 'Không tải được ảnh.' });
        }
    };

    const isDirty = JSON.stringify(form) !== savedJson;

    const handleSave = async () => {
        setSaving(true);
        setNotice(null);
        try {
            const res = await updateUiAppearanceConfig(form);
            if (res?.success && res?.data) {
                const merged = mergeUiConfig(res.data);
                setForm(merged);
                setSavedJson(JSON.stringify(merged));
                setUiConfig(merged);
                setNotice({ type: 'success', text: res.message || 'Đã lưu cấu hình giao diện' });
            } else {
                setNotice({ type: 'error', text: res?.message || 'Lưu cấu hình thất bại' });
            }
        } catch (err) {
            setNotice({ type: 'error', text: err?.message || 'Lưu cấu hình thất bại' });
        } finally {
            setSaving(false);
        }
    };

    const handleReset = async () => {
        setConfirmReset(false);
        setSaving(true);
        setNotice(null);
        try {
            const res = await resetUiAppearanceConfig();
            const merged = mergeUiConfig(res?.data || DEFAULT_UI_CONFIG);
            setForm(merged);
            setSavedJson(JSON.stringify(merged));
            setUiConfig(merged);
            setNotice({ type: 'success', text: 'Đã khôi phục cấu hình giao diện về mặc định' });
        } catch (err) {
            setNotice({ type: 'error', text: err?.message || 'Khôi phục thất bại' });
        } finally {
            setSaving(false);
        }
    };

    const inputCls =
        'w-full px-3 py-2 border border-platinum-tint rounded-lg text-sm text-midnight-indigo focus:outline-none focus:border-action-blue disabled:bg-slate-50';

    if (loading) {
        return (
            <div className="p-8 flex justify-center">
                <LoadingState compact label="Đang tải cấu hình giao diện..." />
            </div>
        );
    }

    return (
        <div data-page-surface="wide" className="space-y-6 max-w-6xl mx-auto">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-action-blue flex items-center justify-center">
                        <Palette className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-midnight-indigo">Cấu hình giao diện</h1>
                        <p className="text-xs text-slate-blue">
                            Tùy chỉnh thương hiệu, thanh điều hướng, chân trang và màn hình đăng nhập toàn hệ thống
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-platinum-tint bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                        <RotateCcw className="w-3.5 h-3.5" /> Khôi phục mặc định
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving || !isDirty}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-action-blue text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
                    >
                        <Save className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
                    </button>
                </div>
            </div>

            {notice && (
                <div
                    className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${
                        notice.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    }`}
                >
                    {notice.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                    {notice.text}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Thương hiệu */}
                <section className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-platinum-tint pb-3">
                        <Palette className="w-4 h-4 text-action-blue" />
                        <h2 className="text-sm font-bold text-midnight-indigo">1. Thương hiệu (Branding)</h2>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Tên hệ thống</label>
                            <input
                                type="text"
                                value={form.branding.systemName}
                                onChange={(e) => patchSection('branding', { systemName: e.target.value })}
                                placeholder="VISMA IVA"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Tên đơn vị</label>
                            <input
                                type="text"
                                value={form.branding.organizationName}
                                onChange={(e) => patchSection('branding', { organizationName: e.target.value })}
                                placeholder="Trường Đại học Kinh tế - Luật"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Phụ đề (Tagline)</label>
                        <input
                            type="text"
                            value={form.branding.tagline}
                            onChange={(e) => patchSection('branding', { tagline: e.target.value })}
                            placeholder="Hệ thống nhận diện thông minh"
                            className={inputCls}
                        />
                    </div>

                    <ImageField
                        label="Logo chính (Header / Sidebar)"
                        value={form.branding.logoUrl}
                        onChange={(v) => patchSection('branding', { logoUrl: v })}
                        onUpload={handleUpload('branding', 'logoUrl', MAX_FILE_BYTES.logo)}
                        placeholder="Để trống để dùng logo mặc định hoặc dán URL / tải ảnh"
                        previewSrc={form.branding.logoUrl || defaultLogo}
                        disabled={saving}
                    />

                    <ImageField
                        label="Favicon (biểu tượng tab trình duyệt)"
                        value={form.branding.faviconUrl}
                        onChange={(v) => patchSection('branding', { faviconUrl: v })}
                        onUpload={handleUpload('branding', 'faviconUrl', MAX_FILE_BYTES.favicon)}
                        placeholder="Để trống dùng mặc định hoặc dán URL / tải ảnh (.png/.ico)"
                        previewSrc={form.branding.faviconUrl || form.branding.logoUrl || defaultLogo}
                        previewClass="w-10 h-10"
                        disabled={saving}
                    />
                </section>

                {/* 2. Header & Thanh điều hướng */}
                <section className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 p-5 space-y-3">
                    <div className="flex items-center gap-2 border-b border-platinum-tint pb-3">
                        <Layout className="w-4 h-4 text-action-blue" />
                        <h2 className="text-sm font-bold text-midnight-indigo">2. Header & Thanh điều hướng</h2>
                    </div>

                    <ToggleRow
                        label="Hiển thị nút đổi ngôn ngữ (VI / EN)"
                        desc="Cho phép người dùng chuyển nhanh giữa tiếng Việt và tiếng Anh."
                        checked={form.header.showLanguageSwitcher}
                        onChange={(v) => patchSection('header', { showLanguageSwitcher: v })}
                        disabled={saving}
                    />
                    <ToggleRow
                        label="Hiển thị chuông thông báo"
                        desc="Hiện nút Thông báo và số lượng chưa đọc trên thanh điều hướng."
                        checked={form.header.showNotifications}
                        onChange={(v) => patchSection('header', { showNotifications: v })}
                        disabled={saving}
                    />
                    <ToggleRow
                        label="Hiển thị tên vai trò dưới thương hiệu"
                        desc="Hiện dòng vai trò (vd: System Admin) ngay dưới tên hệ thống trên thanh bên."
                        checked={form.header.showRoleLabel}
                        onChange={(v) => patchSection('header', { showRoleLabel: v })}
                        disabled={saving}
                    />
                    <ToggleRow
                        label="Thu gọn thanh menu bên trái mặc định"
                        desc="Mở trang ở chế độ thanh bên thu gọn (chỉ hiện biểu tượng) để rộng màn hình."
                        checked={form.header.sidebarDefaultCollapsed}
                        onChange={(v) => patchSection('header', { sidebarDefaultCollapsed: v })}
                        disabled={saving}
                    />
                </section>

                {/* 3. Footer */}
                <section className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-platinum-tint pb-3">
                        <PanelBottom className="w-4 h-4 text-action-blue" />
                        <h2 className="text-sm font-bold text-midnight-indigo">3. Footer (Chân trang)</h2>
                    </div>

                    <ToggleRow
                        label="Hiển thị chân trang (Footer)"
                        desc="Bật hoặc ẩn thanh chân trang ở cuối giao diện."
                        checked={form.footer.enabled}
                        onChange={(v) => patchSection('footer', { enabled: v })}
                        disabled={saving}
                    />

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Dòng bản quyền</label>
                        <input
                            type="text"
                            value={form.footer.copyrightText}
                            disabled={!form.footer.enabled || saving}
                            onChange={(e) => patchSection('footer', { copyrightText: e.target.value })}
                            placeholder="© 2026 VISMA IVA – Trường ĐH Kinh tế - Luật"
                            className={inputCls}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Email hỗ trợ kỹ thuật</label>
                            <input
                                type="email"
                                value={form.footer.supportEmail}
                                disabled={!form.footer.enabled || saving}
                                onChange={(e) => patchSection('footer', { supportEmail: e.target.value })}
                                placeholder="cntt@uel.edu.vn"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Số điện thoại hỗ trợ</label>
                            <input
                                type="text"
                                value={form.footer.supportPhone}
                                disabled={!form.footer.enabled || saving}
                                onChange={(e) => patchSection('footer', { supportPhone: e.target.value })}
                                placeholder="028 3724 4555"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Link Hướng dẫn sử dụng</label>
                            <input
                                type="text"
                                value={form.footer.guideUrl}
                                disabled={!form.footer.enabled || saving}
                                onChange={(e) => patchSection('footer', { guideUrl: e.target.value })}
                                placeholder="https://..."
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Link Chính sách bảo mật</label>
                            <input
                                type="text"
                                value={form.footer.privacyPolicyUrl}
                                disabled={!form.footer.enabled || saving}
                                onChange={(e) => patchSection('footer', { privacyPolicyUrl: e.target.value })}
                                placeholder="https://..."
                                className={inputCls}
                            />
                        </div>
                    </div>
                </section>

                {/* 4. Trang đăng nhập */}
                <section className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-platinum-tint pb-3">
                        <LogIn className="w-4 h-4 text-action-blue" />
                        <h2 className="text-sm font-bold text-midnight-indigo">4. Trang đăng nhập (Login)</h2>
                    </div>

                    <ImageField
                        label="Ảnh nền / Banner trang đăng nhập"
                        value={form.login.bannerUrl}
                        onChange={(v) => patchSection('login', { bannerUrl: v })}
                        onUpload={handleUpload('login', 'bannerUrl', MAX_FILE_BYTES.banner)}
                        placeholder="Để trống để dùng slideshow mặc định hoặc dán URL / tải ảnh"
                        previewSrc={form.login.bannerUrl || '/images/login/banner_1.jpg'}
                        previewClass="w-20 h-12"
                        disabled={saving}
                    />

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Tiêu đề chào mừng</label>
                        <input
                            type="text"
                            value={form.login.welcomeTitle}
                            onChange={(e) => patchSection('login', { welcomeTitle: e.target.value })}
                            placeholder="Hệ thống nhận diện thông minh"
                            className={inputCls}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Dòng mô tả phụ</label>
                        <textarea
                            rows={3}
                            value={form.login.welcomeSubtitle}
                            onChange={(e) => patchSection('login', { welcomeSubtitle: e.target.value })}
                            placeholder="Đăng nhập để quản lý lịch họp, điểm danh và an ninh khuôn viên."
                            className={inputCls}
                        />
                    </div>
                </section>
            </div>

            <ConfirmDialog
                isOpen={confirmReset}
                title="Khôi phục cấu hình giao diện?"
                message="Toàn bộ thông tin Thương hiệu, Header, Footer và Trang đăng nhập sẽ quay về mặc định ban đầu."
                confirmText="Khôi phục"
                cancelText="Hủy"
                onConfirm={handleReset}
                onCancel={() => setConfirmReset(false)}
            />
        </div>
    );
};

export default UiAppearanceSettings;
