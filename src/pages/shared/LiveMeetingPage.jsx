import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import LiveMeetingActions from '../../components/meeting/LiveMeetingActions';
import LiveMeetingView from '../../components/meeting/LiveMeetingView';

/** Trang live cho người đã đăng nhập, mở từ chi tiết cuộc họp hoặc danh sách đang diễn ra. */
const LiveMeetingPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    // Trang đã bấm Xem live. Mở thẳng địa chỉ thì không có: về chi tiết cuộc họp.
    const from = useLocation().state?.from;
    const goBack = (e) => {
        if (!from || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        navigate(-1);
    };
    return (
        <div data-page-surface="wide" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
                <Link to={from || '..'} relative="path" onClick={goBack} className="inline-flex items-center gap-1.5 min-h-10 text-xs font-semibold text-slate-blue hover:text-midnight-indigo">
                    <ArrowLeft className="w-4 h-4" /> Quay lại
                </Link>
                <div className="flex"><LiveMeetingActions meetingId={id} onLivePage /></div>
            </div>
            <LiveMeetingView meetingId={id} />
        </div>
    );
};

export default LiveMeetingPage;
