import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import LoadingState from '../../components/common/LoadingState';
import LanguageSwitcher from '../../i18n/LanguageSwitcher';
import LiveMeetingView from '../../components/meeting/LiveMeetingView';
import { logout } from '../../service/authService';
import { getLiveLink, unlockLiveLink } from '../../service/meetingLiveService';
import { rememberLiveLink } from '../../utils/authSession';
import { getAccessToken } from '../../utils/request';

const RECHECK_MS = 30000;
const MESSAGE = {
    LIVE_LINK_INVALID: 'Link không hợp lệ hoặc đã hết hạn',
    LIVE_LINK_REVOKED: 'Link không hợp lệ hoặc đã hết hạn',
    LIVE_ENDED: 'Cuộc họp đã kết thúc',
    LIVE_UNLOCK_WRONG: 'Mật khẩu không đúng',
    LIVE_UNLOCK_BLOCKED: 'Nhập sai quá nhiều lần. Thử lại sau 15 phút',
    LIVE_SESSION_REPLACED: 'Link vừa được mở ở nơi khác. Nhập lại mật khẩu để xem ở đây',
    LIVE_SESSION_INVALID: 'Phiên xem đã hết hạn. Nhập lại mật khẩu để xem tiếp',
};
const FINAL = ['LIVE_LINK_INVALID', 'LIVE_LINK_REVOKED'];
const OFFLINE_TEXT = 'Không kết nối được máy chủ. Đang thử lại…';
const messageOf = ({ error } = {}) => (error?.details?.cancelled && 'Cuộc họp đã bị hủy') || MESSAGE[error?.code] || 'Không kết nối được máy chủ. Thử lại sau';
// Mật khẩu chỉ gồm chữ không dấu, số và một dấu gạch: dán từ Zalo/Word hay bị đổi dấu gạch, dính khoảng trắng.
const cleanPassword = (v) => v.normalize('NFKC').replace(/\p{Pd}/gu, '-').replace(/[\s\p{Cf}]/gu, '');
const isTyped = (v) => /^[\x21-\x7e]+$/.test(v);

const startText = (iso) => {
    const d = new Date(iso);
    const tz = { timeZone: 'Asia/Ho_Chi_Minh' };
    return `Bắt đầu lúc ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, ...tz })}, ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', ...tz })}`;
};

// Phiên xem chỉ sống trong tab này (sessionStorage), tách riêng theo từng link.
const storageKey = (token) => `liveView:${token}`;
const readViewer = (token) => { try { return sessionStorage.getItem(storageKey(token)); } catch { return null; } };
const writeViewer = (token, value) => {
    try {
        if (value) sessionStorage.setItem(storageKey(token), value);
        else sessionStorage.removeItem(storageKey(token));
    } catch { /* chế độ riêng tư: chỉ giữ trong bộ nhớ */ }
};

const Card = ({ children }) => (
    <div className="max-w-md mx-auto mt-6 bg-white border border-platinum-tint rounded-2xl px-[20px] py-6 space-y-4 text-center">{children}</div>
);

const PasswordForm = ({ token, title, notice, onUnlocked }) => {
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(notice);
    const submit = async (e) => {
        e.preventDefault();
        const value = cleanPassword(password);
        if (!value || busy) return;
        if (!isTyped(value)) { setError('Mật khẩu không có chữ có dấu. Tắt bộ gõ tiếng Việt rồi nhập lại'); return; }
        setBusy(true);
        setError('');
        try {
            const res = await unlockLiveLink(token, value);
            onUnlocked(res.data.viewerToken);
        } catch (err) {
            setError(messageOf(err));
            setBusy(false);
        }
    };
    return (
        <Card>
            <h1 translate="no" className="text-lg font-bold text-midnight-indigo">{title}</h1>
            <form onSubmit={submit} className="space-y-3 text-left">
                <label htmlFor="live-password" className="block text-sm font-semibold text-midnight-indigo">Mật khẩu</label>
                <input id="live-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    className="w-full h-11 px-3 border border-platinum-tint rounded-xl text-base font-mono focus:outline-none focus:border-action-blue" />
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                <button type="submit" disabled={busy || !cleanPassword(password)} className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-action-blue text-white text-sm font-bold disabled:opacity-50">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}Xem live
                </button>
            </form>
        </Card>
    );
};

/** Trang mở từ link chia sẻ `/live/<chuỗi>`: đăng nhập hoặc nhập mật khẩu, rồi xem. */
const LiveLinkPage = () => {
    const { token } = useParams();
    const navigate = useNavigate();
    const [link, setLink] = useState(null);
    const [error, setError] = useState('');
    const [offline, setOffline] = useState(false);
    const [viewerToken, setViewerToken] = useState(() => readViewer(token));
    const [notice, setNotice] = useState('');

    // Địa chỉ trang chứa chuỗi link: không để trình duyệt gửi kèm khi tải tài nguyên ngoài.
    useEffect(() => {
        const meta = document.createElement('meta');
        meta.name = 'referrer';
        meta.content = 'no-referrer';
        document.head.appendChild(meta);
        return () => meta.remove();
    }, []);

    // Chưa tới giờ thì chờ; đã hết giờ cũng hỏi lại vì cuộc họp có thể được kéo dài.
    const waiting = link?.state !== 'live';
    const hasError = Boolean(error);
    useEffect(() => {
        if (!waiting || hasError) return undefined;
        let alive = true;
        const load = async () => {
            try {
                const res = await getLiveLink(token);
                if (!alive) return;
                setLink(res.data);
                setOffline(false);
            } catch (e) {
                if (!alive) return;
                if (FINAL.includes(e?.error?.code)) setError(messageOf(e));
                else setOffline(true);
            }
        };
        if (!link) load();
        const timer = setInterval(load, RECHECK_MS);
        return () => { alive = false; clearInterval(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- link chỉ quyết định có gọi ngay lần đầu
    }, [token, waiting, hasError]);

    const isAccount = link?.kind === 'account';
    useEffect(() => {
        if (!isAccount) return undefined;
        const remember = () => rememberLiveLink(token);
        window.addEventListener('auth-expired', remember);
        return () => window.removeEventListener('auth-expired', remember);
    }, [isAccount, token]);

    const unlocked = (value) => { writeViewer(token, value); setNotice(''); setViewerToken(value); };
    const sessionLost = useCallback((code) => {
        writeViewer(token, null);
        setNotice(messageOf({ error: { code } }));
        setViewerToken(null);
    }, [token]);

    const switchAccount = async () => {
        try { await logout(); } catch { /* mất mạng: phiên trên máy này vẫn đã được xóa */ }
        rememberLiveLink(token);
        navigate('/login', { replace: true });
    };

    let content;
    if (error) content = <Card><p role="alert" className="font-semibold text-midnight-indigo">{error}</p></Card>;
    else if (!link && offline) content = <Card><p role="status" className="font-semibold text-midnight-indigo">{OFFLINE_TEXT}</p></Card>;
    else if (!link) content = <LoadingState label="Đang mở link..." />;
    else if (link.state === 'ended') content = <Card><p className="font-semibold text-midnight-indigo">{link.cancelled ? 'Cuộc họp đã bị hủy' : 'Cuộc họp đã kết thúc'}</p></Card>;
    else if (link.state === 'upcoming') {
        content = (
            <Card>
                <h1 translate="no" className="text-lg font-bold text-midnight-indigo">{link.meetingTitle}</h1>
                <p className="text-sm text-slate-blue">{startText(link.startTime)}</p>
                <p className="text-xs text-slate-blue">{offline ? OFFLINE_TEXT : 'Trang sẽ tự mở khi cuộc họp bắt đầu.'}</p>
            </Card>
        );
    } else if (isAccount) {
        if (!getAccessToken()) {
            rememberLiveLink(token);
            return <Navigate to="/login" replace />;
        }
        const forbiddenAction = (
            <button type="button" onClick={switchAccount} className="min-h-10 px-[16px] rounded-xl bg-action-blue text-white text-sm font-bold">Đăng nhập tài khoản khác</button>
        );
        content = <LiveMeetingView meetingId={link.meetingId} forbiddenAction={forbiddenAction} />;
    } else if (viewerToken) {
        content = <LiveMeetingView meetingId={link.meetingId} viewerToken={viewerToken} onSessionLost={sessionLost} />;
    } else {
        content = <PasswordForm token={token} title={link.meetingTitle} notice={notice} onUnlocked={unlocked} />;
    }
    return (
        <main className="min-h-screen bg-cloud-mist px-[16px] py-2 md:px-[32px]">
            <div className="max-w-7xl mx-auto">
                <div className="flex justify-end"><LanguageSwitcher className="[&_button]:min-w-10 [&_button]:min-h-10" /></div>
                {content}
            </div>
        </main>
    );
};

export default LiveLinkPage;
