import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Save, ShieldCheck, Trash2 } from 'lucide-react';
import LoadingState from '../common/LoadingState';
import ResponsiveTable from '../common/ResponsiveTable';
import SearchSelect from '../common/SearchSelect';
import { getPenaltyExemptions, updatePenaltyExemptions } from '../../service/businessAdminServices';
import { LEADERSHIP_TITLE_LABELS } from '../../utils/calendarRoleLabel';

const CODES = [
    { code: 'LATE', label: 'Đi trễ' },
    { code: 'LEFT_EARLY', label: 'Về sớm' },
    { code: 'ABSENT', label: 'Vắng mặt' },
    { code: 'OTHER', label: 'Hình thức khác' },
];
const ALL_CODES = CODES.map(({ code }) => code);

// Dòng của bảng: chức danh (title) đứng trước, người được miễn riêng (userId) đứng sau.
const toRows = (data) => [
    ...(data?.titles || []).map((t) => ({
        key: t.leadershipTitle, title: t.leadershipTitle, name: LEADERSHIP_TITLE_LABELS[t.leadershipTitle] || t.leadershipTitle,
        detail: (t.members || []).join(', ') || 'Chưa có ai giữ chức danh này', ruleCodes: t.ruleCodes || [],
    })),
    ...(data?.users || []).map((u) => ({
        key: u.userId, userId: u.userId, name: u.fullName || 'Chưa cung cấp',
        detail: u.departmentName || u.email || 'Chưa cung cấp', ruleCodes: u.ruleCodes || [],
    })),
];
const signature = (rows) => JSON.stringify(rows.map((r) => [r.key, [...r.ruleCodes].sort()]));

// Miễn trừ điểm chuyên cần cuộc họp: ô được chọn là loại vi phạm KHÔNG trừ điểm (tình trạng vẫn được ghi nhận).
const PenaltyExemptions = () => {
    const [saved, setSaved] = useState([]);
    const [rows, setRows] = useState([]);
    const [staff, setStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);

    const applyData = (data) => {
        const next = toRows(data);
        setSaved(next);
        setRows(next);
        setStaff(data?.staff || []);
    };

    const load = useCallback(async () => {
        setLoading(true);
        setFailed(false);
        try {
            const res = await getPenaltyExemptions();
            if (!res?.success) throw new Error(res?.message);
            applyData(res.data);
        } catch {
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const change = (next) => { setNotice(null); setRows(next); };
    const toggle = (key, code) => change(rows.map((r) => (r.key !== key ? r : {
        ...r, ruleCodes: ALL_CODES.filter((c) => (c === code ? !r.ruleCodes.includes(c) : r.ruleCodes.includes(c))),
    })));
    const addUser = (id) => {
        const u = staff.find((s) => s.id === id);
        if (u) change([...rows, ...toRows({ users: [{ ...u, userId: u.id, ruleCodes: ALL_CODES }] })]);
    };

    const save = async () => {
        setSaving(true);
        setNotice(null);
        try {
            const res = await updatePenaltyExemptions({
                titles: rows.filter((r) => r.title).map((r) => ({ leadershipTitle: r.title, ruleCodes: r.ruleCodes })),
                users: rows.filter((r) => r.userId).map((r) => ({ userId: r.userId, ruleCodes: r.ruleCodes })),
            });
            if (!res?.success) throw new Error(res?.message);
            applyData(res.data);
            setNotice({ type: 'success', text: 'Đã lưu, điểm các cuộc họp đã qua được tính lại' });
        } catch (e) {
            setNotice({ type: 'error', text: e?.message || 'Lưu cấu hình thất bại' });
        } finally {
            setSaving(false);
        }
    };

    const changed = signature(rows) !== signature(saved);

    return (
        <section className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 p-5" aria-label="Miễn trừ điểm">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-midnight-indigo">
                        <ShieldCheck className="w-4 h-4 text-action-blue" /> Miễn trừ điểm
                    </h3>
                    <p className="mt-1 text-xs text-slate-blue">
                        Ô được chọn là không trừ điểm; tình trạng vẫn được ghi nhận. Thay đổi áp dụng cho cả các cuộc họp đã qua.
                    </p>
                </div>
                {changed && (
                    <div className="flex gap-2">
                        <button type="button" onClick={() => change(saved)} disabled={saving}
                            className="px-3 py-1.5 rounded-lg border border-platinum-tint text-xs font-semibold text-slate-600 hover:bg-cloud-mist">
                            Hủy
                        </button>
                        <button type="button" onClick={save} disabled={saving}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-action-blue text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50">
                            <Save className="w-3.5 h-3.5" /> Lưu miễn trừ
                        </button>
                    </div>
                )}
            </div>

            {notice && (
                <div role="status" className={`mb-4 flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${
                    notice.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                }`}>
                    {notice.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                    <span>{notice.text}</span>
                </div>
            )}

            {loading ? <LoadingState compact label="Đang tải..." /> : failed ? (
                <div className="flex flex-wrap items-center gap-3 text-sm text-red-700">
                    <span>Không tải được miễn trừ điểm</span>
                    <button type="button" onClick={load} className="px-3 py-1.5 rounded-lg border border-platinum-tint text-xs font-semibold text-slate-600 hover:bg-cloud-mist">Thử lại</button>
                </div>
            ) : (
                <>
                    <ResponsiveTable className="w-full text-left text-sm">
                        <colgroup>
                            <col style={{ width: '44%' }} />
                            {CODES.map(({ code }) => <col key={code} style={{ width: '14%' }} />)}
                        </colgroup>
                        <thead>
                            <tr className="text-xs text-slate-500 border-b border-platinum-tint">
                                <th className="py-2 font-semibold">Đối tượng</th>
                                {CODES.map(({ code, label }) => <th key={code} className="py-2 text-center font-semibold">{label}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r) => (
                                <tr key={r.key} className="border-b border-platinum-tint/60 last:border-0">
                                    <td className="py-2.5">
                                        <div className="flex items-center gap-2">
                                            <div className="min-w-0">
                                                <p className="font-bold text-midnight-indigo">{r.name}</p>
                                                <p className="text-xs text-slate-blue">{r.detail}</p>
                                            </div>
                                            {r.userId && (
                                                <button type="button" title="Bỏ miễn trừ" aria-label="Bỏ miễn trừ" disabled={saving}
                                                    onClick={() => change(rows.filter((x) => x.key !== r.key))}
                                                    className="shrink-0 p-1.5 rounded-lg text-red-500 hover:bg-red-50">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                    {CODES.map(({ code, label }) => (
                                        <td key={code} className="py-2.5 text-center">
                                            <input type="checkbox" aria-label={`${r.name}: ${label}`} disabled={saving}
                                                checked={r.ruleCodes.includes(code)} onChange={() => toggle(r.key, code)}
                                                className="h-4 w-4 cursor-pointer accent-blue-700" />
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </ResponsiveTable>
                    <div className="mt-4 max-w-md">
                        <p className="mb-1.5 text-xs font-bold text-slate-600">Miễn thêm cho người khác</p>
                        <SearchSelect resetAfterSelect onChange={addUser} disabled={saving} placeholder="Gõ tên, email hoặc đơn vị cán bộ…"
                            options={staff.filter((s) => !rows.some((r) => r.userId === s.id)).map((s) => ({
                                value: s.id, label: [s.fullName, s.departmentName, s.email].filter(Boolean).join(' · '),
                            }))} />
                    </div>
                </>
            )}
        </section>
    );
};

export default PenaltyExemptions;
