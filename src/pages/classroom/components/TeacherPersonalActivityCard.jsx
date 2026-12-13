import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Building2, Calendar, CalendarClock, Car, ChevronRight, Clock, DoorOpen, History,
    LogIn, LogOut, MapPin, Navigation,
} from 'lucide-react';
import { getMySchedule, getMyMeetingHistory } from '../../../service/employeeServices';
import { getMyUserJourney } from '../../../service/campusService';
import { buildJourneyRows, dirOf, typeOf } from '../../shared/journeyRows';

const TZ = 'Asia/Ho_Chi_Minh';
const hhmm = (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
const shortDate = (d) => new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: TZ });
const listOf = (value) => (Array.isArray(value) ? value : (value?.items || value?.data || []));
const titleOf = (item) => item?.title || item?.meetingTitle || 'Cuộc họp không có tiêu đề';
const timeOf = (item) => item?.startTime || item?.start_time || item?.scheduledStartTime;

const formatDuration = (ms) => {
    if (!ms || ms <= 0) return null;
    const totalMin = Math.round(ms / 60000);
    if (totalMin < 60) return `${totalMin} phút`;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
};

const journeyMeta = (event) => {
    const type = typeOf(event);
    const dir = dirOf(event);
    if (type === 'gate') {
        const isEnter = dir === 'enter';
        return {
            label: isEnter ? 'Vào cổng' : 'Ra cổng',
            badge: isEnter ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-orange-50 text-orange-700 border-orange-200',
            place: event.zoneName || (isEnter ? 'Cổng vào' : 'Cổng ra'),
            Icon: isEnter ? LogIn : LogOut,
        };
    }
    if (type === 'meeting') {
        return {
            label: 'Phòng họp',
            badge: 'bg-sky-50 text-sky-800 border-sky-200',
            place: event.roomName || 'Phòng họp',
            Icon: DoorOpen,
        };
    }
    return {
        label: 'Khu vực',
        badge: 'bg-violet-50 text-violet-700 border-violet-200',
        place: event.zoneName || event.deviceName || 'Khu vực khuôn viên',
        Icon: Building2,
    };
};

const TeacherPersonalActivityCard = () => {
    const [tab, setTab] = useState('journey'); // Ưu tiên hoạt động hằng ngày, cuộc họp là nội dung bổ sung.
    const [upcoming, setUpcoming] = useState([]);
    const [history, setHistory] = useState([]);
    const [journeyRows, setJourneyRows] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const from = new Date();
        const to = new Date(from);
        to.setDate(to.getDate() + 7);
        const todayStr = dayKey(from);

        Promise.allSettled([
            getMySchedule({ from: from.toISOString(), to: to.toISOString(), view: 'week', status: ['scheduled', 'in_progress'] }, { skipToast: true }),
            getMyMeetingHistory({ page: 1, limit: 5 }, { skipToast: true }),
            getMyUserJourney({ date: todayStr }, { skipToast: true }),
        ]).then(([schedule, meetingHistory, movement]) => {
            if (!active) return;
            if (schedule.status === 'fulfilled' && schedule.value?.success) {
                setUpcoming(
                    listOf(schedule.value.data)
                        .filter((item) => {
                            const t = timeOf(item);
                            return t && new Date(t) >= new Date();
                        })
                        .sort((a, b) => new Date(timeOf(a)) - new Date(timeOf(b)))
                        .slice(0, 5),
                );
            }
            if (meetingHistory.status === 'fulfilled' && meetingHistory.value?.success) {
                setHistory(listOf(meetingHistory.value.data).slice(0, 5));
            }
            if (movement.status === 'fulfilled' && movement.value?.success) {
                setJourneyRows(buildJourneyRows(movement.value.data?.events || []));
            }
            setLoading(false);
        });

        return () => { active = false; };
    }, []);

    const latestJourney = useMemo(() => [...journeyRows].reverse().slice(0, 5), [journeyRows]);

    const footerLink = tab === 'journey'
        ? { to: '/teacher/user-journey', label: 'Xem lịch sử di chuyển' }
        : tab === 'history'
            ? { to: '/teacher/my-schedule?tab=attendance', label: 'Xem lịch sử tham dự' }
            : { to: '/teacher/my-schedule', label: 'Xem lịch cá nhân' };

    return (
        <section className="tch-card" aria-label="Hoạt động cá nhân và di chuyển">
            <div className="tch-card-head space-y-3">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                        <span
                            className="tch-head-badge"
                            style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' }}
                        >
                            <CalendarClock className="w-4 h-4" />
                        </span>
                        <div>
                            <h2 className="tch-card-title">Hoạt động cá nhân</h2>
                            <p className="tch-card-subtitle">Di chuyển hôm nay và lịch họp liên quan</p>
                        </div>
                    </div>
                </div>

                {(upcoming.length > 0 || history.length > 0) && <div className="tch-segmented w-full flex" role="tablist" aria-label="Hoạt động cá nhân giảng viên">
                    {upcoming.length > 0 && <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'upcoming'}
                        data-active={tab === 'upcoming'}
                        className="tch-seg-btn text-center flex-1 min-w-0"
                        onClick={() => setTab('upcoming')}
                    >
                        Họp sắp tới ({upcoming.length})
                    </button>}
                    {history.length > 0 && <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'history'}
                        data-active={tab === 'history'}
                        className="tch-seg-btn text-center flex-1 min-w-0"
                        onClick={() => setTab('history')}
                    >
                        Đã tham gia ({history.length})
                    </button>}
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'journey'}
                        data-active={tab === 'journey'}
                        className="tch-seg-btn text-center flex-1 min-w-0"
                        onClick={() => setTab('journey')}
                    >
                        Di chuyển ({journeyRows.length})
                    </button>
                </div>}
            </div>

            <div className="p-5 space-y-3">
                {!loading && upcoming.length > 0 && tab === 'journey' && <button type="button"
                    onClick={() => setTab('upcoming')}
                    className="w-full rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-left text-xs font-semibold text-action-blue">
                    {upcoming.length} cuộc họp sắp tới · Xem lịch họp
                </button>}
                {loading ? (
                    <div className="space-y-2.5">
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                    </div>
                ) : tab === 'upcoming' ? (
                    upcoming.length === 0 ? (
                        <div className="py-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70">
                            <Calendar className="w-6 h-6 text-indigo-400 mx-auto mb-1.5" />
                            <p className="text-xs font-semibold tch-muted">Chưa có cuộc họp sắp tới trong 7 ngày.</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto pr-1">
                            {upcoming.map((item) => {
                                const id = item.id || item.meetingId;
                                const t = timeOf(item);
                                const room = item.room?.roomName || item.room?.name || 'Phòng trực tuyến';
                                return (
                                    <Link
                                        key={id}
                                        to={`/teacher/meeting/${id}`}
                                        className="no-underline flex items-center justify-between gap-3 py-2.5 px-2 rounded-xl hover:bg-slate-50 transition-colors"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold tch-ink truncate">{titleOf(item)}</p>
                                            <p className="text-xs tch-muted mt-0.5 flex items-center gap-2.5 truncate">
                                                {t && (
                                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                                        <Clock className="w-3 h-3 text-slate-400" />
                                                        {shortDate(t)} · {hhmm(t)}
                                                    </span>
                                                )}
                                                <span className="inline-flex items-center gap-1 truncate">
                                                    <MapPin className="w-3 h-3 text-slate-400" />
                                                    {room}
                                                </span>
                                            </p>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                                    </Link>
                                );
                            })}
                        </div>
                    )
                ) : tab === 'history' ? (
                    history.length === 0 ? (
                        <div className="py-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70">
                            <History className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                            <p className="text-xs font-semibold tch-muted">Chưa có dữ liệu lịch sử tham gia cuộc họp.</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto pr-1">
                            {history.map((item) => {
                                const id = item.id || item.meetingId;
                                const t = timeOf(item);
                                const room = item.room?.roomName || item.room?.name || item.roomName || 'Phòng trực tuyến';
                                return (
                                    <Link
                                        key={id}
                                        to={`/teacher/meeting/${id}`}
                                        className="no-underline flex items-center justify-between gap-3 py-2.5 px-2 rounded-xl hover:bg-slate-50 transition-colors"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold tch-ink truncate">{titleOf(item)}</p>
                                            <p className="text-xs tch-muted mt-0.5 flex items-center gap-2.5 truncate">
                                                {t && <span>{shortDate(t)} · {hhmm(t)}</span>}
                                                <span className="truncate">{room}</span>
                                            </p>
                                        </div>
                                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold shrink-0">
                                            Đã tham gia
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    )
                ) : latestJourney.length === 0 ? (
                    <div className="py-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70">
                        <Navigation className="w-6 h-6 text-orange-400 mx-auto mb-1.5" />
                        <p className="text-xs font-semibold tch-muted">Hôm nay chưa ghi nhận di chuyển trong khuôn viên.</p>
                    </div>
                ) : (
                    <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                        {latestJourney.map((ev, idx) => {
                            const meta = journeyMeta(ev);
                            const EvIcon = meta.Icon;
                            const dur = formatDuration(ev.durationMs);
                            return (
                                <div key={`${typeOf(ev)}-${ev.time}-${idx}`} className="rounded-xl border border-slate-200/80 bg-white px-3 py-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.badge}`}>
                                            <EvIcon className="w-3 h-3" /> {meta.label}
                                        </span>
                                        <span className="text-[11px] font-semibold tch-muted tabular-nums">
                                            {hhmm(ev.time)}{ev.endTime ? ` → ${hhmm(ev.endTime)}` : ''}
                                        </span>
                                    </div>
                                    <div className="mt-1 flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold tch-ink truncate">{meta.place}</span>
                                        {ev.plateNumber && (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold tch-body bg-slate-100 px-1.5 py-0.5 rounded">
                                                <Car className="w-3 h-3" /> {ev.plateNumber}
                                            </span>
                                        )}
                                        {dur && <span className="text-[11px] tch-muted shrink-0">{dur}</span>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                    <Link to={footerLink.to} className="text-xs font-bold tch-brand-link no-underline inline-flex items-center gap-0.5">
                        {footerLink.label} <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>
        </section>
    );
};

export default TeacherPersonalActivityCard;
