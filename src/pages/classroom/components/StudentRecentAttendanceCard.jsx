import { Link } from 'react-router-dom';
import { ChevronRight, Clock, History, MapPin } from 'lucide-react';

const STATUS_BADGE = {
    on_time: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    late: 'bg-amber-50 text-amber-800 border-amber-200',
    left: 'bg-sky-50 text-sky-700 border-sky-200',
    absent: 'bg-rose-50 text-rose-700 border-rose-200',
};

const StudentRecentAttendanceCard = ({ entries = [], loading }) => (
    <section className="stu-card" aria-label="Lịch sử điểm danh gần đây">
        <div className="stu-card-head flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
                <span
                    className="stu-head-badge"
                    style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' }}
                >
                    <History className="w-4 h-4" />
                </span>
                <div>
                    <h2 className="stu-card-title">Lịch sử điểm danh gần đây</h2>
                    <p className="stu-card-subtitle">Các buổi học đã ghi nhận trong tháng</p>
                </div>
            </div>
            <Link
                to="/student/attendance"
                className="text-xs font-bold stu-brand-link no-underline inline-flex items-center gap-0.5 shrink-0"
            >
                Xem tất cả <ChevronRight className="w-3.5 h-3.5" />
            </Link>
        </div>

        <div className="p-5">
            {loading ? (
                <div className="space-y-2.5">
                    <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                    <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                </div>
            ) : entries.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                    <History className="w-8 h-8 text-indigo-400/60 mx-auto mb-2" />
                    <p className="text-sm font-bold stu-ink">Chưa có lịch sử điểm danh tháng này</p>
                    <p className="text-xs stu-muted mt-1">Các lượt điểm danh bằng khuôn mặt tại lớp học sẽ hiển thị tại đây.</p>
                </div>
            ) : (
                <div className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto pr-1">
                    {entries.slice(0, 10).map((item) => (
                        <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm font-bold stu-ink truncate">{item.className}</p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-xs stu-muted">
                                    <span className="font-semibold stu-body">{item.dateText}</span>
                                    {item.schedule && (
                                        <span className="inline-flex items-center gap-1 tabular-nums">
                                            <Clock className="w-3 h-3 text-slate-400" />
                                            {item.schedule}
                                        </span>
                                    )}
                                    {item.room && (
                                        <span className="inline-flex items-center gap-1 truncate">
                                            <MapPin className="w-3 h-3 text-slate-400" />
                                            {item.room}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                <span
                                    className={`inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                                        STATUS_BADGE[item.status] || STATUS_BADGE.absent
                                    }`}
                                >
                                    {item.statusLabel}
                                </span>
                                {(item.checkInText || item.checkOutText) && (
                                    <span className="text-[11px] stu-muted tabular-nums">
                                        {item.checkInText && item.checkInText !== '--' ? `Vào ${item.checkInText}` : 'Chưa quét vào'}
                                        {item.checkOutText && item.checkOutText !== '--' ? ` · Ra ${item.checkOutText}` : ''}
                                    </span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    </section>
);

export default StudentRecentAttendanceCard;
