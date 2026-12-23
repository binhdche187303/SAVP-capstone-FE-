import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import LiveMeetingView from '../../components/meeting/LiveMeetingView';

/** Trang live cho người đã đăng nhập, mở từ chi tiết cuộc họp hoặc danh sách đang diễn ra. */
const LiveMeetingPage = () => {
    const { id } = useParams();
    return (
        <div data-page-surface="wide" className="space-y-4">
            <Link to=".." relative="path" className="inline-flex items-center gap-1.5 min-h-10 text-xs font-semibold text-slate-blue hover:text-midnight-indigo">
                <ArrowLeft className="w-4 h-4" /> Chi tiết cuộc họp
            </Link>
            <LiveMeetingView meetingId={id} />
        </div>
    );
};

export default LiveMeetingPage;
