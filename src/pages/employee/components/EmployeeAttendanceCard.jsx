import { Link } from 'react-router-dom';
import { Award, BarChart2, ChevronRight, TrendingUp } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import useAreaBase from './useAreaBase';

const METRICS = [
    { key: 'onTimeCount', label: 'Đúng giờ', color: '#10b981', track: 'bg-emerald-100', dot: 'bg-emerald-500' },
    { key: 'lateCount', label: 'Đi muộn', color: '#f59e0b', track: 'bg-amber-100', dot: 'bg-amber-500' },
    { key: 'absentCount', label: 'Vắng mặt', color: '#ef4444', track: 'bg-rose-100', dot: 'bg-rose-500' },
];

const EmployeeAttendanceCard = ({ stats, penaltySummary, loading }) => {
    const area = useAreaBase();
    const total = stats?.totalRequired ?? 0;
    const onTimeRate = stats?.onTimeRate != null ? Math.round(stats.onTimeRate) : null;

    const pieData = METRICS.map((m) => ({
        name: m.label,
        value: stats?.[m.key] ?? 0,
        color: m.color,
    }));
    const hasSlices = pieData.some((d) => d.value > 0);
    const totalPoints = penaltySummary?.totalPoints;

    return (
        <section className="emp-card" aria-label="Thống kê chuyên cần tháng này">
            <div className="emp-card-head flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="emp-head-badge"
                        style={{ background: 'linear-gradient(135deg, #059669 0%, #14b8a6 100%)' }}
                    >
                        <TrendingUp className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="emp-card-title">Thống kê chuyên cần tháng</h2>
                        <p className="emp-card-subtitle">Tỷ lệ tham dự đúng giờ các cuộc họp bắt buộc</p>
                    </div>
                </div>
                <Link
                    to={`${area}/personal-statistics`}
                    className="text-xs font-bold emp-brand-link no-underline inline-flex items-center gap-1 shrink-0"
                >
                    Chi tiết <ChevronRight className="w-3.5 h-3.5" />
                </Link>
            </div>

            <div className="p-[20px] space-y-4">
                {loading ? (
                    <div className="h-44 rounded-2xl bg-slate-100 animate-pulse" aria-label="Đang tải thống kê chuyên cần" />
                ) : total > 0 && hasSlices ? (
                    <div className="grid grid-cols-1 sm:grid-cols-[156px_1fr] gap-4 items-center">
                        <div className="relative h-[156px] w-full flex items-center justify-center">
                            <ResponsiveContainer width="100%" height={156} minWidth={0} debounce={100}>
                                <PieChart>
                                    <Pie
                                        isAnimationActive={false}
                                        data={pieData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={48}
                                        outerRadius={68}
                                        paddingAngle={pieData.filter((i) => i.value > 0).length > 1 ? 3 : 0}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        {pieData.map((entry) => (
                                            <Cell key={entry.name} fill={entry.color} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        formatter={(value, name) => [`${value} lượt`, name]}
                                        contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #dce6f2' }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-2xl font-extrabold emp-ink tabular-nums leading-none">
                                    {onTimeRate ?? 0}%
                                </span>
                                <span className="text-[11px] font-semibold emp-muted mt-1">Đúng giờ</span>
                            </div>
                        </div>

                        <div className="space-y-3 min-w-0">
                            {METRICS.map((m) => {
                                const val = stats?.[m.key] ?? 0;
                                const pct = total ? Math.round((val / total) * 100) : 0;
                                return (
                                    <div key={m.key} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="inline-flex items-center gap-2 font-semibold emp-body">
                                                <span className={`w-2.5 h-2.5 rounded-full ${m.dot}`} />
                                                {m.label}
                                            </span>
                                            <span className="font-bold emp-ink tabular-nums">
                                                {val} lượt <span className="font-normal emp-muted">({pct}%)</span>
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
                    <div className="py-6 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                        <BarChart2 className="w-8 h-8 text-emerald-500/60 mx-auto mb-2" />
                        <p className="text-sm font-bold emp-ink">Chưa có dữ liệu điểm danh tháng này</p>
                        <p className="text-xs emp-muted mt-1">
                            Biểu đồ sẽ hiển thị khi bạn có cuộc họp bắt buộc được ghi nhận điểm danh.
                        </p>
                    </div>
                )}

                {/* Monthly Attendance Points Strip */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                            <Award className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                            <p className="text-xs font-bold emp-ink">Điểm chuyên cần tháng</p>
                            <p className="text-[11px] emp-muted truncate">
                                {penaltySummary
                                    ? `${penaltySummary.evaluatedMeetings ?? penaltySummary.totalMeetings ?? 0} cuộc họp đã đánh giá`
                                    : 'Xem bảng tổng hợp quy định'}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {totalPoints !== undefined && totalPoints !== null && (
                            <span
                                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums ${
                                    totalPoints < 0
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-emerald-100 text-emerald-700'
                                }`}
                            >
                                {totalPoints > 0 ? `+${totalPoints}` : totalPoints} điểm
                            </span>
                        )}
                        <Link
                            to={`${area}/attendance-points`}
                            className="text-xs font-bold emp-brand-link no-underline inline-flex items-center gap-0.5"
                        >
                            Bảng điểm <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default EmployeeAttendanceCard;
