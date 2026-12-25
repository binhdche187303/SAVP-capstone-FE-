import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Maximize2, Minimize2, VideoOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import HlsPlayer from '../camera/HlsPlayer';
import LoadingState from '../common/LoadingState';
import { getLiveCameras, getLiveSummary, liveCameraUrl } from '../../service/meetingLiveService';

const SUMMARY_MS = 5000;
const CAMERAS_MS = 30000;
// Họp có thể kéo dài sau giờ kết thúc: đã báo hết giờ vẫn hỏi lại, nhưng thưa hơn.
const ENDED_SKIPS = 30000 / SUMMARY_MS - 1;
const PER_PAGE = 4;
const PAGE_BUTTON = 'min-w-10 min-h-10 inline-flex items-center justify-center rounded-lg border border-platinum-tint bg-white disabled:opacity-40';
const PERSON = {
    present: { label: 'Đang có mặt', cls: 'text-emerald-700' },
    left: { label: 'Đã rời phòng', cls: 'text-amber-700' },
    not_arrived: { label: 'Chưa đến', cls: 'text-slate-blue' },
};
const ORDER = Object.keys(PERSON);

const TZ = { timeZone: 'Asia/Ho_Chi_Minh' };
const hm = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, ...TZ });
const hms = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, ...TZ });

const dm = (iso) => new Date(iso).toLocaleDateString('en-GB', TZ).slice(0, 5);
/** "08:00 đến 09:00, còn 42 phút"; tính theo giờ máy chủ vì đồng hồ máy người xem có thể sai. */
const timeText = ({ startTime, endTime, updatedAt }) => {
    const minutes = Math.max(0, Math.ceil((new Date(endTime) - new Date(updatedAt)) / 60000));
    const [days, hours, mins] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
    const left = days ? [`${days} ngày`, hours && `${hours} giờ`] : [hours && `${hours} giờ`, (mins || !hours) && `${mins} phút`];
    const at = dm(startTime) === dm(endTime) ? hm : (iso) => `${hm(iso)} ${dm(iso)}`;
    return `${at(startTime)} đến ${at(endTime)}, còn ${left.filter(Boolean).join(' ')}`;
};

/** Lý do dừng hẳn; null = lỗi tạm thời, giữ nguyên màn hình và thử lại. */
const stopReason = (code, hasWatched, details) => {
    switch (code) {
        case 'LIVE_ENDED': return details?.cancelled ? 'Cuộc họp đã bị hủy' : 'Cuộc họp đã kết thúc';
        case 'LIVE_LINK_REVOKED': return 'Link đã bị thu hồi';
        case 'LIVE_FORBIDDEN': return hasWatched ? 'Link đã bị thu hồi' : 'Bạn không có trong danh sách được xem';
        case 'LIVE_SESSION_REPLACED': return 'Link vừa được mở ở nơi khác';
        case 'LIVE_SESSION_INVALID': return 'Phiên xem đã hết hạn';
        default: return null;
    }
};

const CAMERA_ERROR = {
    HGVISION_NOT_CONFIGURED: 'Máy chủ chưa cấu hình kết nối camera.',
    HGVISION_UNAVAILABLE: 'Không kết nối được máy chủ camera. Đang thử lại…',
};

const Stat = ({ label, value, note }) => (
    <div role="group" aria-label={label} className="bg-white border border-platinum-tint rounded-xl px-[12px] py-[10px] sm:px-[16px]">
        <div className="text-xs text-slate-blue">{label}</div>
        <div className="text-xl sm:text-2xl font-bold text-midnight-indigo">{value}</div>
        {note && <div className="text-[11px] text-slate-blue">{note}</div>}
    </div>
);

const Notice = ({ children, detail, action, role = 'status' }) => (
    <div role={role} className="bg-white border border-platinum-tint rounded-2xl px-[20px] py-10 text-center text-midnight-indigo font-semibold">
        <p>{children}</p>
        {detail && <p className="mt-2 text-sm font-normal text-slate-blue">{detail}</p>}
        {action && <div className="mt-4">{action}</div>}
    </div>
);

const CameraTile = ({ camera, meetingId, getToken, onDenied, onUnauthorized, zoomed, onToggle }) => {
    const { t } = useTranslation();
    return (
        <figure className="relative rounded-xl overflow-hidden bg-slate-900">
            {camera.online ? (
                <HlsPlayer src={liveCameraUrl(meetingId, camera.deviceId)} title={camera.name} className="aspect-video w-full max-h-[85vh]" getToken={getToken} onDenied={onDenied} onUnauthorized={onUnauthorized} />
            ) : (
                <div className="aspect-video w-full flex flex-col items-center justify-center gap-2 text-white/85 text-xs">
                    <VideoOff className="w-6 h-6" aria-hidden="true" />
                    <span>Camera này đang mất kết nối</span>
                </div>
            )}
            <figcaption className="flex items-center justify-between gap-2 pl-[12px] pr-1 py-1 text-xs text-white">
                <span translate="no" className="min-w-0 break-words">{camera.name}</span>
                <button type="button" onClick={onToggle} aria-label={zoomed ? 'Thu nhỏ' : t('Phóng to {{name}}', { name: camera.name })} className="shrink-0 min-w-10 min-h-10 inline-flex items-center justify-center rounded-lg hover:bg-white/20">
                    {zoomed ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
            </figcaption>
        </figure>
    );
};

/**
 * Nội dung trang live cuộc họp, dùng chung cho người có tài khoản và người mở link bằng mật khẩu
 * (`viewerToken`). Hỏi số liệu 5 giây/lần; máy chủ báo hết hạn, bị thu hồi... thì gỡ video ngay, vì
 * trình phát còn sẵn vài đoạn trong bộ đệm. `onSessionLost(code)`: phiên của link không dùng được nữa.
 * `forbiddenAction`: nút hiện kèm khi tài khoản này không được xem.
 */
const LiveMeetingView = ({ meetingId, viewerToken = null, onSessionLost, forbiddenAction = null }) => {
    const [summary, setSummary] = useState(null);
    const [cameras, setCameras] = useState(null);
    const [cameraError, setCameraError] = useState('');
    const [stopped, setStopped] = useState('');
    const [forbidden, setForbidden] = useState(false);
    const [startsAt, setStartsAt] = useState('');
    const [offline, setOffline] = useState('');
    const [page, setPage] = useState(0);
    const [zoomedId, setZoomedId] = useState(null);
    const lost = useRef(onSessionLost);
    lost.current = onSessionLost;
    const refresh = useRef(() => {});
    const reloadCameras = useRef(() => {});

    const waiting = Boolean(startsAt);
    useEffect(() => {
        let alive = true;
        let pending = null;
        let watched = false;
        let room;
        let skips = 0;
        const ask = async () => {
            try {
                const res = await getLiveSummary(meetingId, viewerToken);
                if (!alive) return;
                if (watched && room !== res.data.roomName) reloadCameras.current(); // họp đổi phòng
                room = res.data.roomName;
                watched = true;
                setSummary(res.data);
                setStartsAt('');
                setOffline('');
                setStopped('');
            } catch (e) {
                if (!alive) return;
                const code = e?.error?.code;
                const reason = stopReason(code, watched, e?.error?.details);
                if (code === 'LIVE_ENDED') {
                    skips = ENDED_SKIPS;
                    setStopped(reason);
                } else if (reason) {
                    alive = false;
                    clearInterval(timer);
                    setStopped(reason);
                    setForbidden(code === 'LIVE_FORBIDDEN');
                    if (code.startsWith('LIVE_SESSION_')) lost.current?.(code);
                } else if (code === 'LIVE_NOT_STARTED') {
                    setStartsAt(e.error.details?.startTime || 'unknown');
                } else {
                    setOffline(e?.error?.message || 'Không kết nối được máy chủ');
                }
            }
        };
        // Đang hỏi dở thì dùng chung lượt đó, không gửi chồng.
        const load = () => {
            if (!alive) return Promise.resolve();
            pending = pending || ask().finally(() => { pending = null; });
            return pending;
        };
        setStopped('');
        setForbidden(false);
        const timer = setInterval(() => { if (skips > 0) skips -= 1; else load(); }, SUMMARY_MS);
        refresh.current = load;
        load();
        return () => { alive = false; clearInterval(timer); };
    }, [meetingId, viewerToken]);

    const paused = Boolean(stopped) || waiting;
    useEffect(() => {
        if (paused) return undefined;
        let alive = true;
        const load = async () => {
            try {
                const res = await getLiveCameras(meetingId, viewerToken);
                if (!alive) return;
                setCameras(res.data || []);
                setCameraError('');
            } catch (e) {
                if (alive) setCameraError(CAMERA_ERROR[e?.error?.code] || 'Không tải được danh sách camera. Đang thử lại…');
            }
        };
        reloadCameras.current = load;
        load();
        const timer = setInterval(load, CAMERAS_MS);
        return () => { alive = false; clearInterval(timer); };
    }, [meetingId, viewerToken, paused]);

    const getToken = useCallback(() => viewerToken, [viewerToken]);
    const onDenied = useCallback(() => refresh.current(), []);

    if (stopped) return <Notice action={forbidden ? forbiddenAction : null}>{stopped}</Notice>;
    if (waiting) return <Notice detail={startsAt !== 'unknown' ? `Bắt đầu lúc ${hm(startsAt)}` : undefined}>Chưa đến giờ họp</Notice>;
    if (!summary) {
        return offline
            ? <Notice role="alert" detail="Trang sẽ tự thử lại.">{offline}</Notice>
            : <LoadingState label="Đang mở trang trực tiếp..." />;
    }

    const list = cameras || [];
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    const current = Math.min(page, pages - 1);
    const zoomed = list.find((c) => c.deviceId === zoomedId);
    const shown = zoomed ? [zoomed] : list.slice(current * PER_PAGE, (current + 1) * PER_PAGE);
    const people = [...summary.people].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

    return (
        <div className="space-y-4">
            <header>
                <h1 translate="no" className="text-xl font-bold text-midnight-indigo">{summary.title}</h1>
                <p className="text-sm text-slate-blue flex items-start gap-1.5">
                    <Clock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                        {summary.roomName ? <span translate="no">{summary.roomName}</span> : <span>Chưa gắn phòng</span>}
                        {' · '}
                        <span>{timeText(summary)}</span>
                    </span>
                </p>
            </header>
            {/* Điện thoại, màn đứng: số liệu, camera rồi tới danh sách người; màn rộng: camera bên trái, còn lại bên phải. */}
            <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px] xl:grid-rows-[auto_1fr]">
                <aside className="space-y-2 xl:col-start-2">
                    <div className="grid grid-cols-3 xl:grid-cols-1 gap-2">
                        <Stat label="Đã đến" value={`${summary.arrived}/${summary.total}`} />
                        <Stat label="Đang có mặt" value={summary.present} />
                        <Stat label="Đã rời phòng" value={summary.left} />
                    </div>
                    <p className="text-xs text-slate-blue">Theo nhận diện khuôn mặt</p>
                    <p className="text-xs text-slate-blue" aria-live="polite">
                        {`Cập nhật lúc ${hms(summary.updatedAt)}${offline ? ', đang kết nối lại' : ''}`}
                    </p>
                </aside>
                <section aria-label="Camera phòng họp" className="space-y-3 xl:col-start-1 xl:row-start-1 xl:row-span-2">
                    {cameraError && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{cameraError}</p>}
                    {!cameras && !cameraError && <LoadingState label="Đang tải camera..." compact />}
                    {cameras && list.length === 0 && <Notice>Phòng họp này chưa có camera</Notice>}
                    <div className={`grid gap-3 ${zoomed || shown.length === 1 ? '' : 'sm:grid-cols-2'}`}>
                        {shown.map((c) => (
                            <CameraTile key={c.deviceId} camera={c} meetingId={meetingId} getToken={viewerToken ? getToken : undefined} onDenied={onDenied} onUnauthorized={onDenied}
                                zoomed={Boolean(zoomed)} onToggle={() => setZoomedId(zoomed ? null : c.deviceId)} />
                        ))}
                    </div>
                    {!zoomed && pages > 1 && (
                        <div className="flex items-center justify-center gap-3 text-xs text-slate-blue">
                            <button type="button" aria-label="Trang camera trước" disabled={current === 0} onClick={() => setPage(current - 1)} className={PAGE_BUTTON}><ChevronLeft className="w-4 h-4" /></button>
                            <span>{`Trang ${current + 1}/${pages}`}</span>
                            <button type="button" aria-label="Trang camera sau" disabled={current === pages - 1} onClick={() => setPage(current + 1)} className={PAGE_BUTTON}><ChevronRight className="w-4 h-4" /></button>
                        </div>
                    )}
                </section>
                <details open className="bg-white border border-platinum-tint rounded-xl self-start xl:col-start-2 xl:row-start-2">
                    <summary className="px-[16px] py-[12px] text-sm font-semibold text-midnight-indigo cursor-pointer">Danh sách người dự</summary>
                    <ul aria-label="Danh sách người dự" className="sm:grid sm:grid-cols-2 xl:block xl:max-h-80 xl:overflow-y-auto">
                        {people.map((p) => (
                            <li key={p.userId} className="px-[16px] py-[10px] text-sm xl:text-xs flex items-center justify-between gap-2 border-t border-platinum-tint/60">
                                <span className="min-w-0">
                                    <span translate="no" className="block break-words text-midnight-indigo">{p.fullName}</span>
                                    {p.checkInTime && <span className="block text-xs text-slate-blue">{`Đến lúc ${hm(p.checkInTime)}`}</span>}
                                </span>
                                <span className={`shrink-0 ${PERSON[p.status].cls}`}>{PERSON[p.status].label}</span>
                            </li>
                        ))}
                    </ul>
                </details>
            </div>
        </div>
    );
};

export default LiveMeetingView;
