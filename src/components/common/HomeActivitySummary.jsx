import { useEffect, useState } from 'react';
import { CalendarClock, MapPin, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getMySchedule, getMyMeetingHistory } from '../../service/employeeServices';
import { getMyUserJourney } from '../../service/campusService';

const range = () => {
    const from = new Date();
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    const iso = value => value.toISOString();
    return { from: iso(from), to: iso(to) };
};

const listOf = value => Array.isArray(value) ? value : (value?.items || value?.data || []);
const titleOf = item => item?.title || item?.meetingTitle || 'Cuộc họp không có tiêu đề';
const timeOf = item => item?.startTime || item?.start_time || item?.scheduledStartTime;

const HomeActivitySummary = ({ role }) => {
    const [upcoming, setUpcoming] = useState([]);
    const [history, setHistory] = useState([]);
    const [journey, setJourney] = useState(null);

    useEffect(() => {
        let active = true;
        const dates = range();
        Promise.allSettled([
            getMySchedule({ ...dates, view: 'week', status: ['scheduled', 'in_progress'] }),
            getMyMeetingHistory({ page: 1, limit: 5 }),
            getMyUserJourney({ date: new Date().toISOString().slice(0, 10) }),
        ]).then(([schedule, meetingHistory, movement]) => {
            if (!active) return;
            if (schedule.status === 'fulfilled' && schedule.value?.success) {
                setUpcoming(listOf(schedule.value.data).filter(item => {
                    const time = timeOf(item);
                    return time && new Date(time) >= new Date();
                }).sort((a, b) => new Date(timeOf(a)) - new Date(timeOf(b))).slice(0, 5));
            }
            if (meetingHistory.status === 'fulfilled' && meetingHistory.value?.success) {
                setHistory(listOf(meetingHistory.value.data).slice(0, 5));
            }
            if (movement.status === 'fulfilled' && movement.value?.success) setJourney(movement.value.data);
        });
        return () => { active = false; };
    }, []);

    const base = `/${role}`;
    return (
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-4" aria-label="Tổng quan hoạt động cá nhân">
            <div className="bg-white rounded-2xl border border-platinum-tint p-5 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-midnight-indigo">Cuộc họp sắp tới</h2>
                    <CalendarClock className="w-5 h-5 text-action-blue" />
                </div>
                {upcoming.length ? upcoming.map(item => (
                    <Link key={item.id || item.meetingId} to={`${base}/meeting/${item.id || item.meetingId}`} className="block py-2 border-b border-platinum-tint last:border-0 no-underline">
                        <p className="text-sm font-semibold text-midnight-indigo truncate">{titleOf(item)}</p>
                        <p className="text-xs text-slate-blue">{timeOf(item) ? new Date(timeOf(item)).toLocaleString('vi-VN') : 'Chưa có thời gian'}</p>
                    </Link>
                )) : <p className="text-sm text-slate-blue">Chưa có cuộc họp sắp tới.</p>}
            </div>
            <div className="bg-white rounded-2xl border border-platinum-tint p-5 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-midnight-indigo">Lịch sử tham gia cuộc họp</h2>
                    <History className="w-5 h-5 text-action-blue" />
                </div>
                {history.length ? history.map(item => (
                    <Link key={item.id || item.meetingId} to={`${base}/meeting/${item.id || item.meetingId}`} className="block py-2 border-b border-platinum-tint last:border-0 no-underline">
                        <p className="text-sm font-semibold text-midnight-indigo truncate">{titleOf(item)}</p>
                        <p className="text-xs text-slate-blue">{timeOf(item) ? new Date(timeOf(item)).toLocaleDateString('vi-VN') : 'Đã tham gia'}</p>
                    </Link>
                )) : <p className="text-sm text-slate-blue">Chưa có dữ liệu lịch sử tham gia.</p>}
            </div>
            <div className="bg-white rounded-2xl border border-platinum-tint p-5 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-midnight-indigo">Lịch sử di chuyển hôm nay</h2>
                    <MapPin className="w-5 h-5 text-action-blue" />
                </div>
                <p className="text-3xl font-extrabold text-midnight-indigo">{journey?.events?.length ?? 0}</p>
                <p className="text-xs text-slate-blue mt-1">sự kiện được ghi nhận trong khuôn viên</p>
                <Link to={`${base}/user-journey`} className="inline-block mt-4 text-xs font-bold text-action-blue no-underline">Xem lịch sử di chuyển →</Link>
            </div>
        </section>
    );
};

export default HomeActivitySummary;
