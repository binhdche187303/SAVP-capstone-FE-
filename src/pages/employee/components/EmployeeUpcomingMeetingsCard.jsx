import { Link } from 'react-router-dom';
import {
    Calendar, ChevronRight, Clock, MapPin, Radio, User, Video,
} from 'lucide-react';
import { CALENDAR_TYPES } from '../../../mocks/meetingCalendarMock';
import { toCalendarTypeKey } from '../../../utils/calendarType';
import { meetingTimeRange, spansDays } from '../../../utils/meetingDays';
import useAreaBase from './useAreaBase';

const TZ = 'Asia/Ho_Chi_Minh';
const hhmm = (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });

const ROLE_LABELS = {
    host: 'Chủ trì',
    organizer: 'Tổ chức',
    secretary: 'Thư ký',
    attendee: 'Tham dự',
};

const PHASE_STYLES = {
    live: {
        label: 'Đang diễn ra',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-500 ring-4 ring-emerald-100',
    },
    upcoming: {
        label: 'Sắp tới',
        badge: 'bg-sky-50 text-sky-700 border-sky-200',
        dot: 'bg-sky-500 ring-4 ring-sky-100',
    },
    done: {
        label: 'Đã kết thúc',
        badge: 'bg-slate-100 text-slate-500 border-slate-200',
        dot: 'bg-slate-300',
    },
};

export const untilText = (start, now) => {
    const mins = Math.round((new Date(start) - now) / 60000);
    if (mins <= 0) return 'Bắt đầu ngay';
    if (mins < 60) return `Còn ${mins} phút`;
    const h = Math.floor(mins / 60);
    if (h < 24) return `Còn ${h} giờ${mins % 60 ? ` ${mins % 60} phút` : ''}`;
    return `Còn ${Math.floor(h / 24)} ngày`;
};

export const phaseOf = (m, now) => {
    if (
        m.status === 'in_progress'
        || (new Date(m.startTime) <= now && new Date(m.endTime) > now && m.status !== 'completed')
    ) return 'live';
    if (m.status === 'completed' || new Date(m.endTime) <= now) return 'done';
    return 'upcoming';
};

const formatDayHeading = (k, todayKey) => {
    if (k === todayKey) return 'Hôm nay';
    const base = new Date(`${todayKey}T00:00:00+07:00`);
    const tomorrow = new Date(base.getTime() + 86400000).toLocaleDateString('en-CA', { timeZone: TZ });
    if (k === tomorrow) {
        const d = new Date(`${k}T00:00:00+07:00`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: TZ });
        return `Ngày mai · ${d}`;
    }
    const label = new Date(`${k}T00:00:00+07:00`).toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        timeZone: TZ,
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
};

const calendarMeta = (calendarType) => {
    const key = toCalendarTypeKey(calendarType);
    return CALENDAR_TYPES[key] || { label: 'Lịch họp', color: '#144e8c', chip: 'bg-blue-50 text-sky-800 border-blue-200' };
};

const MeetingRow = ({ meeting, now, onOpen }) => {
    const phase = phaseOf(meeting, now);
    const phaseUi = PHASE_STYLES[phase];
    const cal = calendarMeta(meeting.calendarType);
    const roleText = ROLE_LABELS[meeting.userRole] || null;

    return (
        <button
            type="button"
            onClick={() => onOpen(meeting.id)}
            className={`emp-meeting-row w-full text-left p-3.5 flex items-center gap-3.5 ${phase === 'done' ? 'opacity-65' : ''}`}
        >
            <span
                className="w-1 self-stretch rounded-full shrink-0"
                style={{ backgroundColor: phase === 'live' ? '#10b981' : cal.color }}
                aria-hidden="true"
            />
            <div className="w-14 shrink-0 text-center">
                <p className="text-sm font-bold emp-ink tabular-nums">{hhmm(meeting.startTime)}</p>
                <p className="text-[11px] emp-muted tabular-nums">{meeting.endTime ? hhmm(meeting.endTime) : ''}</p>
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${phaseUi.badge}`}>
                        {phase === 'live' && <Radio className="w-3 h-3 animate-pulse" />}
                        {phaseUi.label}
                    </span>
                    <span
                        className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-md border"
                        style={{
                            backgroundColor: `${cal.color}14`,
                            borderColor: `${cal.color}38`,
                            color: cal.color,
                        }}
                    >
                        {cal.label}
                    </span>
                    {roleText && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {roleText}
                        </span>
                    )}
                    {meeting.recordingEnabled && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 border border-rose-200">
                            <Video className="w-3 h-3" /> Ghi hình
                        </span>
                    )}
                </div>
                <p className="text-sm font-bold emp-ink truncate">{meeting.title}</p>
                <p className="text-xs emp-muted mt-0.5 flex items-center gap-3 flex-wrap">
                    {spansDays(meeting) && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                            <span>{meetingTimeRange(meeting.startTime, meeting.endTime)}</span>
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                        {meeting.room}
                    </span>
                    {meeting.host && (
                        <span className="inline-flex items-center gap-1 truncate">
                            <User className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                            {meeting.host}
                        </span>
                    )}
                </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
    );
};

const EmployeeUpcomingMeetingsCard = ({
    meetings,
    today,
    upcoming,
    nextMeeting,
    now,
    filter,
    onFilterChange,
    loading,
    error,
    onOpenMeeting,
}) => {
    const area = useAreaBase();
    const todayKey = dayKey(now);
    const laterCount = meetings.filter((m) => dayKey(m.startTime) > todayKey && phaseOf(m, now) !== 'done').length;

    const visibleGroups = (() => {
        let source = [];
        if (filter === 'today') {
            source = today;
        } else if (filter === 'week') {
            source = upcoming.filter((m) => dayKey(m.startTime) > todayKey);
        } else {
            // 'all': show live/upcoming today + upcoming days (exclude spotlight duplicate only if needed, keep full context clear)
            source = upcoming;
        }

        const groups = new Map();
        source.forEach((m) => {
            // Họp nhiều ngày bắt đầu từ trước vẫn thuộc nhóm "Hôm nay".
            const startDay = dayKey(m.startTime);
            const k = startDay < todayKey ? todayKey : startDay;
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k).push(m);
        });
        return [...groups.entries()];
    })();

    const spotlight = nextMeeting;
    const spotlightPhase = spotlight ? phaseOf(spotlight, now) : null;
    const spotlightCal = spotlight ? calendarMeta(spotlight.calendarType) : null;

    return (
        <section className="emp-card" aria-label="Lịch họp và cuộc họp sắp tới">
            <div className="emp-card-head flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="emp-head-badge"
                        style={{ background: 'linear-gradient(135deg, #144e8c 0%, #00aeef 100%)' }}
                    >
                        <Calendar className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="emp-card-title">Lịch họp & Cuộc họp sắp tới</h2>
                        <p className="emp-card-subtitle">Theo dõi lịch hôm nay và 7 ngày tới của bạn</p>
                    </div>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="emp-segmented" role="tablist" aria-label="Lọc lịch họp">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={filter === 'all'}
                            data-active={filter === 'all'}
                            className="emp-seg-btn"
                            onClick={() => onFilterChange('all')}
                        >
                            Tất cả ({upcoming.length})
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={filter === 'today'}
                            data-active={filter === 'today'}
                            className="emp-seg-btn"
                            onClick={() => onFilterChange('today')}
                        >
                            Hôm nay ({today.length})
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={filter === 'week'}
                            data-active={filter === 'week'}
                            className="emp-seg-btn"
                            onClick={() => onFilterChange('week')}
                        >
                            Sắp tới ({laterCount})
                        </button>
                    </div>
                    <Link
                        to={`${area}/schedule`}
                        className="text-xs font-bold emp-brand-link no-underline inline-flex items-center gap-1"
                    >
                        Xem lịch <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>

            <div className="p-[20px] space-y-5">
                {loading ? (
                    <div className="space-y-3" aria-label="Đang tải lịch họp">
                        <div className="h-28 rounded-2xl bg-slate-100 animate-pulse" />
                        <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                    </div>
                ) : error ? (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        Không thể tải danh sách lịch họp. Bạn vẫn có thể kiểm tra trực tiếp tại{' '}
                        <Link to={`${area}/schedule`} className="font-bold underline text-rose-800">Lịch cá nhân</Link>.
                    </div>
                ) : (
                    <>
                        {spotlight && (
                            <div className="emp-spotlight">
                                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="min-w-0 space-y-2">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                    spotlightPhase === 'live'
                                                        ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/40'
                                                        : 'bg-white/15 text-sky-100 border border-white/25'
                                                }`}
                                            >
                                                {spotlightPhase === 'live' ? (
                                                    <>
                                                        <span className="w-2 h-2 rounded-full bg-emerald-300 animate-ping" />
                                                        Đang diễn ra
                                                    </>
                                                ) : (
                                                    <>
                                                        <Clock className="w-3 h-3" />
                                                        Kế tiếp · {untilText(spotlight.startTime, now)}
                                                    </>
                                                )}
                                            </span>
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-white/90 border border-white/20">
                                                {spotlightCal.label}
                                            </span>
                                            {ROLE_LABELS[spotlight.userRole] && (
                                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/20 text-amber-100 border border-amber-300/30">
                                                    Vai trò: {ROLE_LABELS[spotlight.userRole]}
                                                </span>
                                            )}
                                        </div>

                                        <h3 className="text-base font-bold text-white leading-snug line-clamp-2">
                                            {spotlight.title}
                                        </h3>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sky-100/95">
                                            <span className="inline-flex items-center gap-1.5 font-medium">
                                                <Clock className="w-3.5 h-3.5 text-sky-200" />
                                                <span>
                                                    {spansDays(spotlight) ? '' : `${formatDayHeading(dayKey(spotlight.startTime), todayKey)} · `}
                                                    {meetingTimeRange(spotlight.startTime, spotlight.endTime)}
                                                </span>
                                            </span>
                                            <span className="inline-flex items-center gap-1.5 font-medium">
                                                <MapPin className="w-3.5 h-3.5 text-sky-200" />
                                                {spotlight.room}
                                            </span>
                                            {spotlight.host && (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <User className="w-3.5 h-3.5 text-sky-200" />
                                                    Chủ trì: {spotlight.host}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => onOpenMeeting(spotlight.id)}
                                        className="emp-spotlight-btn shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm border-0 cursor-pointer"
                                    >
                                        Xem chi tiết <ChevronRight className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        )}

                        {visibleGroups.length === 0 ? (
                            <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                                <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                                <p className="text-sm font-bold emp-ink">
                                    {filter === 'today'
                                        ? 'Hôm nay bạn không có cuộc họp nào'
                                        : 'Chưa có cuộc họp nào trong 7 ngày tới'}
                                </p>
                                <p className="text-xs emp-muted mt-1">
                                    {filter === 'today' && laterCount > 0
                                        ? `Bạn có ${laterCount} cuộc họp trong 7 ngày tới — chuyển sang tab "Tất cả" hoặc "Sắp tới" để xem.`
                                        : 'Các lịch họp đồng bộ từ VPĐT hoặc phòng ban sẽ hiển thị tại đây.'}
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
                                {visibleGroups.map(([k, list]) => (
                                    <div key={k} className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold uppercase tracking-wider emp-muted">
                                                {formatDayHeading(k, todayKey)}
                                            </span>
                                            <span className="text-[11px] font-semibold text-slate-500">
                                                {list.length} cuộc họp
                                            </span>
                                        </div>
                                        <div className="space-y-2">
                                            {list.map((m) => (
                                                <MeetingRow key={m.id} meeting={m} now={now} onOpen={onOpenMeeting} />
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
};

export default EmployeeUpcomingMeetingsCard;
