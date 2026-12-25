import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Maximize, ScanFace, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import LoadingState from '../../components/common/LoadingState';
import LanguageSwitcher from '../../i18n/LanguageSwitcher';
import useFaceTrigger from '../../hooks/useFaceTrigger';
import { getKioskState, scanKioskFace } from '../../service/attendanceKioskService';

const REFRESH_MS = 15000;
const STATE_TIMEOUT_MS = 10000;
const SCAN_TIMEOUT_MS = 15000;
const RESULT_MS = 3000;
const CAMERA_RETRY_MS = 5000;
/** Chế độ nghỉ: không có họp thì tối sau 1 phút; đang họp thì sau 5 phút không ai tới gần. */
const SLEEP_FREE_MS = 60 * 1000;
const SLEEP_MEETING_MS = 5 * 60 * 1000;
/** Máy bật nhiều ngày: tải lại lúc rảnh để nhận bản giao diện mới. */
const MAX_UPTIME_MS = 12 * 3600 * 1000;
/** Có trong KEEP_ON_LOGOUT (utils/request.js): đăng xuất tài khoản không được làm mất khóa máy. */
const DEVICE_KEY = 'attendanceKiosk.deviceKey';

const FATAL = {
    KIOSK_OTHER_DEVICE: 'Link này đã dùng cho máy khác. Hãy nhờ quản trị hệ thống tạo lại link',
    KIOSK_INVALID: 'Link máy điểm danh không hợp lệ hoặc đã bị thu hồi',
};
const HINT = {
    loading: 'Đang mở camera nhận diện...',
    no_face: 'Đứng trước màn hình để điểm danh',
    too_far: 'Lại gần hơn một chút',
    hold: 'Giữ yên, nhìn thẳng',
    next: 'Mời người tiếp theo',
    error: 'Không tải được bộ nhận diện khuôn mặt. Đang thử lại…',
};
const RETRY_TEXT = 'Đứng gần hơn, nhìn thẳng. Nếu chưa đăng ký khuôn mặt, hãy báo chủ trì';
const SCAN_ERROR = {
    KIOSK_RECOGNITION_DOWN: 'Máy chủ nhận diện đang lỗi. Hãy báo chủ trì điểm danh giúp',
    KIOSK_BUSY: 'Máy quét quá nhanh. Đợi một phút',
};
const CAMERA_ERROR = {
    NotAllowedError: 'Chưa cho phép dùng camera. Bấm biểu tượng cạnh địa chỉ trang rồi cho phép camera',
    unsupported: 'Trình duyệt này không mở được camera. Hãy mở bằng Chrome và địa chỉ https',
};
const NO_CAMERA = 'Không thấy webcam. Kiểm tra dây cắm';

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const hm = (value) => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
const codeOf = (e) => e?.error?.code;

/** Khóa riêng của máy này, tạo một lần. null: trình duyệt không cho lưu. */
const readDeviceKey = () => {
    try {
        const saved = localStorage.getItem(DEVICE_KEY);
        if (saved) return saved;
        const bytes = window.crypto.getRandomValues(new Uint8Array(32));
        const key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
        localStorage.setItem(DEVICE_KEY, key);
        return key;
    } catch {
        return null;
    }
};

/** Máy chủ treo thì tự hủy, để màn hình không đứng mãi ở một trạng thái. */
const withTimeout = async (ms, run) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try { return await run(controller.signal); } finally { clearTimeout(timer); }
};

/** Webcam bật khi `on`; rút dây hay chưa có quyền thì cứ 5 giây thử lại. */
const useWebcam = (videoRef, on) => {
    const [ready, setReady] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        if (!on) return undefined;
        let stopped = false;
        let timer;
        let stream;
        const failed = (e) => {
            if (stopped) return;
            setReady(false);
            setError(CAMERA_ERROR[e?.name] || NO_CAMERA);
            timer = setTimeout(open, CAMERA_RETRY_MS);
        };
        const open = async () => {
            if (!navigator.mediaDevices?.getUserMedia) { setError(CAMERA_ERROR.unsupported); return; }
            try {
                const opened = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' } });
                if (stopped) { opened.getTracks().forEach((t) => t.stop()); return; }
                stream = opened;
                stream.getVideoTracks()[0].onended = () => { if (!stopped) { setReady(false); open(); } };
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    videoRef.current.play().catch(() => { /* trình duyệt tự phát khi có hình */ });
                }
                setError('');
                setReady(true);
            } catch (e) { failed(e); }
        };
        open();
        return () => {
            stopped = true;
            clearTimeout(timer);
            stream?.getTracks().forEach((t) => t.stop());
            setReady(false);
            setError('');
        };
    }, [on, videoRef]);
    return { ready, error };
};

/** Giữ màn sáng; trình duyệt tự nhả khóa khi trang bị ẩn nên phải xin lại lúc hiện ra. */
const useScreenOn = () => {
    useEffect(() => {
        let lock;
        const keep = async () => {
            if (document.visibilityState !== 'visible') return;
            try { lock = await navigator.wakeLock?.request('screen'); } catch { /* máy không hỗ trợ: dùng cài đặt màn hình của máy */ }
        };
        keep();
        document.addEventListener('visibilitychange', keep);
        return () => { document.removeEventListener('visibilitychange', keep); lock?.release?.().catch(() => {}); };
    }, []);
};

/** Màn quảng cáo không có phím F11: cả mở lẫn thoát đều phải có nút trên trang, ở mọi trạng thái. Trình duyệt chỉ cho mở khi có người bấm. */
const FullscreenButton = ({ className = '' }) => {
    const [on, setOn] = useState(Boolean(document.fullscreenElement));
    useEffect(() => {
        const sync = () => setOn(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', sync);
        return () => document.removeEventListener('fullscreenchange', sync);
    }, []);
    if (!document.fullscreenEnabled) return null;
    const toggle = () => (on ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' }))
        .catch(() => { /* trình duyệt từ chối: nút vẫn còn để bấm lại */ });
    return (
        <button type="button" onClick={toggle} aria-label={on ? 'Thoát toàn màn hình' : 'Toàn màn hình'} className={`inline-flex items-center justify-center min-w-12 min-h-12 rounded-xl bg-action-blue text-white ${className}`}>
            <Maximize className="w-6 h-6" aria-hidden="true" />
        </button>
    );
};

const Clock = ({ offset }) => {
    const [, tick] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => tick((n) => n + 1), 1000);
        return () => clearInterval(timer);
    }, []);
    return <span className="text-3xl font-black tabular-nums text-midnight-indigo">{hm(Date.now() + offset)}</span>;
};

/** true: màn hình đang nghỉ. `busy` hay `wakeKey` đổi, hoặc có người chạm thì sáng lại và đếm từ đầu. */
const useSleep = (busy, delay, wakeKey) => {
    const [asleep, setAsleep] = useState(false);
    const [touches, setTouches] = useState(0);
    useEffect(() => {
        // Đợi tới click: sáng ngay lúc vừa chạm thì cú chạm đó bấm luôn vào nút nằm dưới.
        const touch = () => setTouches((n) => n + 1);
        document.addEventListener('click', touch);
        return () => document.removeEventListener('click', touch);
    }, []);
    useEffect(() => {
        setAsleep(false);
        if (busy) return undefined;
        const timer = setTimeout(() => setAsleep(true), delay);
        return () => clearTimeout(timer);
    }, [busy, delay, wakeKey, touches]);
    return asleep && !busy;
};

/** Màn đen với giờ và tên phòng mờ. Mỗi phút chữ đổi chỗ để màn hình bật cả đêm không bị lưu hình. */
const SleepScreen = ({ offset, roomName, children }) => {
    const [, tick] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => tick((n) => n + 1), 1000);
        return () => clearInterval(timer);
    }, []);
    const now = Date.now() + offset;
    const minute = Math.floor(now / 60000);
    const move = `translate(${((minute * 2) % 5 - 2) * 5}vw, ${((minute * 3) % 7 - 3) * 8}vh)`;
    return (
        <button type="button" aria-label="Chạm để bật sáng màn hình" className="fixed inset-0 z-50 grid place-items-center overflow-hidden cursor-none" style={{ background: '#000', color: '#6b7280' }}>
            <span className="flex flex-col items-center gap-[8px] max-w-[70vw] text-center" style={{ transform: move }}>
                <span className="text-6xl font-black tabular-nums">{hm(now)}</span>
                {roomName && <span translate="no" className="text-2xl font-bold break-words max-w-full">{roomName}</span>}
                {children}
            </span>
        </button>
    );
};

const TONE = {
    good: ['bg-green-700', CheckCircle2],
    warn: ['bg-amber-700', AlertTriangle],
    bad: ['bg-red-700', AlertTriangle],
};

/** Lời báo sau một lượt quét. */
const useResultText = () => {
    const { t } = useTranslation();
    return (r) => {
        switch (r.outcome) {
            case 'checked_in':
                return { tone: 'good', title: t('Đã điểm danh thành công'), name: r.name, note: r.lateMinutes > 0 ? `${hm(r.at)}. ${t('Trễ {{count}} phút', { count: r.lateMinutes })}` : hm(r.at) };
            case 'already':
                return { tone: 'good', title: r.at ? t('Bạn đã điểm danh lúc {{time}}', { time: hm(r.at) }) : t('Bạn đã điểm danh'), name: r.name };
            case 'locked':
                return { tone: 'warn', title: t('Điểm danh của bạn đã được chốt'), note: t('Hãy hỏi chủ trì') };
            case 'not_invited':
                return { tone: 'warn', title: t('Bạn không có trong danh sách cuộc họp này') };
            case 'unknown':
                return { tone: 'warn', title: t('Chưa nhận ra bạn'), note: t(RETRY_TEXT) };
            default:
                return { tone: 'bad', title: t(r.message) };
        }
    };
};

const Notice = ({ role = 'status', children }) => (
    <p role={role} className="bg-white border border-platinum-tint rounded-2xl p-[20px] text-center text-lg font-semibold text-midnight-indigo">{children}</p>
);

/** Cao đúng phần nhìn thấy của màn hình, trừ lề trang; khung phóng 1,45 lần thì chia lại vì đơn vị vh không phóng theo. */
const FULL_HEIGHT = 'min-h-[calc(100vh-32px)] supports-[height:100dvh]:min-h-[calc(100dvh-32px)] portrait:min-[1000px]:!min-h-[calc((100vh-32px)/1.45)] landscape:lg:!min-h-0';
const noCheckIn = (m) => m.attendanceEnabled === false;
/** Lời ở giữa màn hình khi không có cuộc họp nào đang diễn ra. */
const idleText = (next, roomName) => {
    if (!roomName) return 'Hãy báo quản trị chọn phòng cho máy này';
    if (next.length === 0) return 'Hôm nay phòng không còn cuộc họp nào';
    return next.every(noCheckIn) ? 'Hôm nay không còn cuộc họp nào cần điểm danh' : 'Máy nhận điểm danh từ 30 phút trước giờ họp';
};

const MeetingTime = ({ m }) => <span className="tabular-nums">{`${hm(m.startTime)} đến ${hm(m.actualEndTime || m.endTime)}`}</span>;

/**
 * Màn hình của máy điểm danh đặt tại phòng họp (/kiosk/:token): lịch của phòng tự nhảy, đứng trước
 * webcam là điểm danh. Không cần đăng nhập; link chỉ chạy trên máy đầu tiên mở nó.
 */
const KioskPage = () => {
    const { token } = useParams();
    const [deviceKey] = useState(readDeviceKey);
    const auth = `${token}.${deviceKey}`;
    const [data, setData] = useState(null);
    const [offset, setOffset] = useState(0);
    const [offline, setOffline] = useState(false);
    const [fatal, setFatal] = useState(deviceKey ? '' : 'Trình duyệt đang chặn lưu dữ liệu nên không dùng làm máy điểm danh được');
    const [result, setResult] = useState(null);
    const [sending, setSending] = useState(false);
    const videoRef = useRef(null);
    const startedAt = useRef(Date.now());
    const resultText = useResultText();
    useScreenOn();

    // Chuỗi link nằm trong địa chỉ trang: không gửi kèm khi tải thư viện từ máy chủ khác.
    useEffect(() => {
        const meta = document.createElement('meta');
        meta.name = 'referrer';
        meta.content = 'no-referrer';
        document.head.appendChild(meta);
        return () => meta.remove();
    }, []);

    const failed = useCallback((e) => {
        const code = codeOf(e);
        if (FATAL[code]) setFatal(FATAL[code]);
        else setOffline(true);
    }, []);

    const load = useCallback(async () => {
        try {
            const res = await withTimeout(STATE_TIMEOUT_MS, (signal) => getKioskState(auth, signal));
            setData(res.data);
            setOffset(new Date(res.data.now).getTime() - Date.now());
            setOffline(false);
            // Tải lại làm mất toàn màn hình mà lúc đó không có ai đứng đấy bấm mở lại.
            if (!document.fullscreenElement && res.data.openMeetingIds.length === 0 && Date.now() - startedAt.current > MAX_UPTIME_MS) window.location.reload();
        } catch (e) { failed(e); }
    }, [auth, failed]);

    useEffect(() => {
        if (fatal) return undefined;
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => clearInterval(timer);
    }, [fatal, load]);

    useEffect(() => {
        if (!result) return undefined;
        const timer = setTimeout(() => setResult(null), RESULT_MS);
        return () => clearTimeout(timer);
    }, [result]);

    const open = (data?.openMeetingIds || []).map((id) => data.meetings.find((m) => m.id === id)).filter(Boolean);
    const [current] = open;
    const now = Date.now() + offset;
    const rest = (data?.meetings || []).filter((m) => m !== current && m.status !== 'completed' && new Date(m.actualEndTime || m.endTime).getTime() > now);
    // Đang họp mà máy không quét (VPĐT không gửi danh sách người dự) thì phải nói rõ, không xếp vào lịch sắp tới.
    const ongoing = rest.filter((m) => new Date(m.startTime).getTime() <= now);
    const next = rest.filter((m) => !ongoing.includes(m));
    const camera = useWebcam(videoRef, !fatal && Boolean(current));

    /** true: đã xong người này. Chưa nhận ra hay máy chủ lỗi thì đợi hết lời báo rồi cho quét lại. */
    const onFace = async (photo) => {
        setSending(true);
        let retry = false;
        try {
            const res = await withTimeout(SCAN_TIMEOUT_MS, (signal) => scanKioskFace(auth, photo, signal));
            if (res.data.outcome !== 'no_meeting') setResult(res.data);
            if (['checked_in', 'no_meeting'].includes(res.data.outcome)) load();
            if (res.data.outcome === 'no_meeting') return false;
            retry = res.data.outcome === 'unknown';
        } catch (e) {
            const message = SCAN_ERROR[codeOf(e)];
            if (!message) { failed(e); return false; }
            setResult({ outcome: 'error', message });
            retry = true;
        } finally {
            setSending(false);
        }
        if (retry) await wait(RESULT_MS);
        return !retry;
    };
    const { hint } = useFaceTrigger({ videoRef, active: camera.ready && !offline && !fatal, onFace });
    // Người ngồi họp ở xa (too_far) không tính là có người tới máy. Đang lỗi thì luôn sáng để thấy lời báo.
    const nobody = camera.ready && ['no_face', 'too_far'].includes(hint) && !sending && !result;
    const asleep = useSleep(!data || offline || Boolean(current && !nobody), current ? SLEEP_MEETING_MS : SLEEP_FREE_MS, current?.id);

    if (fatal) return <main className="min-h-screen bg-cloud-mist p-[24px] grid place-items-center"><FullscreenButton className="fixed top-[16px] right-[16px]" /><Notice role="alert">{fatal}</Notice></main>;
    if (!data) return <main className="min-h-screen bg-cloud-mist p-[24px] grid place-items-center"><FullscreenButton className="fixed top-[16px] right-[16px]" />{offline ? <Notice>Mất kết nối, đang thử lại</Notice> : <LoadingState label="Đang mở máy điểm danh..." />}</main>;

    const text = result && resultText(result);
    const [toneClass, ToneIcon] = TONE[text?.tone] || TONE.good;
    return (
        <main className="min-h-screen bg-cloud-mist p-[16px] landscape:lg:p-[24px]">
            {/* Phủ lên trên, không gỡ phần dưới: webcam phải chạy tiếp để thấy người tới. */}
            {asleep && (
                <SleepScreen offset={offset} roomName={data.roomName}>
                    {current && <span className="text-xl">{HINT.no_face}</span>}
                    {!current && next.length > 0 && <span className="text-xl"><span>Cuộc họp tiếp theo</span> <span className="tabular-nums">{hm(next[0].startTime)}</span></span>}
                </SleepScreen>
            )}
            {/* Màn đứng rộng từ 1000px: Chrome đang bật "Trang web cho máy tính" nên applyKioskViewport không có tác dụng.
                Màn đứng cao đúng một màn hình: khung camera co theo chỗ còn lại, lịch bên dưới không bị khuất. */}
            <div className={`${FULL_HEIGHT} max-w-[720px] landscape:lg:max-w-7xl portrait:min-[1000px]:[zoom:1.45] mx-auto flex flex-col gap-[16px]`}>
                <header className="flex flex-wrap items-center justify-between gap-[12px]">
                    <h1 className="min-w-0 text-2xl font-black text-midnight-indigo break-words">{data.roomName ? <span translate="no">{data.roomName}</span> : 'Máy chưa được gắn phòng'}</h1>
                    <div className="shrink-0 flex items-center gap-[12px]">
                        <Clock offset={offset} />
                        <FullscreenButton />
                        <LanguageSwitcher className="[&_button]:min-w-10 [&_button]:min-h-10" />
                    </div>
                </header>
                {offline && <p role="status" className="flex items-center justify-center gap-2 rounded-xl bg-amber-100 text-amber-900 font-semibold p-[12px]"><WifiOff className="w-5 h-5" aria-hidden="true" /> <span>Mất kết nối, đang thử lại</span></p>}

                {/* Không quét thì chỉ có một cột chữ: để giữa màn hình ngang, không dồn sang trái. */}
                <div className={current ? 'flex-1 flex flex-col gap-[16px] landscape:lg:grid landscape:lg:grid-cols-2 landscape:lg:items-start' : 'w-full max-w-[720px] mx-auto'}>
                    {current && (
                        <section aria-label="Điểm danh" className="relative w-full flex-1 min-h-[200px] max-h-[min(720px,calc(100vw-32px))] landscape:lg:aspect-square landscape:lg:max-h-[calc(100vh-120px)] rounded-2xl overflow-hidden bg-midnight-indigo">
                            <video ref={videoRef} muted playsInline autoPlay className="absolute inset-0 w-full h-full object-cover -scale-x-100" />
                            {camera.error && <p role="alert" className="absolute inset-0 grid place-items-center p-[32px] text-center text-white text-xl font-semibold">{camera.error}</p>}
                            <div role="status" aria-live="assertive">
                                {text ? (
                                    <div className={`absolute inset-0 max-[480px]:fixed max-[480px]:z-10 ${toneClass} text-white flex flex-col items-center justify-center gap-[12px] p-[32px] text-center`}>
                                        <ToneIcon className="w-24 h-24" aria-hidden="true" />
                                        <p translate="no" className="text-3xl font-black [text-wrap:balance]">{text.title}</p>
                                        {text.name && <p translate="no" className="text-4xl font-black break-words max-w-full">{text.name}</p>}
                                        {text.note && <p translate="no" className="text-xl font-semibold [text-wrap:balance]">{text.note}</p>}
                                    </div>
                                ) : !camera.error && !offline && (
                                    <p className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-2xl font-bold text-center p-[16px]">{sending ? 'Đang nhận diện...' : HINT[hint]}</p>
                                )}
                            </div>
                        </section>
                    )}

                    <div className="shrink-0 flex flex-col gap-[16px]">
                        {current ? (
                            <section className="bg-white border border-platinum-tint rounded-2xl p-[20px] flex items-start gap-[16px]">
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-slate-blue">Đang nhận điểm danh</p>
                                    <h2 translate="no" className="text-2xl max-[480px]:text-xl font-black text-midnight-indigo break-words line-clamp-4">{current.title}</h2>
                                    <p className="text-lg text-midnight-indigo"><MeetingTime m={current} /></p>
                                    {current.hostName && <p className="text-base text-slate-blue"><span>Chủ trì</span>: <span translate="no">{current.hostName}</span></p>}
                                </div>
                                <div className="shrink-0 text-center">
                                    <p className="text-3xl font-black tabular-nums text-action-blue">{`${current.arrived}/${current.total}`}</p>
                                    <p className="text-sm text-slate-blue">Đã đến</p>
                                </div>
                            </section>
                        ) : ongoing.length === 0 && (
                            <section className="bg-white border border-platinum-tint rounded-2xl px-[20px] py-[48px] text-center">
                                <ScanFace className="w-16 h-16 mx-auto text-slate-blue" aria-hidden="true" />
                                <p className="mt-3 text-lg font-semibold text-midnight-indigo">{idleText(next, data.roomName)}</p>
                            </section>
                        )}
                        {ongoing.map((m) => (
                            <section key={m.id} className="bg-white border border-platinum-tint rounded-2xl p-[20px]">
                                <p className="text-sm font-semibold text-slate-blue">Đang họp</p>
                                <h2 translate="no" className="text-2xl font-black text-midnight-indigo break-words">{m.title}</h2>
                                <p className="text-lg text-midnight-indigo"><MeetingTime m={m} /></p>
                                {noCheckIn(m) && <p className="mt-[12px] rounded-xl bg-amber-100 text-amber-900 text-base font-semibold p-[12px]">{m.total > 0 ? 'Cuộc họp này không bật điểm danh' : 'Cuộc họp này không điểm danh vì chưa có danh sách người dự'}</p>}
                            </section>
                        ))}
                        {/* Máy đặt ngoài cửa phòng: chỉ báo giờ cuộc gần nhất, không ghi tên để người đi ngang không biết nội dung họp. */}
                        {next.length > 0 && (
                            <section className="bg-white border border-platinum-tint rounded-2xl px-[20px] py-[14px] flex flex-wrap items-center justify-between gap-x-[12px]">
                                <p className="text-base font-semibold text-slate-blue">Cuộc họp tiếp theo</p>
                                <p className="text-lg font-bold text-midnight-indigo"><MeetingTime m={next[0]} /></p>
                                {noCheckIn(next[0]) && <p className="w-full text-base font-semibold text-amber-800">Không điểm danh</p>}
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </main>
    );
};

export default KioskPage;
