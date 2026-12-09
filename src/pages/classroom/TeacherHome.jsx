import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    AlertTriangle, Calendar, CalendarDays, CheckCircle2, DoorOpen,
    GraduationCap, RefreshCw, ScanFace, UserCheck, Users,
} from 'lucide-react';
import {
    fetchAttendanceWarnings,
    fetchClassAttendanceClasses,
    fetchClassAttendanceSummary,
    fetchClassSessions,
    fetchTeacherClassAttendanceReport,
} from '../../service/classAttendanceService';
import { getEmployeeSummary } from '../../service/campusService';
import { useFaceStatus } from '../../components/biometric/FaceMenuItem';
import DashboardBanner from '../../components/common/DashboardBanner';
import TeacherSessionsCard from './components/TeacherSessionsCard';
import TeacherClassStatsCard from './components/TeacherClassStatsCard';
import TeacherWarningsCard from './components/TeacherWarningsCard';
import TeacherPersonalActivityCard from './components/TeacherPersonalActivityCard';
import './TeacherHome.css';

const TZ = 'Asia/Ho_Chi_Minh';
const hhmm = (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: TZ });

const toDateKey = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const EMPTY_SUMMARY = { total: 0, checkedIn: 0, late: 0, left: 0, missing: 0 };

const TeacherKpiTile = ({ icon: Icon, label, value, helper, tone, to, loading }) => {
    const body = (
        <div className="tch-kpi-card h-full flex flex-col justify-between gap-3" data-tone={tone}>
            <div className="flex items-start justify-between gap-3">
                <span className="tch-kpi-label">{label}</span>
                <span className="tch-kpi-icon w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
            </div>
            <div>
                {loading ? (
                    <div className="h-8 w-16 rounded-lg bg-slate-100 animate-pulse" />
                ) : (
                    <p className="tch-kpi-value">{value}</p>
                )}
                <p className="text-xs tch-muted mt-1.5 line-clamp-1">{helper}</p>
            </div>
        </div>
    );
    return to ? <Link to={to} className="no-underline block h-full">{body}</Link> : body;
};

/** Trang chủ GV: lớp thật (/classes), buổi dạy thật (/sessions), thống kê chuyên cần (/report, /warnings) và hoạt động cá nhân. */
const TeacherHome = () => {
    const faceInfo = useFaceStatus();
    const todayKey = toDateKey(new Date());
    const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()));
    const [classes, setClasses] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [summaries, setSummaries] = useState({});
    const [report, setReport] = useState(null);
    const [warnings, setWarnings] = useState(null);
    const [campusSummary, setCampusSummary] = useState(null);

    const [loadingSessions, setLoadingSessions] = useState(false);
    const [loadingInsights, setLoadingInsights] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState('');

    const loadOverview = useCallback(async ({ isRefresh = false } = {}) => {
        if (isRefresh) setRefreshing(true);
        else setLoadingInsights(true);

        const [clsRes, repRes, warnRes, empRes] = await Promise.allSettled([
            fetchClassAttendanceClasses({ source: 'uel_api' }),
            fetchTeacherClassAttendanceReport({
                classId: 'all',
                mode: 'month',
                anchorDate: toDateKey(new Date()),
                source: 'uel_api',
                include: 'trend',
            }),
            fetchAttendanceWarnings(),
            getEmployeeSummary({ skipToast: true }),
        ]);

        if (clsRes.status === 'fulfilled') {
            setClasses(Array.isArray(clsRes.value) ? clsRes.value : []);
        } else {
            setLoadError(clsRes.reason?.message || 'Không tải được danh sách lớp.');
        }

        if (repRes.status === 'fulfilled') setReport(repRes.value || null);
        if (warnRes.status === 'fulfilled') setWarnings(warnRes.value || null);
        if (empRes.status === 'fulfilled' && empRes.value?.success) setCampusSummary(empRes.value.data || null);

        setLoadingInsights(false);
        setRefreshing(false);
    }, []);

    const loadDaySessions = useCallback(async (targetDate) => {
        setLoadingSessions(true);
        try {
            const data = await fetchClassSessions(targetDate, targetDate);
            const daySessions = Array.isArray(data) ? data : [];
            const classIds = [...new Set(daySessions.map((session) => session.classId))];
            const results = await Promise.all(
                classIds.map((classId) => fetchClassAttendanceSummary(classId, targetDate).catch(() => null)),
            );
            setSessions(daySessions);
            setSummaries(Object.fromEntries(classIds.map((classId, index) => [classId, results[index] || EMPTY_SUMMARY])));
            setLoadError('');
        } catch (err) {
            setSessions([]);
            setSummaries({});
            setLoadError(err?.message || 'Không tải được lịch dạy.');
        } finally {
            setLoadingSessions(false);
        }
    }, []);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    useEffect(() => {
        loadDaySessions(selectedDate);
    }, [selectedDate, loadDaySessions]);

    const handleRefreshAll = () => {
        loadOverview({ isRefresh: true });
        loadDaySessions(selectedDate);
    };

    const selectedDateLabel = new Date(`${selectedDate}T00:00:00`).toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });

    const todayLabel = useMemo(() => {
        const text = new Date().toLocaleDateString('vi-VN', {
            weekday: 'long',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            timeZone: TZ,
        });
        return text.charAt(0).toUpperCase() + text.slice(1);
    }, []);

    const activeSessions = useMemo(() => sessions.filter((session) => session.status !== 'cancelled'), [sessions]);
    const totalStudents = useMemo(() => classes.reduce((sum, klass) => sum + Number(klass.studentCount || 0), 0), [classes]);
    const subjectCount = useMemo(
        () => new Set(classes.map((c) => c.subjectCode || c.subject).filter(Boolean)).size,
        [classes],
    );
    const checkedInToday = Object.values(summaries).reduce((sum, item) => sum + Number(item?.checkedIn || 0), 0);
    const firstStart = activeSessions[0]?.startTime || null;

    const reportRate = report?.totals?.totalSessions > 0 ? report.totals.rate : null;
    const exceededCount = warnings?.summary?.exceeded ?? 0;
    const nearCount = warnings?.summary?.near ?? 0;
    const warningTotal = warnings?.summary ? exceededCount + nearCount : null;

    const gateAccessToday = campusSummary?.gateAccessToday || [];
    const lastGateEvent = gateAccessToday[gateAccessToday.length - 1] || null;

    return (
        <div className="space-y-6 animate-fade-in-up">
            <h1 className="sr-only">Trang chủ giảng viên</h1>
            <DashboardBanner roleName="Giảng viên" compact />

            <div className="tch-home-root space-y-6" data-typography-preserve>
                {loadError && (
                    <div role="alert" className="px-4 py-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700">
                        {loadError}
                    </div>
                )}

                {/* Lecturer Context & Status Strip */}
                <section className="tch-context-bar px-5 py-3.5 flex flex-wrap items-center justify-between gap-3" aria-label="Trạng thái giảng viên">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-xs font-bold tch-ink">
                            <GraduationCap className="w-3.5 h-3.5 text-sky-700" />
                            Giảng viên · {todayLabel}
                        </span>

                        {lastGateEvent ? (
                            <Link
                                to="/teacher/user-journey"
                                className={`no-underline inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${
                                    lastGateEvent.direction === 'enter'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                        : 'bg-orange-50 border-orange-200 text-orange-700'
                                }`}
                            >
                                <span
                                    className={`w-2 h-2 rounded-full ${
                                        lastGateEvent.direction === 'enter' ? 'bg-emerald-500 animate-pulse' : 'bg-orange-500'
                                    }`}
                                />
                                {lastGateEvent.direction === 'enter' ? 'Trong khuôn viên' : 'Đã ra cổng'} · {hhmm(lastGateEvent.accessTime)}
                            </Link>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-medium tch-muted">
                                <DoorOpen className="w-3.5 h-3.5 text-slate-400" />
                                Chưa ghi nhận qua cổng hôm nay
                            </span>
                        )}

                        {faceInfo && (
                            <Link
                                to="/teacher/face-register"
                                className={`no-underline inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${faceInfo.className}`}
                            >
                                <ScanFace className="w-3.5 h-3.5" />
                                FaceID: {faceInfo.label}
                            </Link>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            to="/teacher/attendance"
                            className="no-underline inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold transition-colors"
                        >
                            <UserCheck className="w-3.5 h-3.5" /> Điểm danh lớp
                        </Link>
                        <Link
                            to="/teacher/schedule"
                            className="no-underline inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold tch-body transition-colors"
                        >
                            <Calendar className="w-3.5 h-3.5 text-indigo-600" /> Lịch dạy
                        </Link>
                        <button
                            type="button"
                            onClick={handleRefreshAll}
                            disabled={loadingSessions || refreshing}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold tch-body cursor-pointer transition-colors disabled:opacity-50"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 text-sky-700 ${refreshing ? 'animate-spin' : ''}`} />
                            Làm mới
                        </button>
                    </div>
                </section>

                {/* 4 Color-Coded KPI Tiles */}
                <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Tổng quan giảng dạy">
                    <TeacherKpiTile
                        icon={CalendarDays}
                        label="Buổi dạy trong ngày"
                        value={activeSessions.length}
                        helper={firstStart ? `Bắt đầu từ ${firstStart} · Đã vào ${checkedInToday} SV` : 'Không có lịch dạy ngày này'}
                        tone="blue"
                        to="/teacher/schedule"
                        loading={loadingSessions}
                    />
                    <TeacherKpiTile
                        icon={Users}
                        label="Sĩ số phụ trách"
                        value={totalStudents}
                        helper={`${classes.length} lớp học phần · ${subjectCount} môn học`}
                        tone="violet"
                        to="/teacher/attendance"
                        loading={loadingInsights && classes.length === 0}
                    />
                    <TeacherKpiTile
                        icon={CheckCircle2}
                        label="Chuyên cần tháng này"
                        value={reportRate != null ? `${reportRate}%` : '—'}
                        helper={
                            report?.totals?.totalSessions > 0
                                ? `${report.totals.attended}/${report.totals.totalSessions} lượt có mặt`
                                : `Hôm nay đã điểm danh: ${checkedInToday} lượt`
                        }
                        tone={reportRate != null && reportRate < 80 ? 'amber' : 'emerald'}
                        to="/teacher/attendance-report"
                        loading={loadingInsights && !report}
                    />
                    <TeacherKpiTile
                        icon={AlertTriangle}
                        label="SV cần lưu ý vắng"
                        value={warningTotal ?? '—'}
                        helper={
                            warnings?.summary
                                ? `${exceededCount} vượt ngưỡng · ${nearCount} gần ngưỡng`
                                : 'Theo dõi sinh viên vắng học kỳ'
                        }
                        tone={exceededCount > 0 ? 'rose' : 'amber'}
                        to="/teacher/attendance-report"
                        loading={loadingInsights && !warnings}
                    />
                </section>

                {/* Main 12-Column Teaching & Activity Grid */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Left Column: Today's Sessions + Class Attendance Charts */}
                    <div className="xl:col-span-7 space-y-6 min-w-0">
                        <TeacherSessionsCard
                            sessions={sessions}
                            summaries={summaries}
                            selectedDate={selectedDate}
                            todayKey={todayKey}
                            selectedDateLabel={selectedDateLabel}
                            onDateChange={setSelectedDate}
                            loading={loadingSessions}
                        />

                        <TeacherClassStatsCard
                            report={report}
                            loading={loadingInsights}
                        />
                    </div>

                    {/* Right Column: Student Warnings + Personal Meetings & Campus Movement */}
                    <div className="xl:col-span-5 space-y-6 min-w-0">
                        <TeacherWarningsCard
                            warnings={warnings}
                            loading={loadingInsights}
                        />

                        <TeacherPersonalActivityCard />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TeacherHome;
