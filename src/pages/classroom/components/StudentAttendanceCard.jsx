import { Link } from 'react-router-dom';
import { ChevronRight, UserCheck } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

const METRICS = [
    { key: 'onTime', label: 'Đúng giờ', color: '#10b981', track: 'bg-emerald-100', dot: 'bg-emerald-500' },
    { key: 'late', label: 'Đi muộn', color: '#f59e0b', track: 'bg-amber-100', dot: 'bg-amber-500' },
    { key: 'absent', label: 'Vắng', color: '#ef4444', track: 'bg-rose-100', dot: 'bg-rose-500' },
];

const StudentAttendanceCard = ({
    mode,
    onModeChange,
    weekReport,
    monthReport,
    loading,
}) => {
    const activeReport = mode === 'month' ? monthReport : weekReport;
    const summary = activeReport?.summary || {};
    const total = Number(summary.totalSessions || 0);
    const rate = summary.attendanceRate ?? 0;

    const pieData = METRICS.map((m) => ({
        name: m.label,
        value: Number(summary[m.key] || 0),
        color: m.color,
    }));
    const hasData = pieData.some((d) => d.value > 0);
    const monthHasData = (monthReport?.summary?.totalSessions || 0) > 0;

    return (
        <section className="stu-card" aria-label="Thống kê chuyên cần sinh viên">
            <div className="stu-card-head flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="stu-head-badge"
                        style={{ background: 'linear-gradient(135deg, #059669 0%, #14b8a6 100%)' }}
                    >
                        <UserCheck className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="stu-card-title">Thống kê chuyên cần</h2>
                        <p className="stu-card-subtitle">
                            {total > 0
                                ? `${summary.attended || 0}/${total} buổi đã ghi nhận điểm danh`
                                : 'Tỷ lệ có mặt qua camera lớp học'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="stu-segmented" role="tablist" aria-label="Khoảng thống kê chuyên cần">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === 'week'}
                            data-active={mode === 'week'}
                            className="stu-seg-btn"
                            onClick={() => onModeChange('week')}
                        >
                            Tuần này
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === 'month'}
                            data-active={mode === 'month'}
                            className="stu-seg-btn"
                            onClick={() => onModeChange('month')}
                        >
                            Tháng này
                        </button>
                    </div>
                    <Link
                        to="/student/attendance"
                        className="text-xs font-bold stu-brand-link no-underline inline-flex items-center gap-0.5"
                    >
                        Chi tiết <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>

            <div className="p-5 space-y-4">
                {loading ? (
                    <div className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
                ) : hasData ? (
                    <div className="grid grid-cols-1 sm:grid-cols-[156px_1fr] gap-4 items-center">
                        <div className="relative h-[156px] w-full flex items-center justify-center">
                            <ResponsiveContainer width="100%" height={156} minWidth={0} debounce={100}>
                                <PieChart>
                                    <Pie
                                        isAnimationActive={false}
                                        data={pieData}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={48}
                                        outerRadius={68}
                                        paddingAngle={pieData.filter((i) => i.value > 0).length > 1 ? 3 : 0}
                                        stroke="none"
                                    >
                                        {pieData.map((entry) => (
                                            <Cell key={entry.name} fill={entry.color} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        formatter={(value, name) => [`${value} buổi`, name]}
                                        contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #dce6f2' }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-2xl font-extrabold stu-ink tabular-nums leading-none">
                                    {rate}%
                                </span>
                                <span className="text-[11px] font-semibold stu-muted mt-1">Chuyên cần</span>
                            </div>
                        </div>

                        <div className="space-y-3 min-w-0">
                            {METRICS.map((m) => {
                                const val = Number(summary[m.key] || 0);
                                const pct = total > 0 ? Math.round((val / total) * 100) : 0;
                                return (
                                    <div key={m.key} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="inline-flex items-center gap-2 font-semibold stu-body">
                                                <span className={`w-2.5 h-2.5 rounded-full ${m.dot}`} />
                                                {m.label}
                                            </span>
                                            <span className="font-bold stu-ink tabular-nums">
                                                {val} buổi <span className="font-normal stu-muted">({pct}%)</span>
                                            </span>
                                        </div>
                                        <div className={`h-2 w-full rounded-full overflow-hidden ${m.track}`}>
                                            <div
                                                className="h-full rounded-full transition-all duration-500"
                                                style={{ width: `${pct}%`, backgroundColor: m.color }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <div className="py-7 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                        <UserCheck className="w-8 h-8 text-emerald-500/50 mx-auto mb-2" />
                        <p className="text-sm font-bold stu-ink">Chưa có dữ liệu điểm danh</p>
                        <p className="text-xs stu-muted mt-1">
                            {mode === 'week'
                                ? 'Tuần này chưa có buổi học nào được ghi nhận điểm danh.'
                                : 'Tháng này chưa có buổi học nào được ghi nhận điểm danh.'}
                        </p>
                        {mode === 'week' && monthHasData && (
                            <button
                                type="button"
                                onClick={() => onModeChange('month')}
                                className="mt-3 px-3.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer transition-colors"
                            >
                                Xem thống kê tháng này
                            </button>
                        )}
                    </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="stu-muted">Đúng giờ & đi muộn đều tính có mặt</span>
                    <Link to="/student/attendance" className="font-bold stu-brand-link no-underline inline-flex items-center gap-0.5">
                        Xem bảng chi tiết <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>
        </section>
    );
};

export default StudentAttendanceCard;
