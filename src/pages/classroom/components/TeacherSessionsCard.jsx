import { Link } from 'react-router-dom';
import {
    BookOpen, CalendarDays, ChevronRight, Clock, MapPin, Radio, ScanFace, Users,
} from 'lucide-react';
import LoadingState from '../../../components/common/LoadingState';

const EMPTY_SUMMARY = { total: 0, checkedIn: 0, late: 0, left: 0, missing: 0 };

const toMinutes = (hhmm) => {
    const match = String(hhmm || '').match(/(\d{1,2}):(\d{2})/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

const sessionState = (session, selectedDate, todayKey, nowMinutes) => {
    if (session.status === 'cancelled') return 'cancelled';
    if (selectedDate < todayKey || session.status === 'completed') return 'completed';
    if (selectedDate > todayKey) return 'upcoming';
    const start = toMinutes(session.startTime);
    const end = toMinutes(session.endTime);
    if (start != null && end != null) {
        if (nowMinutes >= start && nowMinutes < end) return 'ongoing';
        if (nowMinutes >= end) return 'completed';
    }
    return 'upcoming';
};

const STATE_BADGE = {
    ongoing: { label: 'Đang diễn ra', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    upcoming: { label: 'Sắp tới', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    completed: { label: 'Đã xong', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    cancelled: { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const TeacherSessionsCard = ({
    sessions,
    summaries,
    selectedDate,
    todayKey,
    selectedDateLabel,
    onDateChange,
    loading,
}) => {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const activeSessions = sessions.filter((s) => s.status !== 'cancelled');
    const spotlightSession = activeSessions.find((s) => sessionState(s, selectedDate, todayKey, nowMinutes) === 'ongoing')
        || activeSessions.find((s) => sessionState(s, selectedDate, todayKey, nowMinutes) === 'upcoming')
        || activeSessions[0]
        || null;
    const spotlightState = spotlightSession ? sessionState(spotlightSession, selectedDate, todayKey, nowMinutes) : null;
    const spotlightSummary = spotlightSession ? (summaries[spotlightSession.classId] || EMPTY_SUMMARY) : EMPTY_SUMMARY;

    return (
        <section className="tch-card" aria-label="Buổi dạy trong ngày">
            <div className="tch-card-head flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="tch-head-badge"
                        style={{ background: 'linear-gradient(135deg, #144e8c 0%, #00aeef 100%)' }}
                    >
                        <CalendarDays className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="tch-card-title">Buổi dạy ngày {selectedDateLabel}</h2>
                        <p className="tch-card-subtitle">Chọn buổi để mở màn điểm danh bằng camera FaceID</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {selectedDate !== todayKey && (
                        <button
                            type="button"
                            onClick={() => onDateChange(todayKey)}
                            className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-bold tch-brand-link cursor-pointer transition-colors"
                        >
                            Hôm nay
                        </button>
                    )}
                    <input
                        type="date"
                        value={selectedDate}
                        onChange={(event) => event.target.value && onDateChange(event.target.value)}
                        aria-label="Lọc buổi dạy theo ngày"
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold tch-ink"
                    />
                    <Link
                        to="/teacher/schedule"
                        className="text-xs font-bold tch-brand-link no-underline inline-flex items-center gap-0.5 ml-1"
                    >
                        Lịch dạy <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>

            <div className="p-5 space-y-4">
                {loading ? (
                    <div className="py-6">
                        <LoadingState compact />
                    </div>
                ) : sessions.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                        <BookOpen className="w-8 h-8 text-sky-600/40 mx-auto mb-2" />
                        <p className="text-sm font-bold tch-ink">Ngày này không có buổi dạy</p>
                        <p className="text-xs tch-muted mt-1">
                            Chọn ngày khác ở bộ lọc hoặc xem toàn bộ lịch tuần trong mục{' '}
                            <Link to="/teacher/schedule" className="font-bold underline tch-brand-link">Lịch dạy</Link>.
                        </p>
                    </div>
                ) : (
                    <>
                        {spotlightSession && (
                            <div className="tch-spotlight">
                                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="min-w-0 space-y-2">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                    spotlightState === 'ongoing'
                                                        ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/40'
                                                        : 'bg-white/15 text-sky-100 border border-white/25'
                                                }`}
                                            >
                                                {spotlightState === 'ongoing' ? (
                                                    <>
                                                        <Radio className="w-3 h-3 animate-pulse" />
                                                        Đang giảng dạy
                                                    </>
                                                ) : (
                                                    <>
                                                        <Clock className="w-3 h-3" />
                                                        {spotlightState === 'completed' ? 'Buổi dạy trong ngày' : 'Buổi dạy kế tiếp'}
                                                    </>
                                                )}
                                            </span>
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-white/95 border border-white/20 font-mono">
                                                {spotlightSession.subjectCode} · {spotlightSession.classCode}
                                            </span>
                                        </div>

                                        <h3 className="text-base font-bold text-white leading-snug line-clamp-2">
                                            {spotlightSession.subject || spotlightSession.classCode}
                                        </h3>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sky-100">
                                            <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                                                <Clock className="w-3.5 h-3.5 text-sky-200" />
                                                {spotlightSession.startTime} – {spotlightSession.endTime}
                                            </span>
                                            <span className="inline-flex items-center gap-1.5 font-medium">
                                                <MapPin className="w-3.5 h-3.5 text-sky-200" />
                                                {spotlightSession.room || 'Chưa có phòng'}
                                            </span>
                                            <span className="inline-flex items-center gap-1.5 font-medium">
                                                <Users className="w-3.5 h-3.5 text-sky-200" />
                                                Đã vào {spotlightSummary.checkedIn}/{spotlightSession.studentCount ?? 0} SV
                                            </span>
                                        </div>
                                    </div>

                                    <Link
                                        to={`/teacher/attendance?classId=${encodeURIComponent(spotlightSession.classId)}`}
                                        className="tch-spotlight-btn shrink-0 no-underline px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm"
                                    >
                                        <ScanFace className="w-4 h-4" /> Mở điểm danh
                                    </Link>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[420px] overflow-y-auto pr-1">
                            {sessions.map((session) => {
                                const summary = summaries[session.classId] || EMPTY_SUMMARY;
                                const state = sessionState(session, selectedDate, todayKey, nowMinutes);
                                const badge = STATE_BADGE[state];
                                const cancelled = state === 'cancelled';
                                const total = Number(session.studentCount || 0);
                                const pct = total > 0 ? Math.min(100, Math.round(((summary.checkedIn || 0) / total) * 100)) : 0;

                                return (
                                    <div
                                        key={session.id}
                                        className="tch-session-card p-4 pl-5 flex flex-col justify-between gap-3"
                                        data-state={state}
                                    >
                                        <div className="space-y-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-[11px] font-mono font-bold tch-brand-link truncate">
                                                        {session.subjectCode} · {session.classCode}
                                                    </p>
                                                    <p className="text-sm font-bold tch-ink mt-0.5 line-clamp-1">
                                                        {session.subject || session.classCode}
                                                    </p>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.cls}`}>
                                                    {badge.label}
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tch-muted">
                                                <span className="inline-flex items-center gap-1 tabular-nums">
                                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                                    {session.startTime} – {session.endTime}
                                                </span>
                                                <span className="inline-flex items-center gap-1 truncate">
                                                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                                    {session.room || 'Chưa có phòng'}
                                                </span>
                                            </div>
                                            {session.semester && (
                                                <p className="text-[11px] tch-muted truncate">{session.semester}</p>
                                            )}
                                        </div>

                                        <div className="space-y-2 pt-2 border-t border-slate-100">
                                            <div className="flex items-center justify-between text-[11px]">
                                                <span className="font-semibold tch-body">
                                                    Sĩ số: <b className="tch-ink">{total}</b>
                                                </span>
                                                <div className="flex items-center gap-2 font-bold tabular-nums">
                                                    <span className="text-emerald-700">Đã vào {summary.checkedIn}</span>
                                                    <span className="text-amber-700">Muộn {summary.late}</span>
                                                </div>
                                            </div>
                                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full transition-all"
                                                    style={{
                                                        width: `${pct}%`,
                                                        background: pct >= 80 ? '#10b981' : pct >= 50 ? '#0ea5e9' : '#f59e0b',
                                                    }}
                                                />
                                            </div>

                                            {!cancelled && (
                                                <div className="pt-1 flex items-center justify-between gap-2">
                                                    <span className="text-[11px] font-semibold tch-muted tabular-nums">
                                                        Tỷ lệ vào: {pct}%
                                                    </span>
                                                    <Link
                                                        to={`/teacher/attendance?classId=${encodeURIComponent(session.classId)}`}
                                                        className="no-underline px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold transition-colors"
                                                    >
                                                        Mở điểm danh
                                                    </Link>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </div>
        </section>
    );
};

export default TeacherSessionsCard;
