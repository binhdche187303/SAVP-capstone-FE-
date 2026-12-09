import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    BookOpen, CalendarDays, ChevronRight, Clock, MapPin, Radio, User,
} from 'lucide-react';

const SUBJECT_ACCENTS = ['#144e8c', '#0d9488', '#7c3aed', '#d97706', '#0284c7', '#e11d48'];

const accentFor = (code) => {
    const str = String(code || 'SUB');
    let sum = 0;
    for (let i = 0; i < str.length; i += 1) sum += str.charCodeAt(i);
    return SUBJECT_ACCENTS[sum % SUBJECT_ACCENTS.length];
};

const toMinutes = (hhmm) => {
    const match = String(hhmm || '').match(/(\d{1,2}):(\d{2})/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

const formatDayHeading = (dateKey, todayKey) => {
    if (dateKey === todayKey) return 'Hôm nay';
    const base = new Date(`${todayKey}T00:00:00`);
    const tomorrow = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
    const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const short = new Date(`${dateKey}T00:00:00`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    if (dateKey === tomorrowKey) return `Ngày mai · ${short}`;
    const full = new Date(`${dateKey}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });
    return full.charAt(0).toUpperCase() + full.slice(1);
};

const sessionStatusOf = (session, todayKey, nowMinutes) => {
    if (session.date > todayKey) return 'upcoming';
    if (session.date < todayKey) return 'done';
    const s = toMinutes(session.startTime);
    const e = toMinutes(session.endTime);
    if (s != null && e != null) {
        if (nowMinutes >= s && nowMinutes < e) return 'live';
        if (nowMinutes >= e) return 'done';
    }
    return 'upcoming';
};

const StudentScheduleCard = ({ sessions, todayKey, upcomingDays = 14, loading }) => {
    const [filter, setFilter] = useState('all'); // 'all' | 'today'

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const todaySessions = useMemo(
        () => sessions.filter((s) => s.date === todayKey),
        [sessions, todayKey],
    );

    const nextSession = useMemo(() => {
        const liveOrUpcoming = sessions.find((s) => {
            const st = sessionStatusOf(s, todayKey, nowMinutes);
            return st === 'live' || st === 'upcoming';
        });
        return liveOrUpcoming || sessions[0] || null;
    }, [sessions, todayKey, nowMinutes]);

    const nextStatus = nextSession ? sessionStatusOf(nextSession, todayKey, nowMinutes) : null;

    const groupedDays = useMemo(() => {
        const list = filter === 'today' ? todaySessions : sessions;
        const map = new Map();
        list.forEach((s) => {
            const key = s.date || todayKey;
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(s);
        });
        return [...map.entries()];
    }, [filter, sessions, todaySessions, todayKey]);

    return (
        <section className="stu-card" aria-label="Lịch học sắp tới">
            <div className="stu-card-head flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="stu-head-badge"
                        style={{ background: 'linear-gradient(135deg, #144e8c 0%, #00aeef 100%)' }}
                    >
                        <CalendarDays className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="stu-card-title">Lịch học sắp tới</h2>
                        <p className="stu-card-subtitle">Các buổi học trong {upcomingDays} ngày tới theo thời khóa biểu</p>
                    </div>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="stu-segmented" role="tablist" aria-label="Lọc lịch học">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={filter === 'all'}
                            data-active={filter === 'all'}
                            className="stu-seg-btn"
                            onClick={() => setFilter('all')}
                        >
                            14 ngày ({sessions.length})
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={filter === 'today'}
                            data-active={filter === 'today'}
                            className="stu-seg-btn"
                            onClick={() => setFilter('today')}
                        >
                            Hôm nay ({todaySessions.length})
                        </button>
                    </div>
                    <Link
                        to="/student/schedule"
                        className="text-xs font-bold stu-brand-link no-underline inline-flex items-center gap-0.5"
                    >
                        Xem lịch học <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>

            <div className="p-5 space-y-5">
                {loading ? (
                    <div className="space-y-3">
                        <div className="h-28 rounded-2xl bg-slate-100 animate-pulse" />
                        <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                    </div>
                ) : sessions.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                        <BookOpen className="w-8 h-8 text-sky-600/40 mx-auto mb-2" />
                        <p className="text-sm font-bold stu-ink">Không có buổi học nào trong {upcomingDays} ngày tới</p>
                        <p className="text-xs stu-muted mt-1">Kiểm tra lịch học đầy đủ theo tuần/tháng trong mục Lịch học.</p>
                    </div>
                ) : (
                    <>
                        {nextSession && (
                            <div className="stu-spotlight">
                                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="min-w-0 space-y-2">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                    nextStatus === 'live'
                                                        ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/40'
                                                        : 'bg-white/15 text-sky-100 border border-white/25'
                                                }`}
                                            >
                                                {nextStatus === 'live' ? (
                                                    <>
                                                        <Radio className="w-3 h-3 animate-pulse" />
                                                        Đang diễn ra
                                                    </>
                                                ) : (
                                                    <>
                                                        <Clock className="w-3 h-3" />
                                                        Buổi học kế tiếp · {formatDayHeading(nextSession.date, todayKey)}
                                                    </>
                                                )}
                                            </span>
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-white/10 text-white/95 border border-white/20">
                                                {nextSession.subjectCode} · {nextSession.classCode}
                                            </span>
                                        </div>

                                        <h3 className="text-base font-bold text-white leading-snug line-clamp-2">
                                            {nextSession.subject || nextSession.subjectCode}
                                        </h3>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sky-100">
                                            <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                                                <Clock className="w-3.5 h-3.5 text-sky-200" />
                                                {nextSession.startTime} – {nextSession.endTime}
                                            </span>
                                            <span className="inline-flex items-center gap-1.5 font-medium">
                                                <MapPin className="w-3.5 h-3.5 text-sky-200" />
                                                {nextSession.room || 'Chưa có phòng'}
                                            </span>
                                            {nextSession.teacher && (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <User className="w-3.5 h-3.5 text-sky-200" />
                                                    GV: {nextSession.teacher}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <Link
                                        to="/student/schedule"
                                        className="stu-spotlight-btn shrink-0 no-underline px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 shadow-sm"
                                    >
                                        Lịch học <ChevronRight className="w-4 h-4" />
                                    </Link>
                                </div>
                            </div>
                        )}

                        {groupedDays.length === 0 ? (
                            <div className="py-7 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                                <p className="text-sm font-bold stu-ink">Hôm nay bạn không có tiết học nào</p>
                                <p className="text-xs stu-muted mt-1">Chuyển sang tab “14 ngày” để xem các buổi học sắp tới.</p>
                            </div>
                        ) : (
                            <div className="space-y-4 max-h-[360px] overflow-y-auto pr-1">
                                {groupedDays.map(([dateKey, dayList]) => (
                                    <div key={dateKey} className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold uppercase tracking-wider stu-muted">
                                                {formatDayHeading(dateKey, todayKey)}
                                            </span>
                                            <span className="text-[11px] font-semibold text-slate-500">
                                                {dayList.length} buổi học
                                            </span>
                                        </div>
                                        <div className="space-y-2">
                                            {dayList.map((session) => {
                                                const accent = accentFor(session.subjectCode || session.classCode);
                                                const st = sessionStatusOf(session, todayKey, nowMinutes);
                                                return (
                                                    <div
                                                        key={session.id}
                                                        className={`stu-session-row p-3.5 flex items-center gap-3.5 ${st === 'done' ? 'opacity-65' : ''}`}
                                                    >
                                                        <span
                                                            className="w-1 self-stretch rounded-full shrink-0"
                                                            style={{ backgroundColor: st === 'live' ? '#10b981' : accent }}
                                                            aria-hidden="true"
                                                        />
                                                        <div className="w-14 shrink-0 text-center">
                                                            <p className="text-sm font-bold stu-ink tabular-nums">{session.startTime}</p>
                                                            <p className="text-[11px] stu-muted tabular-nums">{session.endTime}</p>
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                                                                <span
                                                                    className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border"
                                                                    style={{
                                                                        backgroundColor: `${accent}14`,
                                                                        borderColor: `${accent}36`,
                                                                        color: accent,
                                                                    }}
                                                                >
                                                                    {session.subjectCode} · {session.classCode}
                                                                </span>
                                                                {st === 'live' && (
                                                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                        Đang học
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-sm font-bold stu-ink truncate">
                                                                {session.subject || session.subjectCode}
                                                            </p>
                                                            <p className="text-xs stu-muted mt-0.5 flex items-center gap-3 flex-wrap">
                                                                <span className="inline-flex items-center gap-1">
                                                                    <MapPin className="w-3.5 h-3.5 text-sky-600" />
                                                                    {session.room || 'Chưa có phòng'}
                                                                </span>
                                                                <span className="inline-flex items-center gap-1 truncate">
                                                                    <User className="w-3.5 h-3.5 text-slate-400" />
                                                                    {session.teacher || 'Chưa có giảng viên'}
                                                                </span>
                                                            </p>
                                                        </div>
                                                    </div>
                                                );
                                            })}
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

export default StudentScheduleCard;
