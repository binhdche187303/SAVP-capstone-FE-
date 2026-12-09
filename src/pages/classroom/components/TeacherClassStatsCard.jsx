import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChevronRight, TrendingUp } from 'lucide-react';
import {
    Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine,
    ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

const ATTENDANCE_TARGET = 80;

const DONUT_METRICS = [
    { key: 'onTime', label: 'Đúng giờ', color: '#10b981', dot: 'bg-emerald-500' },
    { key: 'late', label: 'Đi muộn', color: '#f59e0b', dot: 'bg-amber-500' },
    { key: 'absent', label: 'Vắng mặt', color: '#ef4444', dot: 'bg-rose-500' },
];

const formatShortDate = (dateStr) => {
    if (!dateStr) return '';
    const [, m, d] = String(dateStr).split('-');
    return d && m ? `${d}/${m}` : dateStr;
};

const TeacherClassStatsCard = ({ report, loading }) => {
    const [tab, setTab] = useState('classes'); // 'classes' | 'trend'

    const totals = report?.totals || { totalSessions: 0, attended: 0, onTime: 0, late: 0, absent: 0, rate: 0 };
    const rows = Array.isArray(report?.rows) ? report.rows : [];
    const trend = Array.isArray(report?.trend)
        ? report.trend.map((w, idx) => ({
            ...w,
            label: `T${idx + 1}`,
            range: `${formatShortDate(w.weekStart)}–${formatShortDate(w.weekEnd)}`,
        }))
        : [];

    const pieData = DONUT_METRICS.map((m) => ({
        name: m.label,
        value: Number(totals[m.key] || 0),
        color: m.color,
    }));
    const hasSlices = pieData.some((d) => d.value > 0);
    const totalCount = Number(totals.totalSessions || 0);

    const sortedClasses = [...rows].sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0));

    return (
        <section className="tch-card" aria-label="Thống kê chuyên cần lớp học">
            <div className="tch-card-head flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="tch-head-badge"
                        style={{ background: 'linear-gradient(135deg, #059669 0%, #14b8a6 100%)' }}
                    >
                        <BarChart3 className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="tch-card-title">Thống kê chuyên cần tháng này</h2>
                        <p className="tch-card-subtitle">Tổng hợp lượt điểm danh sinh viên các lớp học phần</p>
                    </div>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="tch-segmented" role="tablist" aria-label="Chế độ thống kê lớp học">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === 'classes'}
                            data-active={tab === 'classes'}
                            className="tch-seg-btn"
                            onClick={() => setTab('classes')}
                        >
                            Theo lớp ({rows.length})
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === 'trend'}
                            data-active={tab === 'trend'}
                            className="tch-seg-btn"
                            onClick={() => setTab('trend')}
                        >
                            Xu hướng tuần
                        </button>
                    </div>
                    <Link
                        to="/teacher/attendance-report"
                        className="text-xs font-bold tch-brand-link no-underline inline-flex items-center gap-0.5"
                    >
                        Bảng chuyên cần <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>

            <div className="p-5">
                {loading ? (
                    <div className="h-48 rounded-2xl bg-slate-100 animate-pulse" />
                ) : tab === 'classes' ? (
                    totalCount === 0 && rows.length === 0 ? (
                        <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                            <BarChart3 className="w-8 h-8 text-emerald-500/50 mx-auto mb-2" />
                            <p className="text-sm font-bold tch-ink">Chưa có dữ liệu điểm danh lớp học tháng này</p>
                            <p className="text-xs tch-muted mt-1">Thống kê sẽ cập nhật khi các buổi dạy có bản ghi điểm danh.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-center">
                            {/* Left: Donut + Legend */}
                            <div className="flex flex-col items-center">
                                <div className="relative h-[156px] w-[156px]">
                                    {hasSlices ? (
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
                                    ) : (
                                        <div className="w-full h-full rounded-full border-8 border-slate-100 flex items-center justify-center" />
                                    )}
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                        <span className="text-2xl font-extrabold tch-ink tabular-nums leading-none">
                                            {totals.rate ?? 0}%
                                        </span>
                                        <span className="text-[11px] font-semibold tch-muted mt-1">Có mặt</span>
                                    </div>
                                </div>

                                <div className="w-full mt-3 space-y-1.5">
                                    {DONUT_METRICS.map((m) => (
                                        <div key={m.key} className="flex items-center justify-between text-xs">
                                            <span className="inline-flex items-center gap-1.5 font-semibold tch-body">
                                                <span className={`w-2 h-2 rounded-full ${m.dot}`} />
                                                {m.label}
                                            </span>
                                            <span className="font-bold tch-ink tabular-nums">
                                                {totals[m.key] ?? 0} lượt
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Right: Per-class breakdown */}
                            <div className="space-y-2.5 max-h-[245px] overflow-y-auto pr-1">
                                <p className="text-[11px] font-bold uppercase tracking-wider tch-muted">
                                    Tỷ lệ theo lớp học phần
                                </p>
                                {sortedClasses.map((klass) => {
                                    const hasData = Number(klass.totalSessions || 0) > 0;
                                    const rate = hasData ? Number(klass.rate ?? 0) : 0;
                                    const barColor = !hasData
                                        ? '#cbd5e1'
                                        : rate >= ATTENDANCE_TARGET
                                            ? '#10b981'
                                            : rate >= 60
                                                ? '#f59e0b'
                                                : '#ef4444';
                                    return (
                                        <Link
                                            key={klass.id}
                                            to={`/teacher/attendance?classId=${encodeURIComponent(klass.id)}`}
                                            className="no-underline block rounded-xl border border-slate-200/80 hover:border-sky-300 hover:bg-sky-50/40 px-3 py-2.5 transition-colors"
                                        >
                                            <div className="flex items-center justify-between gap-2 text-xs">
                                                <span className="font-bold tch-ink truncate">
                                                    {klass.subject || klass.code}
                                                    {klass.code && (
                                                        <span className="ml-1.5 font-mono text-[11px] font-semibold tch-brand-link">
                                                            ({klass.code})
                                                        </span>
                                                    )}
                                                </span>
                                                <span className="font-extrabold tabular-nums shrink-0" style={{ color: hasData ? barColor : '#64748b' }}>
                                                    {hasData ? `${rate}%` : 'Chưa có'}
                                                </span>
                                            </div>
                                            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full transition-all"
                                                    style={{ width: `${hasData ? rate : 0}%`, backgroundColor: barColor }}
                                                />
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    )
                ) : trend.length === 0 ? (
                    <div className="py-10 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                        <TrendingUp className="w-8 h-8 text-sky-600/40 mx-auto mb-2" />
                        <p className="text-sm font-bold tch-ink">Chưa đủ dữ liệu xu hướng theo tuần</p>
                        <p className="text-xs tch-muted mt-1">Biểu đồ xu hướng sẽ xuất hiện khi học kỳ có từ 1 tuần điểm danh trở lên.</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="tch-muted">Tỷ lệ có mặt trung bình qua các tuần (mục tiêu {ATTENDANCE_TARGET}%)</span>
                        </div>
                        <div className="h-[220px] w-full">
                            <ResponsiveContainer width="100%" height={220} minWidth={0} debounce={100}>
                                <AreaChart data={trend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="tchTrendFill" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#144e8c" stopOpacity={0.25} />
                                            <stop offset="95%" stopColor="#00aeef" stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                                    <ReferenceLine y={ATTENDANCE_TARGET} stroke="#ef4444" strokeDasharray="4 4" />
                                    <Tooltip
                                        contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #dce6f2' }}
                                        labelFormatter={(l, payload) => payload?.[0]?.payload?.range ? `Tuần ${l} (${payload[0].payload.range})` : l}
                                        formatter={(value) => [`${value}%`, 'Tỷ lệ có mặt']}
                                    />
                                    <Area
                                        isAnimationActive={false}
                                        type="monotone"
                                        dataKey="rate"
                                        stroke="#144e8c"
                                        strokeWidth={2.5}
                                        fill="url(#tchTrendFill)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
};

export default TeacherClassStatsCard;
