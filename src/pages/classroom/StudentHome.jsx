import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    AlertCircle,
    BookOpen,
    CalendarDays,
    CheckCircle2,
    RefreshCw,
    ScanFace,
    TrendingUp,
} from 'lucide-react';
import {
    fetchClassAttendanceClasses,
    fetchClassSessions,
    fetchStudentAttendanceReport,
} from '../../service/classAttendanceService';
import DashboardBanner from '../../components/common/DashboardBanner';
import { useFaceStatus } from '../../components/biometric/FaceMenuItem';
import StudentScheduleCard from './components/StudentScheduleCard';
import StudentAttendanceCard from './components/StudentAttendanceCard';
import StudentRecentAttendanceCard from './components/StudentRecentAttendanceCard';
import './StudentHome.css';

const UPCOMING_DAYS = 14;

const toDateKey = (date) => (
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const formatTodayVi = (date = new Date()) => {
    const raw = date.toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
};

const StudentHome = () => {
    const [weekReport, setWeekReport] = useState(null);
    const [monthReport, setMonthReport] = useState(null);
    const [classes, setClasses] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [attendanceMode, setAttendanceMode] = useState('week');

    const faceStatus = useFaceStatus();
    const todayKey = toDateKey(new Date());

    const loadDashboard = useCallback(async ({ silent = false } = {}) => {
        if (silent) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setLoadError('');

        const until = new Date();
        until.setDate(until.getDate() + UPCOMING_DAYS - 1);

        const [weekRes, monthRes, classesRes, sessionsRes] = await Promise.allSettled([
            fetchStudentAttendanceReport({ mode: 'week', self: true }),
            fetchStudentAttendanceReport({ mode: 'month', self: true }),
            fetchClassAttendanceClasses(),
            fetchClassSessions(todayKey, toDateKey(until)),
        ]);

        if (weekRes.status === 'fulfilled') {
            setWeekReport(weekRes.value || null);
        }
        if (monthRes.status === 'fulfilled') {
            setMonthReport(monthRes.value || null);
        }
        if (classesRes.status === 'fulfilled') {
            setClasses(Array.isArray(classesRes.value) ? classesRes.value : []);
        }
        if (sessionsRes.status === 'fulfilled') {
            setSessions(Array.isArray(sessionsRes.value) ? sessionsRes.value : []);
        }

        const results = [weekRes, monthRes, classesRes, sessionsRes];
        if (results.every((res) => res.status === 'rejected')) {
            setLoadError('Không thể tải dữ liệu học tập. Vui lòng kiểm tra kết nối và thử lại.');
        } else if (classesRes.status === 'rejected' || sessionsRes.status === 'rejected') {
            setLoadError('Không thể tải một phần lịch học hoặc lớp học phần.');
        }

        setLoading(false);
        setRefreshing(false);
    }, [todayKey]);

    useEffect(() => {
        let active = true;
        const run = async () => {
            if (!active) return;
            await loadDashboard();
        };
        run();
        const handleUpdated = () => {
            if (active) {
                loadDashboard({ silent: true });
            }
        };
        window.addEventListener('class-attendance-updated', handleUpdated);
        return () => {
            active = false;
            window.removeEventListener('class-attendance-updated', handleUpdated);
        };
    }, [loadDashboard]);

    const upcomingSessions = useMemo(
        () => [...sessions]
            .filter((s) => s.date >= todayKey)
            .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.startTime || '').localeCompare(b.startTime || '')),
        [sessions, todayKey],
    );

    const todayCount = useMemo(
        () => upcomingSessions.filter((s) => s.date === todayKey).length,
        [upcomingSessions, todayKey],
    );

    const activeReport = attendanceMode === 'month' ? monthReport : weekReport;
    const summary = activeReport?.summary || {};
    const totalSessions = Number(summary.totalSessions || 0);
    const attendedCount = Number(summary.attended || 0);
    const attendanceRate = Number(summary.attendanceRate ?? 0);
    const periodLabel = attendanceMode === 'month' ? 'Tháng này' : 'Tuần này';

    return (
        <div className="stu-home-root max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            <h1 className="sr-only">Trang chủ sinh viên</h1>
            <DashboardBanner roleName="Sinh viên" compact />

            {/* Context Status Strip */}
            <div className="stu-context-bar px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold stu-ink">
                        <CalendarDays className="w-4 h-4 text-sky-600" />
                        {formatTodayVi()}
                    </span>
                    <span className="hidden sm:inline text-slate-300">•</span>
                    <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold border ${
                            todayCount > 0
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                    >
                        {todayCount > 0 ? `${todayCount} buổi học hôm nay` : 'Hôm nay chưa có lịch học'}
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {faceStatus && (
                        <Link
                            to="/student/face-register"
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border no-underline transition-colors ${
                                faceStatus.needsAction
                                    ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                        >
                            <ScanFace className="w-3.5 h-3.5" />
                            <span>Khuôn mặt: {faceStatus.label}</span>
                        </Link>
                    )}

                    <button
                        type="button"
                        onClick={() => loadDashboard({ silent: true })}
                        disabled={loading || refreshing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold stu-body bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                        <span>Làm mới</span>
                    </button>
                </div>
            </div>

            {loadError && (
                <div
                    role="alert"
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-rose-200 bg-rose-50 text-xs text-rose-800 font-medium"
                >
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                        <span>{loadError}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => loadDashboard()}
                        className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer shrink-0"
                    >
                        Thử lại
                    </button>
                </div>
            )}

            {/* Color-coded KPI Row */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Chỉ số học tập sinh viên">
                <div className="stu-kpi-card" data-tone="blue">
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                            <p className="stu-kpi-label">Môn đang học</p>
                            <p className="stu-kpi-value">{loading ? '—' : classes.length}</p>
                            <p className="text-xs stu-muted">
                                {classes.length > 0 ? 'Lớp học phần đã đồng bộ' : 'Chưa có lớp học phần'}
                            </p>
                        </div>
                        <span className="stu-kpi-icon w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0">
                            <BookOpen className="w-5 h-5" />
                        </span>
                    </div>
                </div>

                <div className="stu-kpi-card" data-tone="violet">
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                            <p className="stu-kpi-label">Buổi học hôm nay</p>
                            <p className="stu-kpi-value">{loading ? '—' : todayCount}</p>
                            <p className="text-xs stu-muted">
                                {upcomingSessions.length > 0
                                    ? `${upcomingSessions.length} buổi trong ${UPCOMING_DAYS} ngày tới`
                                    : 'Không có lịch sắp tới'}
                            </p>
                        </div>
                        <span className="stu-kpi-icon w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0">
                            <CalendarDays className="w-5 h-5" />
                        </span>
                    </div>
                </div>

                <div className="stu-kpi-card" data-tone="emerald">
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                            <p className="stu-kpi-label">Đã điểm danh</p>
                            <p className="stu-kpi-value">{loading ? '—' : attendedCount}</p>
                            <p className="text-xs stu-muted">
                                {`${totalSessions} buổi · ${periodLabel}`}
                            </p>
                        </div>
                        <span className="stu-kpi-icon w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-5 h-5" />
                        </span>
                    </div>
                </div>

                <div
                    className="stu-kpi-card"
                    data-tone={totalSessions > 0 && attendanceRate < 70 ? 'rose' : 'amber'}
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                            <p className="stu-kpi-label">Tỷ lệ chuyên cần</p>
                            <p className="stu-kpi-value">{loading ? '—' : `${attendanceRate}%`}</p>
                            <p className="text-xs stu-muted">
                                {`${periodLabel} · ${Number(summary.onTime || 0)} đúng giờ`}
                            </p>
                        </div>
                        <span className="stu-kpi-icon w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0">
                            <TrendingUp className="w-5 h-5" />
                        </span>
                    </div>
                </div>
            </section>

            {/* Balanced Dashboard Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <div className="xl:col-span-7 min-w-0">
                    <StudentScheduleCard
                        sessions={upcomingSessions}
                        todayKey={todayKey}
                        upcomingDays={UPCOMING_DAYS}
                        loading={loading}
                    />
                </div>

                <div className="xl:col-span-5 space-y-5 min-w-0">
                    <StudentAttendanceCard
                        mode={attendanceMode}
                        onModeChange={setAttendanceMode}
                        weekReport={weekReport}
                        monthReport={monthReport}
                        loading={loading}
                    />
                    <StudentRecentAttendanceCard
                        entries={monthReport?.entries || []}
                        loading={loading}
                    />
                </div>
            </div>
        </div>
    );
};

export default StudentHome;
