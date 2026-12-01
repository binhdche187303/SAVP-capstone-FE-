import { useCallback, useEffect, useState } from 'react';
import { CalendarSync, CircleCheck, CircleX, TriangleAlert, LoaderCircle } from 'lucide-react';
import { getVpdtSyncRuns, runVpdtSync } from '../../service/vpdtSyncService';

/**
 * Đồng bộ Lịch cơ quan từ Văn phòng điện tử (VPĐT) → cuộc họp SAVP.
 * Tự động mỗi 30 phút khi bật SCHEDULER_VPDT_SYNC_ENABLED; trang này cho chạy tay + xem 20 lượt gần nhất.
 */

const fmtTime = (iso) =>
    iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

const STATUS = {
    succeeded: { label: 'Thành công', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: CircleCheck },
    partial: { label: 'Có cảnh báo', cls: 'bg-amber-50 text-amber-700 border-amber-200', Icon: TriangleAlert },
    failed: { label: 'Lỗi', cls: 'bg-red-50 text-red-700 border-red-200', Icon: CircleX },
    running: { label: 'Đang chạy', cls: 'bg-sky-50 text-sky-700 border-sky-200', Icon: LoaderCircle },
};

function RunRow({ run }) {
    const [open, setOpen] = useState(false);
    const st = STATUS[run.status] || STATUS.failed;
    const extra = (run.missingCodes?.length || 0) + (run.unmatchedLocations?.length || 0) + (run.errors?.length || 0);
    return (
        <>
            <tr className="border-t border-slate-100 align-top">
                <td className="px-3 py-2 whitespace-nowrap">{fmtTime(run.startedAt)}</td>
                <td className="px-3 py-2">{run.trigger === 'schedule' ? 'Tự động' : 'Bấm tay'}</td>
                <td className="px-3 py-2 whitespace-nowrap">{run.from} → {run.to}</td>
                <td className="px-3 py-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold ${st.cls}`}>
                        <st.Icon className="w-3.5 h-3.5" /> {st.label}
                    </span>
                </td>
                <td className="px-3 py-2 text-right">{run.fetched}</td>
                <td className="px-3 py-2 text-right">{run.created}</td>
                <td className="px-3 py-2 text-right">{run.updated}</td>
                <td className="px-3 py-2 text-right">{run.cancelled}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">+{run.participantsAdded} / −{run.participantsRemoved}</td>
                <td className="px-3 py-2">
                    {extra > 0 ? (
                        <button type="button" className="text-xs font-semibold text-indigo-600 hover:underline" onClick={() => setOpen((v) => !v)}>
                            {open ? 'Ẩn' : `Chi tiết (${extra})`}
                        </button>
                    ) : '—'}
                </td>
            </tr>
            {open && (
                <tr className="bg-slate-50/60">
                    <td colSpan={10} className="px-3 py-2 text-xs space-y-1">
                        {run.missingCodes?.length > 0 && <p><b>Mã CB không có trong SAVP ({run.missingCodes.length}):</b> {run.missingCodes.join(', ')}</p>}
                        {run.unmatchedLocations?.length > 0 && <p><b>Địa điểm chưa khớp phòng ({run.unmatchedLocations.length}):</b> {run.unmatchedLocations.join(' · ')}</p>}
                        {run.errors?.length > 0 && <p className="text-red-700"><b>Lỗi:</b> {run.errors.join(' · ')}</p>}
                    </td>
                </tr>
            )}
        </>
    );
}

const errText = (e, fallback) => {
    const m = e?.response?.data?.message ?? e?.message;
    return Array.isArray(m) ? m.join(', ') : m || fallback;
};

export default function VpdtSync() {
    const [data, setData] = useState({ configured: true, running: null, history: [] });
    const [loading, setLoading] = useState(true);
    const [running, setRunning] = useState(false);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        try {
            setData(await getVpdtSyncRuns());
            setError(null);
        } catch (e) {
            setError(errText(e, 'Không tải được lịch sử đồng bộ'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const runNow = async () => {
        setRunning(true);
        setError(null);
        try {
            await runVpdtSync();
        } catch (e) {
            setError(errText(e, 'Đồng bộ thất bại'));
        } finally {
            setRunning(false);
            load();
        }
    };

    const busy = running || !!data.running;
    return (
        <div data-page-surface="wide" className="mx-auto space-y-5">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-extrabold text-midnight-indigo">Đồng bộ lịch VPĐT</h1>
                    <p className="text-sm text-slate-600 mt-1">
                        Kéo Lịch cơ quan từ Văn phòng điện tử thành cuộc họp SAVP (7 ngày trước → 14 ngày tới) để điểm danh.
                        Lịch VPĐT chỉ đọc trên SAVP; kết quả điểm danh trả lại cho VPĐT theo EventId.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={runNow}
                    disabled={busy || !data.configured}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-midnight-indigo text-white font-semibold disabled:opacity-50"
                >
                    {busy ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <CalendarSync className="w-4 h-4" />}
                    {busy ? 'Đang đồng bộ…' : 'Đồng bộ VPĐT ngay'}
                </button>
            </header>

            {!data.configured && (
                <p className="text-sm rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2">
                    Chưa cấu hình VPDT_BASE_URL / VPDT_API_TOKEN trên máy chủ.
                </p>
            )}
            {error && <p className="text-sm rounded-lg border border-red-200 bg-red-50 text-red-700 px-3 py-2">{error}</p>}

            <section className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                        <tr>
                            <th className="px-3 py-2 text-left">Bắt đầu</th>
                            <th className="px-3 py-2 text-left">Nguồn</th>
                            <th className="px-3 py-2 text-left">Phạm vi</th>
                            <th className="px-3 py-2 text-left">Kết quả</th>
                            <th className="px-3 py-2 text-right">Lấy về</th>
                            <th className="px-3 py-2 text-right">Tạo</th>
                            <th className="px-3 py-2 text-right">Cập nhật</th>
                            <th className="px-3 py-2 text-right">Huỷ</th>
                            <th className="px-3 py-2 text-right">Thành viên</th>
                            <th className="px-3 py-2 text-left">Cảnh báo</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={10} className="px-3 py-6 text-center text-slate-500">Đang tải…</td></tr>
                        ) : data.history?.length ? (
                            data.history.map((r) => <RunRow key={r.startedAt} run={r} />)
                        ) : (
                            <tr><td colSpan={10} className="px-3 py-6 text-center text-slate-500">Chưa có lượt đồng bộ nào từ khi máy chủ khởi động.</td></tr>
                        )}
                    </tbody>
                </table>
            </section>
        </div>
    );
}
