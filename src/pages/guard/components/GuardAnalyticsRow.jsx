import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity, BarChart3, Camera, ChevronRight, Map as MapIcon, ShieldAlert, Users, Video,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const TZ = 'Asia/Ho_Chi_Minh';

const SEVERITY_META = [
    { key: 'critical', label: 'Nghiêm trọng', color: '#dc2626', track: 'bg-rose-100', dot: 'bg-rose-600' },
    { key: 'high', label: 'Cao', color: '#ea580c', track: 'bg-orange-100', dot: 'bg-orange-600' },
    { key: 'medium', label: 'Trung bình', color: '#d97706', track: 'bg-amber-100', dot: 'bg-amber-500' },
    { key: 'low', label: 'Thấp', color: '#64748b', track: 'bg-slate-200', dot: 'bg-slate-500' },
];

const buildHourlySeries = (logs = []) => {
    const map = new Map();
    logs.forEach((log) => {
        if (!log?.access_time) return;
        const d = new Date(log.access_time);
        if (Number.isNaN(d.getTime())) return;
        const hourStr = d.toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: TZ });
        const hourNum = Number(hourStr);
        if (!Number.isFinite(hourNum)) return;
        const bucket = map.get(hourNum) || { hourNum, hour: `${String(hourNum).padStart(2, '0')}:00`, enter: 0, leave: 0 };
        if (log.direction === 'enter') bucket.enter += 1;
        else bucket.leave += 1;
        map.set(hourNum, bucket);
    });
    return [...map.values()].sort((a, b) => a.hourNum - b.hourNum);
};

const buildGateBreakdown = (logs = []) => {
    const gates = new Map();
    logs.forEach((log) => {
        const name = log?.zone_name || 'Chưa rõ cổng';
        const row = gates.get(name) || { name, enter: 0, leave: 0, total: 0 };
        if (log.direction === 'enter') row.enter += 1;
        else row.leave += 1;
        row.total += 1;
        gates.set(name, row);
    });
    return [...gates.values()].sort((a, b) => b.total - a.total).slice(0, 5);
};

const buildSeverityCounts = (alerts = []) => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    alerts.forEach((a) => {
        const sev = (a?.severity || 'low').toLowerCase();
        if (counts[sev] !== undefined) counts[sev] += 1;
        else counts.low += 1;
    });
    return counts;
};

const GuardAnalyticsRow = ({
    todayLogs,
    openAlerts,
    camHealth,
    visitorKpis,
    loading,
}) => {
    const [chartTab, setChartTab] = useState('hourly'); // 'hourly' | 'breakdown'

    const hourlySeries = useMemo(() => buildHourlySeries(todayLogs), [todayLogs]);
    const gateBreakdown = useMemo(() => buildGateBreakdown(todayLogs), [todayLogs]);
    const severityCounts = useMemo(() => buildSeverityCounts(openAlerts), [openAlerts]);
    const maxGateTotal = gateBreakdown[0]?.total || 1;
    const totalSeverity = Object.values(severityCounts).reduce((s, n) => s + n, 0);

    const camTotal = camHealth?.total ?? 0;
    const camOnline = camHealth?.good ?? 0;
    const camWeak = camHealth?.weak ?? 0;
    const camOffline = camHealth?.offline ?? 0;
    const camOnlineRatio = camTotal > 0 ? Math.round(((camOnline + camWeak) / camTotal) * 100) : null;

    const kpis = [
        { key: 'expected', label: 'Dự kiến', value: visitorKpis?.expected ?? '—', cls: 'bg-sky-50 border-sky-200 text-sky-800' },
        { key: 'arrived', label: 'Đã đến', value: visitorKpis?.arrived ?? '—', cls: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
        { key: 'onSite', label: 'Trong trường', value: visitorKpis?.onSite ?? '—', cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
        {
            key: 'overstay',
            label: 'Quá giờ',
            value: visitorKpis?.overstay ?? '—',
            cls: (visitorKpis?.overstay || 0) > 0
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-slate-50 border-slate-200 text-slate-600',
        },
    ];

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Hourly Traffic & Gate/Severity Breakdown */}
            <section className="guard-card lg:col-span-7 flex flex-col" aria-label="Thống kê lưu lượng và cảnh báo hôm nay">
                <div className="guard-card-head flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span
                            className="guard-head-badge"
                            style={{ background: 'linear-gradient(135deg, #144e8c 0%, #00aeef 100%)' }}
                        >
                            <BarChart3 className="w-4 h-4" />
                        </span>
                        <div>
                            <h2 className="guard-card-title">Thống kê trực cổng hôm nay</h2>
                            <p className="guard-card-subtitle">Lưu lượng ra vào theo giờ và phân bổ cảnh báo đang mở</p>
                        </div>
                    </div>
                    <div className="guard-segmented" role="tablist" aria-label="Chế độ biểu đồ trực cổng">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={chartTab === 'hourly'}
                            data-active={chartTab === 'hourly'}
                            className="guard-seg-btn"
                            onClick={() => setChartTab('hourly')}
                        >
                            Lưu lượng theo giờ
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={chartTab === 'breakdown'}
                            data-active={chartTab === 'breakdown'}
                            className="guard-seg-btn"
                            onClick={() => setChartTab('breakdown')}
                        >
                            Theo cổng & mức độ
                        </button>
                    </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-center">
                    {chartTab === 'hourly' ? (
                        loading && hourlySeries.length === 0 ? (
                            <div className="h-[220px] rounded-2xl bg-slate-100 animate-pulse" />
                        ) : hourlySeries.length === 0 ? (
                            <div className="h-[220px] rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center text-center px-4">
                                <Activity className="w-8 h-8 text-sky-600/50 mb-2" />
                                <p className="text-sm font-bold guard-ink">Chưa có lưu lượng ra vào hôm nay</p>
                                <p className="text-xs guard-muted mt-1">Biểu đồ cột vào/ra theo khung giờ sẽ cập nhật tự động.</p>
                            </div>
                        ) : (
                            <div className="w-full h-[220px]">
                                <ResponsiveContainer width="100%" height={220} minWidth={0} debounce={100}>
                                    <BarChart data={hourlySeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                                        <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                                        <Tooltip
                                            contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #dce6f2' }}
                                            formatter={(value, name) => [`${value} lượt`, name]}
                                        />
                                        <Legend wrapperStyle={{ fontSize: 12 }} />
                                        <Bar isAnimationActive={false} dataKey="enter" name="Lượt vào" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={26} />
                                        <Bar isAnimationActive={false} dataKey="leave" name="Lượt ra" fill="#0ea5e9" radius={[4, 4, 0, 0]} maxBarSize={26} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            {/* Gate traffic breakdown */}
                            <div className="space-y-2.5">
                                <p className="text-xs font-bold uppercase tracking-wider guard-muted">Lưu lượng theo cổng</p>
                                {gateBreakdown.length === 0 ? (
                                    <p className="text-xs guard-muted py-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
                                        Chưa có dữ liệu cổng hôm nay.
                                    </p>
                                ) : (
                                    <div className="space-y-2.5">
                                        {gateBreakdown.map((g) => (
                                            <div key={g.name} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-semibold guard-ink truncate pr-2">{g.name}</span>
                                                    <span className="font-bold guard-body tabular-nums shrink-0">
                                                        {g.enter} vào · {g.leave} ra
                                                    </span>
                                                </div>
                                                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full"
                                                        style={{
                                                            width: `${Math.round((g.total / maxGateTotal) * 100)}%`,
                                                            background: 'linear-gradient(90deg, #10b981 0%, #0ea5e9 100%)',
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Open alert severity breakdown */}
                            <div className="space-y-2.5">
                                <p className="text-xs font-bold uppercase tracking-wider guard-muted flex items-center gap-1.5">
                                    <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                                    Cảnh báo mở theo mức độ
                                </p>
                                <div className="space-y-2.5">
                                    {SEVERITY_META.map((sev) => {
                                        const val = severityCounts[sev.key] || 0;
                                        const pct = totalSeverity > 0 ? Math.round((val / totalSeverity) * 100) : 0;
                                        return (
                                            <div key={sev.key} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="inline-flex items-center gap-1.5 font-semibold guard-body">
                                                        <span className={`w-2 h-2 rounded-full ${sev.dot}`} />
                                                        {sev.label}
                                                    </span>
                                                    <span className="font-bold guard-ink tabular-nums">
                                                        {val} <span className="font-normal guard-muted">({pct}%)</span>
                                                    </span>
                                                </div>
                                                <div className={`h-2 rounded-full overflow-hidden ${sev.track}`}>
                                                    <div
                                                        className="h-full rounded-full transition-all duration-300"
                                                        style={{ width: `${pct}%`, backgroundColor: sev.color }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </section>

            {/* Right: Camera Health + Visitor Desk Summary */}
            <section className="guard-card lg:col-span-5 flex flex-col" aria-label="Giám sát camera và khách tại cổng">
                <div className="guard-card-head flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span
                            className="guard-head-badge"
                            style={{ background: 'linear-gradient(135deg, #0d9488 0%, #10b981 100%)' }}
                        >
                            <Camera className="w-4 h-4" />
                        </span>
                        <div>
                            <h2 className="guard-card-title">Hệ thống Camera & Khách</h2>
                            <p className="guard-card-subtitle">Tình trạng thiết bị giám sát và khách trong ngày</p>
                        </div>
                    </div>
                    {camOnlineRatio != null && (
                        <span
                            className={`px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums border ${
                                camOffline === 0
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-amber-50 border-amber-200 text-amber-700'
                            }`}
                        >
                            {camOnlineRatio}% Online
                        </span>
                    )}
                </div>

                <div className="p-5 space-y-5 flex-1 flex flex-col justify-between">
                    {/* Camera Health */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-bold uppercase tracking-wider guard-muted">Trạng thái Camera</span>
                            <div className="flex items-center gap-3">
                                <Link to="/guard/live" className="font-bold guard-brand-link no-underline inline-flex items-center gap-1">
                                    <Video className="w-3.5 h-3.5" /> Trực tiếp
                                </Link>
                                <Link to="/guard/camera-layout" className="font-bold guard-brand-link no-underline inline-flex items-center gap-1">
                                    <MapIcon className="w-3.5 h-3.5" /> Sơ đồ
                                </Link>
                            </div>
                        </div>

                        {camTotal > 0 ? (
                            <>
                                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                                    {camOnline > 0 && (
                                        <div
                                            className="h-full bg-emerald-500"
                                            style={{ width: `${(camOnline / camTotal) * 100}%` }}
                                            title={`Tốt: ${camOnline}`}
                                        />
                                    )}
                                    {camWeak > 0 && (
                                        <div
                                            className="h-full bg-amber-400"
                                            style={{ width: `${(camWeak / camTotal) * 100}%` }}
                                            title={`Tín hiệu yếu: ${camWeak}`}
                                        />
                                    )}
                                    {camOffline > 0 && (
                                        <div
                                            className="h-full bg-rose-500"
                                            style={{ width: `${(camOffline / camTotal) * 100}%` }}
                                            title={`Mất kết nối: ${camOffline}`}
                                        />
                                    )}
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-2.5 py-2 text-center">
                                        <p className="text-base font-extrabold text-emerald-700 tabular-nums leading-none">{camOnline}</p>
                                        <p className="text-[11px] font-semibold text-emerald-700/85 mt-1">Tốt</p>
                                    </div>
                                    <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-2.5 py-2 text-center">
                                        <p className="text-base font-extrabold text-amber-700 tabular-nums leading-none">{camWeak}</p>
                                        <p className="text-[11px] font-semibold text-amber-700/85 mt-1">Yếu</p>
                                    </div>
                                    <div className="rounded-xl bg-rose-50/80 border border-rose-200/80 px-2.5 py-2 text-center">
                                        <p className="text-base font-extrabold text-rose-700 tabular-nums leading-none">{camOffline}</p>
                                        <p className="text-[11px] font-semibold text-rose-700/85 mt-1">Mất kết nối</p>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <p className="text-xs guard-muted py-3 px-3 rounded-xl bg-slate-50 border border-slate-200/80">
                                Chưa có dữ liệu trạng thái camera HGVision.
                            </p>
                        )}
                    </div>

                    {/* Visitor Desk Summary */}
                    <div className="space-y-3 pt-4 border-t border-slate-100">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-bold uppercase tracking-wider guard-muted inline-flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-sky-700" />
                                Khách làm việc hôm nay
                            </span>
                            <Link to="/guard/visitors/desk" className="font-bold guard-brand-link no-underline inline-flex items-center gap-0.5">
                                Quầy khách <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {kpis.map((item) => (
                                <Link
                                    key={item.key}
                                    to="/guard/visitors/desk"
                                    className={`no-underline rounded-xl border px-2.5 py-2 text-center hover:shadow-sm transition-shadow ${item.cls}`}
                                >
                                    <p className="text-lg font-extrabold tabular-nums leading-none">{item.value}</p>
                                    <p className="text-[11px] font-semibold opacity-85 mt-1 truncate">{item.label}</p>
                                </Link>
                            ))}
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
};

export default GuardAnalyticsRow;
