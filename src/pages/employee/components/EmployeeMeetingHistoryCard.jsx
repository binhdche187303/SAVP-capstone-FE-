import { Link } from 'react-router-dom';
import {
    AlertTriangle, CheckCircle2, ChevronRight, Clock, History, MapPin, User, XCircle,
} from 'lucide-react';
import useAreaBase from './useAreaBase';
import { meetingPlace } from '../../../utils/meetingPlace';

const TZ = 'Asia/Ho_Chi_Minh';

const formatDay = (d) => new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', timeZone: TZ });
const formatMonth = (d) => `Th${new Date(d).toLocaleDateString('vi-VN', { month: 'numeric', timeZone: TZ })}`;
const hhmm = (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: TZ });

const resolveAttendanceBadge = (item) => {
    const p = item.presence;
    if (p?.duration) {
        const ratio = p.duration.presentRatio ?? 0;
        const pct = Math.round(ratio * 100);
        const mins = Math.round((p.duration.durationMs || 0) / 60000);
        if (ratio >= 0.8) {
            return {
                label: 'Có mặt',
                sub: `${mins} phút · ${pct}%`,
                cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                Icon: CheckCircle2,
            };
        }
        if (ratio > 0) {
            return {
                label: 'Một phần',
                sub: `${mins} phút · ${pct}%`,
                cls: 'bg-amber-50 text-amber-700 border-amber-200',
                Icon: Clock,
            };
        }
        return {
            label: 'Vắng mặt',
            sub: '0% thời lượng',
            cls: 'bg-rose-50 text-rose-700 border-rose-200',
            Icon: XCircle,
        };
    }

    const st = (item.status || '').toLowerCase();
    if (st === 'in_progress') {
        return {
            label: 'Đang diễn ra',
            sub: item.durationMinutes ? `${item.durationMinutes} phút` : null,
            cls: 'bg-sky-50 text-sky-700 border-sky-200',
            Icon: Clock,
        };
    }
    if (st === 'completed') {
        return {
            label: 'Đã tham gia',
            sub: item.durationMinutes ? `${item.durationMinutes} phút` : null,
            cls: 'bg-slate-100 text-slate-600 border-slate-200',
            Icon: CheckCircle2,
        };
    }
    return {
        label: 'Chưa có dữ liệu',
        sub: null,
        cls: 'bg-slate-50 text-slate-500 border-slate-200',
        Icon: AlertTriangle,
    };
};

const EmployeeMeetingHistoryCard = ({
    history,
    loading,
    attendanceStats,
    penaltySummary,
}) => {
    const area = useAreaBase();
    return (
        <section className="emp-card" aria-label="Lịch sử tham gia cuộc họp">
            <div className="emp-card-head flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="emp-head-badge"
                        style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' }}
                    >
                        <History className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="emp-card-title">Lịch sử tham gia cuộc họp</h2>
                        <p className="emp-card-subtitle">Các cuộc họp gần đây và tỷ lệ có mặt được ghi nhận</p>
                    </div>
                </div>
                <Link
                    to={`${area}/schedule?tab=attendance`}
                    className="text-xs font-bold emp-brand-link no-underline inline-flex items-center gap-1"
                >
                    Xem tất cả <ChevronRight className="w-3.5 h-3.5" />
                </Link>
            </div>

            <div className="p-[20px] space-y-4">
                {/* Summary chips when available */}
                {(attendanceStats || penaltySummary) && (
                    <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-100">
                        {attendanceStats && (
                            <>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs font-semibold text-emerald-700">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                    Đúng giờ: {attendanceStats.onTimeCount ?? 0}
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200/80 text-xs font-semibold text-amber-700">
                                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                                    Đi muộn: {attendanceStats.lateCount ?? 0}
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200/80 text-xs font-semibold text-rose-700">
                                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                                    Vắng: {attendanceStats.absentCount ?? 0}
                                </span>
                            </>
                        )}
                        {penaltySummary && (
                            <Link
                                to={`${area}/attendance-points`}
                                className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold no-underline ${
                                    penaltySummary.totalPoints < 0
                                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                                        : 'bg-sky-50 border-sky-200 text-sky-800'
                                }`}
                            >
                                Điểm chuyên cần: {penaltySummary.totalPoints > 0 ? `+${penaltySummary.totalPoints}` : penaltySummary.totalPoints}
                                <ChevronRight className="w-3 h-3" />
                            </Link>
                        )}
                    </div>
                )}

                {loading ? (
                    <div className="space-y-3" aria-label="Đang tải lịch sử họp">
                        <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                    </div>
                ) : history.length === 0 ? (
                    <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                        <History className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                        <p className="text-sm font-bold emp-ink">Chưa có lịch sử tham gia cuộc họp</p>
                        <p className="text-xs emp-muted mt-1">
                            Các cuộc họp đã hoặc đang diễn ra mà bạn tham gia sẽ tự động ghi nhận tại đây.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100 max-h-[252px] overflow-y-auto pr-1.5">
                        {history.map((item) => {
                            const id = item.meetingId || item.id;
                            const start = item.startTime || item.start_time || item.scheduledStartTime;
                            const end = item.endTime || item.end_time;
                            const roomName = meetingPlace(item);
                            const organizer = item.organizerName || item.host?.fullName || '';
                            const badge = resolveAttendanceBadge(item);
                            const BadgeIcon = badge.Icon;

                            return (
                                <Link
                                    key={id}
                                    to={`${area}/meeting/${id}`}
                                    className="no-underline flex items-center gap-3.5 py-3 px-2 rounded-xl hover:bg-slate-50/90 transition-colors group"
                                >
                                    {start ? (
                                        <div className="w-12 h-12 rounded-xl bg-indigo-50/80 border border-indigo-100 flex flex-col items-center justify-center shrink-0">
                                            <span className="text-sm font-extrabold text-indigo-700 leading-none tabular-nums">
                                                {formatDay(start)}
                                            </span>
                                            <span className="text-[10px] font-bold text-indigo-500 uppercase mt-0.5">
                                                {formatMonth(start)}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                                            <History className="w-4 h-4 text-slate-500" />
                                        </div>
                                    )}

                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-bold emp-ink truncate group-hover:text-sky-800 transition-colors">
                                            {item.title || item.meetingTitle || 'Cuộc họp'}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-xs emp-muted">
                                            {start && (
                                                <span className="inline-flex items-center gap-1 tabular-nums">
                                                    <Clock className="w-3 h-3 text-slate-400" />
                                                    {hhmm(start)}{end ? `–${hhmm(end)}` : ''}
                                                </span>
                                            )}
                                            <span className="inline-flex items-center gap-1 truncate">
                                                <MapPin className="w-3 h-3 text-slate-400" />
                                                {roomName}
                                            </span>
                                            {organizer && (
                                                <span className="inline-flex items-center gap-1 truncate">
                                                    <User className="w-3 h-3 text-slate-400" />
                                                    {organizer}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}>
                                            <BadgeIcon className="w-3 h-3" />
                                            {badge.label}
                                        </span>
                                        {badge.sub && (
                                            <span className="text-[11px] emp-muted tabular-nums">{badge.sub}</span>
                                        )}
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </div>
        </section>
    );
};

export default EmployeeMeetingHistoryCard;
