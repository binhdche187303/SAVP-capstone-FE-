import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Search, Video, X } from 'lucide-react';

const VN_TZ = 'Asia/Ho_Chi_Minh';
const PADS = [[5, '±5 giây'], [15, '±15 giây'], [30, '±30 giây'], [60, '±1 phút'], [1800, '±30 phút'], [3600, '±1 giờ']];
const KINDS = [['matched', 'Người quen'], ['stranger', 'Người lạ']];

const fmt = (ms) => new Date(ms).toLocaleString('vi-VN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
    timeZone: VN_TZ, hourCycle: 'h23',
});
const fmtTime = (ms) => new Date(ms).toLocaleTimeString('vi-VN', { timeZone: VN_TZ, hourCycle: 'h23' });
/** Ngày VN (YYYY-MM-DD) của một mốc — để from/to (theo ngày) bao trọn khoảng giờ, kể cả khi vắt qua nửa đêm. */
export const vnDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ }).format(new Date(ms));

const chip = (on) => `h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${on
    ? 'bg-blue-50 text-action-blue border-action-blue/50'
    : 'bg-white text-slate-blue border-platinum-tint hover:border-action-blue/50'}`;

/**
 * "Tìm kiếm gần đây" (mirror HGVision): lấy các lượt nhận diện quanh thời điểm của một sự kiện.
 * zoneCameras: camera của khu vực đang xem (mục Tùy chỉnh chỉ liệt kê các camera này); bỏ trống = mọi camera.
 * onApply({ fromTime, toTime, fromDate, toDate, status, cameras, label }) — cameras null = toàn bộ camera.
 */
const RecentSearchModal = ({ isOpen, event, cameras = [], zoneCameras = cameras, onClose, onApply }) => {
    const [pad, setPad] = useState(5);
    const [kinds, setKinds] = useState(['matched', 'stranger']);
    const [scope, setScope] = useState('current'); // current | all | custom
    const [picked, setPicked] = useState([]);

    // "Camera hiện tại" chỉ khi tên camera có trong bảng kênh (tên fallback từ thiết bị không lọc được).
    const current = event?.cameraName && cameras.includes(event.cameraName) ? event.cameraName : null;
    const choices = current && !zoneCameras.includes(current) ? [current, ...zoneCameras] : zoneCameras;
    // Reset khi MỞ; danh sách camera tải xong sau đó chỉ chọn sẵn "Camera hiện tại" nếu người dùng
    // chưa đổi gì — không xoá lựa chọn đã làm.
    const touched = useRef(false);
    useEffect(() => {
        if (!isOpen) return;
        touched.current = false;
        setPad(5);
        setKinds(['matched', 'stranger']);
        setScope('all');
        setPicked([]);
    }, [isOpen, event]);
    useEffect(() => {
        if (!isOpen || !current || touched.current) return;
        setScope('current');
        setPicked([current]);
    }, [isOpen, current]);

    if (!isOpen || !event) return null;
    const at = new Date(event.eventTime).getTime();
    const camList = scope === 'current' ? [current] : scope === 'custom' ? picked : null;
    const canApply = kinds.length > 0 && (scope !== 'custom' || picked.length > 0);

    const apply = () => {
        const from = at - pad * 1000;
        const to = at + pad * 1000;
        const camLabel = camList ? `Camera ${camList.join(', ')}` : 'Toàn bộ camera';
        const kindLabel = kinds.length === 1 ? ` · ${KINDS.find(([k]) => k === kinds[0])[1]}` : '';
        onApply({
            fromTime: new Date(from).toISOString(),
            toTime: new Date(to).toISOString(),
            fromDate: vnDate(from),
            toDate: vnDate(to),
            status: kinds.length === 1 ? kinds[0] : '',
            cameras: camList,
            label: `${fmtTime(from)} – ${fmtTime(to)} ${vnDate(at).split('-').reverse().join('/')} · ${camLabel}${kindLabel}`,
        });
    };

    const touch = (fn) => (...args) => { touched.current = true; fn(...args); };
    const toggleKind = (k) => setKinds((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]));
    const togglePick = (c) => setPicked((v) => (v.includes(c) ? v.filter((x) => x !== c) : [...v, c]));

    return createPortal(
        <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-midnight-indigo/60 backdrop-blur-md p-4" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-hidden flex flex-col animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
                <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between">
                    <h3 className="font-bold text-midnight-indigo">Tìm kiếm gần đây</h3>
                    <button type="button" onClick={onClose} className="text-slate-blue hover:text-midnight-indigo" title="Đóng"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-6 overflow-y-auto space-y-5">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-cloud-mist/60 border border-platinum-tint text-xs">
                        <Clock className="w-4 h-4 text-action-blue shrink-0" />
                        <span className="font-bold text-midnight-indigo">Thời gian đối tượng:</span>
                        <span className="text-slate-blue">{fmt(at)}</span>
                    </div>

                    <section>
                        <p className="text-[11px] font-bold text-slate-blue uppercase tracking-wide mb-2">Mở rộng trước/sau</p>
                        <div className="flex flex-wrap gap-1.5">
                            {PADS.map(([s, label]) => (
                                <button key={s} type="button" onClick={touch(() => setPad(s))} aria-pressed={pad === s} className={chip(pad === s)}>{label}</button>
                            ))}
                        </div>
                    </section>

                    <section>
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[11px] font-bold text-slate-blue uppercase tracking-wide">Đối tượng</p>
                            <button type="button" className="text-xs font-semibold text-action-blue hover:underline"
                                onClick={touch(() => setKinds(kinds.length ? [] : KINDS.map(([k]) => k)))}>
                                {kinds.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {KINDS.map(([k, label]) => (
                                <button key={k} type="button" onClick={touch(() => toggleKind(k))} aria-pressed={kinds.includes(k)} className={chip(kinds.includes(k))}>{label}</button>
                            ))}
                        </div>
                    </section>

                    <section>
                        <p className="text-[11px] font-bold text-slate-blue uppercase tracking-wide mb-2">Camera</p>
                        <div className="flex flex-wrap gap-1.5">
                            <button type="button" disabled={!current} onClick={touch(() => setScope('current'))} aria-pressed={scope === 'current'}
                                title={current ? undefined : 'Không xác định được camera của sự kiện này'}
                                className={`${chip(scope === 'current')} inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed`}>
                                <Video className="w-3.5 h-3.5" /> Camera hiện tại{current ? ` (${current})` : ''}
                            </button>
                            <button type="button" onClick={touch(() => setScope('all'))} aria-pressed={scope === 'all'} className={chip(scope === 'all')}>Toàn bộ camera</button>
                            <button type="button" onClick={touch(() => setScope('custom'))} aria-pressed={scope === 'custom'} className={chip(scope === 'custom')}>Tùy chỉnh</button>
                        </div>
                        {scope === 'custom' && (
                            <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-platinum-tint p-2 grid grid-cols-2 gap-1">
                                {choices.length === 0 ? (
                                    <p className="col-span-2 text-xs text-slate-400 p-2">Chưa có danh sách camera.</p>
                                ) : choices.map((c) => (
                                    <label key={c} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-cloud-mist text-xs text-midnight-indigo cursor-pointer">
                                        <input type="checkbox" checked={picked.includes(c)} onChange={touch(() => togglePick(c))} />
                                        <span className="truncate" title={c}>{c}</span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
                <div className="px-6 py-4 border-t border-platinum-tint grid grid-cols-2 gap-3">
                    <button type="button" onClick={onClose} className="h-10 rounded-xl border border-platinum-tint text-sm font-semibold text-midnight-indigo hover:bg-cloud-mist">Hủy</button>
                    <button type="button" onClick={apply} disabled={!canApply}
                        className="h-10 rounded-xl bg-action-blue hover:bg-glacier-blue text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                        <Search className="w-4 h-4" /> Áp dụng & tìm kiếm
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default RecentSearchModal;
