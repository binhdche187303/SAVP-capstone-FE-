import { useEffect, useState } from 'react';
import { Eye, Radio, Share2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getLiveAccess } from '../../service/meetingLiveService';
import LiveShareModal from './LiveShareModal';

const BUTTON = 'flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap min-h-10 sm:min-h-0 transition-all';
const REFRESH_MS = 30000;

const disabledReason = ({ state, hasCamera, cancelled }) => {
    if (state === 'ended') return cancelled ? 'Cuộc họp đã bị hủy' : 'Cuộc họp đã kết thúc';
    if (!hasCamera) return 'Cuộc họp chưa gắn phòng có camera';
    if (state === 'upcoming') return 'Chưa đến giờ họp';
    return '';
};

/**
 * Nút Xem live / Chia sẻ link của cuộc họp. Máy chủ quyết định ai được thấy nút nào.
 * `onLivePage`: đang ở chính trang live nên không cần nút Xem live.
 */
const LiveMeetingActions = ({ meetingId, onLivePage = false }) => {
    const { pathname } = useLocation();
    const [access, setAccess] = useState(null);
    const [sharing, setSharing] = useState(false);

    useEffect(() => {
        let alive = true;
        const load = () => getLiveAccess(meetingId)
            .then((res) => { if (alive) setAccess(res.data); })
            .catch(() => { /* không đọc được quyền: không hiện nút, trang chi tiết vẫn dùng bình thường */ });
        load();
        // Để nút tự bật khi tới giờ họp mà không phải tải lại trang.
        const timer = setInterval(load, REFRESH_MS);
        return () => { alive = false; clearInterval(timer); };
    }, [meetingId]);

    if (!access?.canView) return null;
    const area = pathname.split('/')[1];
    const reason = disabledReason(access);
    return (
        <>
            {!onLivePage && (reason ? (
                <span className="flex-1 sm:flex-none inline-flex flex-col items-center gap-0.5">
                    <button type="button" disabled className={`${BUTTON} w-full bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed`}>
                        <Radio className="w-4 h-4" aria-hidden="true" /> Xem live
                    </button>
                    <span className="text-[11px] text-slate-blue">{reason}</span>
                </span>
            ) : (
                <Link to={`/${area}/meeting/${meetingId}/live`} state={{ from: pathname }} className={`${BUTTON} self-start bg-action-blue text-white hover:opacity-90`}>
                    <Radio className="w-4 h-4" aria-hidden="true" /> Xem live
                </Link>
            ))}
            {access.canShareAccount && access.state !== 'ended' && (
                <button type="button" onClick={() => setSharing(true)} className={`${BUTTON} self-start border border-platinum-tint bg-white text-midnight-indigo hover:bg-cloud-mist`}>
                    <Share2 className="w-4 h-4" aria-hidden="true" /> Chia sẻ link
                </button>
            )}
            {access.canShareAccount && access.state === 'ended' && (
                <button type="button" onClick={() => setSharing(true)} className={`${BUTTON} self-start border border-platinum-tint bg-white text-midnight-indigo hover:bg-cloud-mist`}>
                    <Eye className="w-4 h-4" aria-hidden="true" /> Ai đã xem
                </button>
            )}
            {sharing && <LiveShareModal readOnly={access.state === 'ended'} meetingId={meetingId} canSharePassword={access.canSharePassword} onClose={() => setSharing(false)} />}
        </>
    );
};

export default LiveMeetingActions;
