import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Edit2, Loader2, Lock, Plus, Trash2, X } from 'lucide-react';
import { createZoneType, deleteZoneType, updateZoneType } from '../../service/zoneServices';
import useConfirm from '../../hooks/useConfirm';

/** Loại hệ thống mà loại tự thêm "hoạt động như" — quyết định nghiệp vụ (cổng, hiện diện, khách...). */
export const ZONE_BEHAVIOR_LABELS = {
    gate: 'Cổng ra vào',
    corridor: 'Hành lang',
    lobby: 'Sảnh bảo vệ',
    parking: 'Bãi đỗ xe',
    room: 'Phòng',
};

/** Danh sách mặc định khi chưa tải được danh mục từ BE. */
export const DEFAULT_ZONE_TYPES = Object.entries(ZONE_BEHAVIOR_LABELS).map(([code, name], i) => ({
    id: code, type_code: code, type_name: name, behavior: code, is_system: true, sort_order: (i + 1) * 10, zone_count: 0,
}));

const EMPTY_FORM = { type_code: '', type_name: '', behavior: 'corridor', sort_order: '100' };
const inputCls = 'w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue bg-white';

/**
 * Quản lý loại khu vực: thêm / đổi tên / đổi thứ tự / xoá. 5 loại hệ thống chỉ đổi được tên và thứ tự;
 * loại tự thêm chọn "hoạt động như" một loại hệ thống và chỉ xoá được khi không còn khu vực nào dùng.
 */
const ZoneTypesModal = ({ types, onClose, onChanged }) => {
    const [form, setForm] = useState(EMPTY_FORM);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [confirm, confirmDialog] = useConfirm();

    const editing = types.find((t) => t.id === editingId) || null;

    const startEdit = (t) => {
        setEditingId(t.id);
        setForm({ type_code: t.type_code, type_name: t.type_name, behavior: t.behavior, sort_order: String(t.sort_order ?? 100) });
        setError('');
    };
    const resetForm = () => { setEditingId(null); setForm(EMPTY_FORM); setError(''); };

    const submit = async (e) => {
        e.preventDefault();
        const name = form.type_name.trim();
        const code = form.type_code.trim().toLowerCase();
        const sort = Number(form.sort_order);
        if (!name) { setError('Nhập tên loại khu vực.'); return; }
        if (!editing && !/^[a-z0-9_-]{1,30}$/.test(code)) { setError('Mã loại chỉ gồm chữ không dấu, số, "-" hoặc "_" (tối đa 30 ký tự).'); return; }
        if (!Number.isInteger(sort) || sort < 0 || sort > 9999) { setError('Thứ tự là số nguyên từ 0 đến 9999.'); return; }
        setSaving(true);
        setError('');
        try {
            const res = editing
                ? await updateZoneType(editing.id, { type_name: name, sort_order: sort, ...(editing.is_system ? {} : { behavior: form.behavior }) })
                : await createZoneType({ type_code: code, type_name: name, behavior: form.behavior, sort_order: sort });
            if (res?.success) { resetForm(); onChanged?.(); }
            else setError(res?.message || 'Lưu loại khu vực thất bại.');
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Lưu loại khu vực thất bại.');
        } finally {
            setSaving(false);
        }
    };

    const remove = async (t) => {
        // Tên loại đặt trong thẻ riêng (notranslate) để câu cố định vẫn dịch được khi chọn EN.
        const ok = await confirm({
            message: <>Xoá loại khu vực <b translate="no">{t.type_name}</b>?</>,
            confirmLabel: 'Xoá',
            danger: true,
        });
        if (!ok) return;
        setError('');
        try {
            const res = await deleteZoneType(t.id);
            if (res?.success) { if (editingId === t.id) resetForm(); onChanged?.(); }
            else setError(res?.message || 'Không xoá được loại khu vực.');
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Không xoá được loại khu vực.');
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-midnight-indigo/50 backdrop-blur-md p-4">
            <div className="bg-white rounded-2xl border border-platinum-tint shadow-2xl max-w-2xl w-full overflow-hidden animate-fade-in-up">
                <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between bg-cloud-mist/50">
                    <h3 className="font-bold text-midnight-indigo text-sm">Loại khu vực</h3>
                    <button type="button" onClick={onClose} aria-label="Đóng" className="text-slate-blue hover:text-midnight-indigo"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                    <div className="overflow-x-auto border border-platinum-tint rounded-xl">
                        <table className="w-full text-sm">
                            <thead className="bg-cloud-mist/60 text-[11px] uppercase text-slate-blue">
                                <tr>
                                    <th className="px-3 py-2 text-left font-bold">Tên loại</th>
                                    <th className="px-3 py-2 text-left font-bold">Mã</th>
                                    <th className="px-3 py-2 text-left font-bold">Hoạt động như</th>
                                    <th className="px-3 py-2 text-right font-bold">Số khu vực</th>
                                    <th className="px-3 py-2 text-right font-bold">Thao tác</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-platinum-tint">
                                {types.map((t) => (
                                    <tr key={t.id} className={editingId === t.id ? 'bg-blue-50/50' : ''}>
                                        <td className="px-3 py-2 font-semibold text-midnight-indigo">
                                            {t.type_name}
                                            {t.is_system && <span title="Loại hệ thống: chỉ đổi được tên và thứ tự" className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-steel-gray"><Lock className="w-3 h-3" /> Hệ thống</span>}
                                        </td>
                                        <td className="px-3 py-2 font-mono text-xs text-slate-blue">{t.type_code}</td>
                                        <td className="px-3 py-2 text-xs text-slate-blue">{ZONE_BEHAVIOR_LABELS[t.behavior] || t.behavior}</td>
                                        <td className="px-3 py-2 text-right tabular-nums text-xs">{t.zone_count ?? 0}</td>
                                        <td className="px-3 py-2">
                                            <div className="flex justify-end gap-1">
                                                <button type="button" onClick={() => startEdit(t)} aria-label="Sửa" title="Sửa" className="p-1.5 rounded-lg text-steel-gray hover:text-action-blue hover:bg-blue-50"><Edit2 className="w-4 h-4" /></button>
                                                {!t.is_system && (
                                                    <button type="button" onClick={() => remove(t)} disabled={(t.zone_count ?? 0) > 0}
                                                        aria-label="Xoá" title={(t.zone_count ?? 0) > 0 ? 'Còn khu vực đang dùng loại này' : 'Xoá'}
                                                        className="p-1.5 rounded-lg text-steel-gray hover:text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"><Trash2 className="w-4 h-4" /></button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <form onSubmit={submit} noValidate className="rounded-xl border border-platinum-tint p-4 space-y-3">
                        <p className="text-xs font-bold text-midnight-indigo uppercase">{editing ? <>Sửa loại: <span translate="no" className="normal-case">{editing.type_name}</span></> : 'Thêm loại khu vực'}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tên loại <span className="text-red-500">*</span></label>
                                <input value={form.type_name} onChange={(e) => setForm({ ...form, type_name: e.target.value })} placeholder="VD: Thư viện" maxLength={100} className={inputCls} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mã loại <span className="text-red-500">*</span></label>
                                <input value={form.type_code} onChange={(e) => setForm({ ...form, type_code: e.target.value })} disabled={!!editing} placeholder="VD: library" maxLength={30} className={`${inputCls} font-mono disabled:bg-cloud-mist disabled:text-steel-gray`} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Hoạt động như</label>
                                <select value={form.behavior} onChange={(e) => setForm({ ...form, behavior: e.target.value })} disabled={!!editing?.is_system} className={`${inputCls} disabled:bg-cloud-mist disabled:text-steel-gray`}>
                                    {Object.entries(ZONE_BEHAVIOR_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                </select>
                                <p data-ui-text="secondary" className="text-[10px] text-slate-blue mt-1">Quyết định cách hệ thống xử lý khu vực (cổng, hiện diện, khách...).</p>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Thứ tự hiển thị</label>
                                <input type="number" min="0" max="9999" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} className={inputCls} />
                            </div>
                        </div>
                        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
                        <div className="flex justify-end gap-2">
                            {editing && <button type="button" onClick={resetForm} className="px-4 py-2 border border-platinum-tint text-slate-blue hover:bg-cloud-mist rounded-xl text-xs font-bold">Huỷ sửa</button>}
                            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 bg-action-blue hover:bg-glacier-blue text-white rounded-xl text-xs font-bold disabled:opacity-50">
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : !editing && <Plus className="w-4 h-4" />}
                                {editing ? 'Lưu thay đổi' : 'Thêm loại'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
            {confirmDialog}
        </div>,
        document.body,
    );
};

export default ZoneTypesModal;
