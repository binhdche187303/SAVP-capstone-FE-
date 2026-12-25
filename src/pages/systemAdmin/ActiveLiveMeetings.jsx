import { useCallback, useEffect, useState } from 'react';
import { Radio, ScanFace, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import LoadingState from '../../components/common/LoadingState';
import PageHeading from '../../components/common/PageHeading';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import LiveShareModal from '../../components/meeting/LiveShareModal';
import { getActiveLiveMeetings } from '../../service/meetingLiveService';

const REFRESH_MS = 30000;
const hm = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
const ACTION = 'inline-flex items-center gap-1.5 px-3 min-h-10 xl:min-h-8 rounded-lg text-xs font-semibold';

/** Các cuộc họp đang diễn ra để quản trị hệ thống xem live hoặc chia sẻ link. */
const ActiveLiveMeetings = () => {
    const [meetings, setMeetings] = useState(null);
    const [error, setError] = useState('');
    const [sharingId, setSharingId] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await getActiveLiveMeetings();
            setMeetings(res.data || []);
            setError('');
        } catch (e) {
            setError(e?.error?.message || 'Không tải được danh sách cuộc họp');
        }
    }, []);
    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => clearInterval(timer);
    }, [load]);

    return (
        <div data-page-surface="wide" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <PageHeading badge="Cuộc họp" icon={<Radio />}>Cuộc họp đang diễn ra</PageHeading>
                <Link to="/system-admin/attendance-kiosks" className={`${ACTION} border border-platinum-tint bg-white text-midnight-indigo hover:bg-cloud-mist`}><ScanFace className="w-4 h-4" aria-hidden="true" /> Máy điểm danh</Link>
            </div>
            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{error}</p>}
            {!meetings && !error && <LoadingState />}
            {meetings?.length === 0 && (
                <p className="bg-white border border-platinum-tint rounded-2xl px-[20px] py-10 text-center text-sm text-slate-blue">Hiện không có cuộc họp nào đang diễn ra</p>
            )}
            {meetings?.length > 0 && (
                <div className="bg-white border border-platinum-tint rounded-2xl overflow-hidden">
                    <ResponsiveTable className="w-full text-sm">
                        <thead className="bg-cloud-mist text-xs text-slate-blue">
                            <tr>
                                {['Cuộc họp', 'Phòng', 'Thời gian', 'Chủ trì', 'Đã đến', 'Thao tác'].map((h) => <th key={h} className="px-4 py-3 text-left font-semibold">{h}</th>)}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-platinum-tint">
                            {meetings.map((m) => (
                                <tr key={m.meetingId}>
                                    <td className="px-4 py-3"><Link to={`/system-admin/meeting/${m.meetingId}`} translate="no" className="font-semibold text-midnight-indigo hover:underline">{m.title}</Link></td>
                                    <td className="px-4 py-3">{m.roomName ? <span translate="no">{m.roomName}</span> : 'Chưa gắn phòng'}</td>
                                    <td className="px-4 py-3">{`${hm(m.startTime)} đến ${hm(m.endTime)}`}</td>
                                    <td className="px-4 py-3">{m.hostName ? <span translate="no">{m.hostName}</span> : 'Chưa cung cấp'}</td>
                                    <td className="px-4 py-3">{`${m.arrived}/${m.total}`}</td>
                                    <td className="px-4 py-3">
                                        {m.hasCamera ? (
                                            <div className="flex flex-wrap gap-2">
                                                <Link to={`/system-admin/meeting/${m.meetingId}/live`} state={{ from: '/system-admin/live-meetings' }} className={`${ACTION} bg-action-blue text-white`}><Radio className="w-3.5 h-3.5" aria-hidden="true" /> Xem live</Link>
                                                <button type="button" onClick={() => setSharingId(m.meetingId)} className={`${ACTION} border border-platinum-tint text-midnight-indigo hover:bg-cloud-mist`}><Share2 className="w-3.5 h-3.5" aria-hidden="true" /> Chia sẻ link</button>
                                            </div>
                                        ) : <span className="text-xs text-slate-blue">Chưa gắn phòng có camera</span>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </ResponsiveTable>
                </div>
            )}
            {sharingId && <LiveShareModal meetingId={sharingId} canSharePassword onClose={() => setSharingId(null)} />}
        </div>
    );
};

export default ActiveLiveMeetings;
