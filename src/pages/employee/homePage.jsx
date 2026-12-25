import LoadingState from '../../components/common/LoadingState';
import PersonalAttendancePoints, { usePersonalAttendancePoints } from './PersonalAttendancePoints';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import CalendarRangePresets, { calendarRange } from '../../components/common/CalendarRangePresets';
import './PersonalStatistics.css';
import StatisticGrid from '../../components/common/StatisticGrid';
import StatisticCard from '../../components/common/StatisticCard';
import { AlertCircle, BarChart2, Award, Calendar, CheckCircle, Clock, TrendingUp, User, Video } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, Label } from 'recharts';
import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';

import DashboardBanner from '../../components/common/DashboardBanner';
import EmployeeTodayOverview from './EmployeeTodayOverview';
import { getPendingMeetingRequests } from '../../service/managerServices';
import { getCurrentUser } from '../../service/authService';
import { getMyAttendanceStats } from '../../service/employeeServices';
import ReportExportAction from '../../components/common/ReportExportAction';
import { downloadReport } from '../../utils/exportExcel';
import { buildPersonalStatsReport } from '../../utils/attendanceExport';

const PIE_COLORS = ['#22c55e', '#f59e0b', '#ef4444'];

const containerVariants = {
    hidden: { opacity: 0 },
    show: {
        opacity: 1,
        transition: { staggerChildren: 0.08 }
    }
};

const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 100 } }
};

const EmployeeHomePage = ({ view = 'overview' }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const [successToast, setSuccessToast] = useState('');
    useEffect(() => {
        if (location.state?.successMessage) {
            setSuccessToast(location.state.successMessage);
            // Clear the state so it doesn't show again on refresh
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [location, navigate]);

    useEffect(() => {
        if (successToast) {
            const timer = setTimeout(() => {
                setSuccessToast('');
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [successToast]);

    const activeTab = view;

    // Văn thư đơn vị (quyền meeting_request.read cấp theo cờ is_unit_clerk): đếm lịch đơn vị đang chờ duyệt.
    const [pendingApprovals, setPendingApprovals] = useState(null); // null = không phải văn thư
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const me = await getCurrentUser();
                if (!alive || !me?.data?.permissions?.includes('meeting_request.read')) return;
                const res = await getPendingMeetingRequests({ approvalStatus: 'pending' });
                if (alive) setPendingApprovals(res?.success ? (res.meta?.total ?? (res.data || []).length) : 0);
            } catch {
                // bỏ qua: không hiện thẻ
            }
        })();
        return () => { alive = false; };
    }, []);

    // Analytics tab state
    const [analyticsRange, setAnalyticsRange] = useState(() => calendarRange('month'));
    const analyticsRangeError = !analyticsRange.from || !analyticsRange.to
        ? 'Vui lòng chọn đủ từ ngày và đến ngày.'
        : analyticsRange.from > analyticsRange.to ? 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.' : null;
    const [analyticsData, setAnalyticsData] = useState(null);
    // Bắt đầu ở trạng thái loading để tab thống kê không nhấp nháy khoảng trắng trước khi fetch xong.
    const [analyticsLoading, setAnalyticsLoading] = useState(true);
    const [analyticsError, setAnalyticsError] = useState(null);
    const pointsReport = usePersonalAttendancePoints(analyticsRange.from, analyticsRange.to, activeTab === 'analytics' && !analyticsRangeError);




    // Lazy-load analytics khi chuyển sang tab analytics
    useEffect(() => {
        if (activeTab !== 'analytics' || analyticsRangeError) return;
        let isMounted = true;
        setAnalyticsLoading(true);
        setAnalyticsError(null);
        getMyAttendanceStats({ preset: 'custom', from: analyticsRange.from, to: analyticsRange.to })
            .then(res => {
                if (!isMounted) return;
                if (res?.success && res.data) {
                    // BE trả KPI lồng trong `summary` (xem PersonalStatsResponseDto),
                    // và tên field lệch với FE cho recentLate — chuẩn hóa về flat shape
                    // mà phần render bên dưới đang dùng.
                    const d = res.data;
                    const summary = d.summary || {};
                    setAnalyticsData({
                        ...d,
                        onTimeRate: summary.onTimeRate ?? 0,
                        totalRequired: summary.totalRequired ?? 0,
                        onTimeCount: summary.onTimeCount ?? 0,
                        lateCount: summary.lateCount ?? 0,
                        absentCount: summary.absentCount ?? 0,
                        recentLate: (d.recentLate || []).map(item => ({
                            meetingTitle: item.meetingTitle,
                            scheduledTime: item.scheduledStartTime,
                            checkinTime: item.checkInTime,
                            lateMinutes: item.lateMinutes,
                        })),
                    });
                } else {
                    setAnalyticsData(null);
                    setAnalyticsError(res?.message || 'Không thể tải dữ liệu thống kê.');
                }
            })
            .catch(err => {
                if (!isMounted) return;
                setAnalyticsData(null);
                setAnalyticsError(err?.error?.message || err?.message || 'Lỗi kết nối khi tải thống kê.');
            })
            .finally(() => { if (isMounted) setAnalyticsLoading(false); });
        return () => { isMounted = false; };
    }, [activeTab, analyticsRange.from, analyticsRange.to, analyticsRangeError]);

    // Derived analytics values
    const analyticsPieData = useMemo(() => {
        if (!analyticsData) return [];
        return [
            { name: 'Đúng giờ', value: analyticsData.onTimeCount ?? 0, color: PIE_COLORS[0] },
            { name: 'Đi muộn', value: analyticsData.lateCount ?? 0, color: PIE_COLORS[1] },
            { name: 'Vắng mặt', value: analyticsData.absentCount ?? 0, color: PIE_COLORS[2] },
        ];
    }, [analyticsData]);

    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-6"
        >
            {/* Success Toast */}
            <AnimatePresence>
                {successToast && (
                    <motion.div
                        initial={{ opacity: 0, y: -50, scale: 0.9, x: '-50%' }}
                        animate={{ opacity: 1, y: 16, scale: 1, x: '-50%' }}
                        exit={{ opacity: 0, y: -20, scale: 0.9, x: '-50%' }}
                        className="fixed top-4 left-1/2 z-50 px-5 py-3 bg-emerald-50 border border-emerald-200 rounded-2xl shadow-xl flex items-center gap-3 text-emerald-800 text-sm font-semibold"
                    >
                        <CheckCircle className="w-5 h-5 text-emerald-600 animate-bounce" />
                        <span>{successToast}</span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Banner Greeting */}
            <motion.div variants={itemVariants}>
                {activeTab === 'analytics' ? <div className="personal-stats-header">
                    <div className="min-w-0 flex-[1_1_260px]">
                        <h1 data-page-title className="text-midnight-indigo">Thống kê cá nhân</h1>
                        <p data-page-description className="text-slate-blue">Theo dõi việc tham dự, đi muộn và vắng mặt trong các cuộc họp bắt buộc của bạn.</p>
                    </div>
                    <ReportExportAction forceStandard format="xlsx" label="Xuất Excel"
                        disabled={!!analyticsRangeError || analyticsLoading || pointsReport.loading || !analyticsData || !pointsReport.data}
                        onClick={() => downloadReport(buildPersonalStatsReport({ from: analyticsRange.from, to: analyticsRange.to, stats: analyticsData, points: pointsReport.data }))}
                        filterSummary={[`Thời gian: ${analyticsRange.from.split('-').reverse().join('/')} đến ${analyticsRange.to.split('-').reverse().join('/')}`]} />
                </div> : <DashboardBanner roleName="Employee" compact titleAs="h1" />}
            </motion.div>

            <AnimatePresence mode="wait">
                {activeTab === 'overview' ? (
                    <motion.div
                        key="overview-tab"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-8"
                    >
                        <EmployeeTodayOverview pendingApprovals={pendingApprovals} />
                    </motion.div>
                ) : (
                    <motion.div
                        key="analytics-tab"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-5"
                    >
                        <FilterBar forceStandard variant="card" className="personal-stats-filters">
                            <CalendarRangePresets from={analyticsRange.from} to={analyticsRange.to} onChange={setAnalyticsRange} />
                            <FilterField label="Từ ngày"><input type="date" value={analyticsRange.from} max={analyticsRange.to || undefined}
                                onChange={e => setAnalyticsRange(prev => ({ ...prev, from: e.target.value }))} /></FilterField>
                            <FilterField label="Đến ngày"><input type="date" value={analyticsRange.to} min={analyticsRange.from || undefined}
                                onChange={e => setAnalyticsRange(prev => ({ ...prev, to: e.target.value }))} /></FilterField>
                        </FilterBar>
                        {analyticsRangeError && <p role="alert" className="text-sm text-red-600">{analyticsRangeError}</p>}

                        {!analyticsRangeError && <div className="space-y-4">
                            <div className="personal-stats-section-heading">
                                <h2>Tổng quan tham dự</h2>
                                <p data-ui-text="secondary">Số liệu trong khoảng thời gian đang chọn.</p>
                            </div>
                            <StatisticGrid forceStandard columns={4}>
                                <StatisticCard label="Cuộc họp đã tham gia" icon={Calendar} loading={analyticsLoading}
                                    value={analyticsData ? analyticsData.onTimeCount + analyticsData.lateCount : '—'}
                                    helper={analyticsData ? `Trên ${analyticsData.totalRequired} cuộc họp bắt buộc` : 'Chưa tải được dữ liệu tham dự'} />
                                <StatisticCard label="Tổng điểm chuyên cần" icon={Award} loading={pointsReport.loading}
                                    value={pointsReport.data?.summary?.totalPoints ?? '—'}
                                    tone={pointsReport.data?.summary?.totalPoints < 0 ? 'danger' : 'default'}
                                    helper={pointsReport.error ? 'Chưa tải được điểm' : 'Theo quy định chuyên cần cuộc họp'} />
                                <StatisticCard label="Lần đi muộn" icon={Clock} loading={analyticsLoading}
                                    value={analyticsData?.lateCount ?? '—'} tone="warning" />
                                <StatisticCard label="Lần vắng mặt" icon={User} loading={analyticsLoading}
                                    value={analyticsData?.absentCount ?? '—'} tone="danger" />
                            </StatisticGrid>
                        </div>}

                        {analyticsRangeError ? null : analyticsLoading ? (
                            <LoadingState compact />
                        ) : analyticsError ? (
                            <div role="alert" className="flex flex-col items-center justify-center min-h-[360px] bg-white rounded-2xl border border-platinum-tint shadow-sm p-10 text-center">
                                <AlertCircle className="w-10 h-10 text-red-400 mb-3" />
                                <h3 className="text-sm font-bold text-midnight-indigo mb-1">Không thể tải thống kê</h3>
                                <p className="text-xs text-slate-blue max-w-xs leading-relaxed mb-5">{analyticsError}</p>
                                <button
                                    type="button"
                                    onClick={() => navigate('/employee/recordings')}
                                    className="px-5 py-2.5 bg-action-blue text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2"
                                >
                                    <Video className="w-4 h-4" />
                                    Xem bản ghi cuộc họp
                                </button>
                            </div>
                        ) : analyticsData?.totalRequired === 0 ? (
                            <div className="flex flex-col items-center justify-center min-h-[360px] bg-white rounded-2xl border border-platinum-tint shadow-sm p-10 text-center">
                                <BarChart2 className="w-10 h-10 text-slate-blue/30 mb-3" />
                                <h3 className="text-sm font-bold text-midnight-indigo mb-1">Chưa có dữ liệu trong kỳ này</h3>
                                <p className="text-xs text-slate-blue max-w-xs leading-relaxed">Bạn chưa có cuộc họp bắt buộc nào trong kỳ được chọn.</p>
                            </div>
                        ) : analyticsData ? (
                            <div className="space-y-5">
                                {analyticsData.graceMinutes != null && (
                                    <p data-ui-text="secondary" className="personal-stats-method">
                                        Tỷ lệ đúng giờ tính theo thời gian điểm danh, cho phép muộn tối đa {analyticsData.graceMinutes} phút.
                                        Điểm chuyên cần bên dưới được tính theo quy định và kết quả điểm danh đã ghi nhận.
                                    </p>
                                )}
                                <div className="personal-stats-charts">
                                    <section className="personal-stats-chart">
                                        <h3>Kết quả tham dự của bạn</h3>
                                        <p data-ui-text="secondary">Số lượt đúng giờ, đi muộn và vắng mặt trong khoảng đã chọn.</p>
                                        <ResponsiveContainer width="100%" height={220} minWidth={0} debounce={100}>
                                            <PieChart>
                                                <Pie isAnimationActive={false} data={analyticsPieData} cx="50%" cy="50%" innerRadius={60} outerRadius={85}
                                                    paddingAngle={analyticsPieData.filter(item => item.value > 0).length > 1 ? 2 : 0} dataKey="value" stroke="none">
                                                    {analyticsPieData.map(item => <Cell key={item.name} fill={item.color} />)}
                                                    <Label position="center" value={`${analyticsData.totalRequired} lượt họp`} style={{ fill: '#144E8C', fontSize: 16, fontWeight: 600 }} />
                                                </Pie>
                                                <Tooltip formatter={(value, name) => [`${value} lượt`, name]} contentStyle={{ fontSize: 14, borderRadius: 8 }} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                        <div className="personal-stats-legend">
                                            {analyticsPieData.map(item => <div key={item.name}>
                                                <span><i style={{ background: item.color }} />{item.name}</span>
                                                <strong>{item.value} lượt · {analyticsData.totalRequired ? Math.round(item.value / analyticsData.totalRequired * 100) : 0}%</strong>
                                            </div>)}
                                        </div>
                                    </section>
                                {/* Weekly attendance within the selected range */}
                                {analyticsData.trend?.length > 0 ? (
                                    <section className="personal-stats-chart">
                                        <h3 className="text-sm font-bold text-midnight-indigo flex items-center gap-2">
                                            <TrendingUp className="w-4 h-4 text-action-blue" />
                                            Chuyên cần của bạn theo tuần
                                        </h3>
                                        <p data-ui-text="secondary">Mỗi cột là một tuần, chỉ tính các cuộc họp trong khoảng đã chọn.</p>
                                        <ResponsiveContainer width="100%" height={280} minWidth={0} debounce={100}>
                                            <BarChart data={analyticsData.trend} margin={{ left: 0, right: 16, top: 16, bottom: 8 }}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                                <XAxis
                                                    dataKey="period"
                                                    tickFormatter={(v) => { try { const d = new Date(v); return `${d.getDate()}/${d.getMonth() + 1}`; } catch { return v; } }}
                                                    tick={{ fontSize: 12, fill: '#64748b' }}
                                                />
                                                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} label={{ value: 'Lượt họp', angle: -90, position: 'insideLeft', fontSize: 12, fill: '#64748b' }} />
                                                <Tooltip formatter={(value, name) => [`${value} lượt`, name]}
                                                    labelFormatter={(l) => { try { return `Tuần bắt đầu ${new Date(l).toLocaleDateString('vi-VN')}`; } catch { return l; } }}
                                                    contentStyle={{ fontSize: 14, borderRadius: 8, border: '1px solid #e2e8f0' }}
                                                />
                                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                                <Bar isAnimationActive={false} dataKey="onTimeCount" name="Đúng giờ" stackId="a" fill="#22c55e" />
                                                <Bar isAnimationActive={false} dataKey="lateCount" name="Đi muộn" stackId="a" fill="#f59e0b" />
                                                <Bar isAnimationActive={false} dataKey="absentCount" name="Vắng mặt" stackId="a" fill="#ef4444" radius={[3, 3, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </section>
                                ) : <section className="personal-stats-chart"><h3>Chuyên cần của bạn theo tuần</h3><p data-ui-text="body">Chưa có dữ liệu theo tuần trong khoảng đã chọn.</p></section>}
                                </div>

                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center min-h-[360px] bg-white rounded-2xl border border-platinum-tint shadow-sm p-10 text-center">
                                <BarChart2 className="w-10 h-10 text-slate-blue/30 mb-3" />
                                <h3 className="text-sm font-bold text-midnight-indigo mb-1">Chưa có dữ liệu thống kê</h3>
                                <p className="text-xs text-slate-blue max-w-xs leading-relaxed">Chọn một kỳ khác hoặc quay lại sau khi bạn đã tham dự cuộc họp.</p>
                            </div>
                        )}
                        {!analyticsRangeError && <PersonalAttendancePoints from={analyticsRange.from} to={analyticsRange.to} report={pointsReport} />}
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default EmployeeHomePage;
