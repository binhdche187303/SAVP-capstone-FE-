import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Calendar, Car, CheckCircle2, ClipboardCheck, Clock,
    DoorOpen, Navigation, RefreshCw, ScanFace,
} from 'lucide-react';
import { getMyAttendanceStats, getMyMeetingHistory, getMySchedule } from '../../service/employeeServices';
import { getEmployeeSummary, getMyUserJourney } from '../../service/campusService';
import { getMyPenaltyReport, getUserPresence } from '../../service/managerServices';
import { MEETING_APPROVALS_ENABLED, MEETING_BOOKING_ENABLED, MEETING_FEATURES_ENABLED } from '../../config/featureFlags';
import { useFaceStatus } from '../../components/biometric/FaceMenuItem';
import { calendarRange } from '../../components/common/CalendarRangePresets';
import { coversDay } from '../../utils/meetingDays';
import { buildJourneyRows, typeOf } from '../shared/journeyRows';
import EmployeeUpcomingMeetingsCard, { phaseOf, untilText } from './components/EmployeeUpcomingMeetingsCard';
import EmployeeMeetingHistoryCard from './components/EmployeeMeetingHistoryCard';
import EmployeeAttendanceCard from './components/EmployeeAttendanceCard';
import EmployeeCampusJourneyCard from './components/EmployeeCampusJourneyCard';
import './EmployeeHome.css';
import useAreaBase from './components/useAreaBase';
import { meetingPlace } from '../../utils/meetingPlace';

const TZ = 'Asia/Ho_Chi_Minh';
const hhmm = (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
const listOf = (v) => (Array.isArray(v) ? v : v?.items || v?.data || []);

const getStoredUser = () => {
    try {
        return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
        return null;
    }
};

const mapMeeting = (m) => ({
    id: m.meetingId || m.id || m._id,
    title: m.title || m.meetingTitle || 'Không có tiêu đề',
    room: meetingPlace(m),
    host: m.host?.fullName || m.host?.full_name || m.hostName || m.host_name || '',
    startTime: m.startTime || m.start_time,
    endTime: m.endTime || m.end_time,
    recordingEnabled: m.recordingEnabled || m.is_recording_enabled || false,
    calendarType: m.calendarType || m.calendar_type || null,
    userRole: m.userRole || m.user_role || null,
    status: m.status?.toLowerCase() || 'scheduled',
});

const KpiTile = ({ label, value, helper, icon: Icon, tone, to, loading }) => {
    const content = (
        <div className="emp-kpi-card h-full flex flex-col justify-between gap-3" data-tone={tone}>
            <div className="flex items-start justify-between gap-3">
                <span className="emp-kpi-label">{label}</span>
                <span className="emp-kpi-icon w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                </span>
            </div>
            <div>
                {loading ? (
                    <div className="h-8 w-16 rounded-lg bg-slate-100 animate-pulse" />
                ) : (
                    <p className="emp-kpi-value">{value}</p>
                )}
                <p className="text-xs emp-muted mt-1.5 line-clamp-1">{helper}</p>
            </div>
        </div>
    );
    return to ? <Link to={to} className="no-underline block h-full">{content}</Link> : content;
};

const EmployeeTodayOverview = ({ pendingApprovals = null }) => {
    const area = useAreaBase();
    const navigate = useNavigate();
    const faceInfo = useFaceStatus();
    const [now, setNow] = useState(() => new Date());

    const [meetings, setMeetings] = useState([]);
    const [meetingsError, setMeetingsError] = useState(false);
    const [history, setHistory] = useState([]);
    const [journeyRows, setJourneyRows] = useState([]);
    const [journeyError, setJourneyError] = useState(false);
    const [attendanceStats, setAttendanceStats] = useState(null);
    const [penaltySummary, setPenaltySummary] = useState(null);
    const [campusSummary, setCampusSummary] = useState(null);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [meetingFilter, setMeetingFilter] = useState('all'); // 'all' | 'today' | 'week'
    const [journeyScope, setJourneyScope] = useState('today'); // 'today' | 'week'

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    const loadDashboard = useCallback(async ({ isRefresh = false } = {}) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        const todayKeyStr = dayKey(new Date());
        const todayVnMidnight = new Date(`${todayKeyStr}T00:00:00+07:00`);
        const sevenDaysAgoStr = dayKey(new Date(todayVnMidnight.getTime() - 6 * 86400000));

        const from = new Date();
        from.setHours(0, 0, 0, 0);
        const to = new Date(from);
        to.setDate(to.getDate() + 7);
        to.setHours(23, 59, 59, 0);

        const monthPeriod = calendarRange('month');
        const currentUser = getStoredUser();
        const myId = currentUser?.id || currentUser?.userId;

        const [schRes, hisRes, jourRes, statsRes, penaltyRes, summaryRes] = await Promise.allSettled([
            getMySchedule(
                { from: from.toISOString(), to: to.toISOString(), view: 'month', status: ['scheduled', 'in_progress', 'completed'] },
                { skipToast: true },
            ),
            getMyMeetingHistory({ page: 1, limit: 8 }, { skipToast: true }),
            getMyUserJourney({ date: sevenDaysAgoStr, to: todayKeyStr }, { skipToast: true }),
            getMyAttendanceStats({ preset: 'month' }, { skipToast: true }),
            getMyPenaltyReport(monthPeriod, { skipToast: true }),
            getEmployeeSummary({ skipToast: true }),
        ]);

        if (schRes.status === 'fulfilled' && schRes.value?.success) {
            setMeetings(
                listOf(schRes.value.data)
                    .map(mapMeeting)
                    .filter((m) => m.startTime)
                    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime)),
            );
            setMeetingsError(false);
        } else {
            setMeetingsError(true);
        }

        if (hisRes.status === 'fulfilled' && hisRes.value?.success) {
            const rawHistory = listOf(hisRes.value.data).slice(0, 8);
            if (myId && rawHistory.length > 0) {
                const presenceResults = await Promise.allSettled(
                    rawHistory.map((item) => getUserPresence(item.meetingId || item.id, myId, { skipToast: true })),
                );
                setHistory(
                    rawHistory.map((item, idx) => {
                        const pres = presenceResults[idx];
                        return {
                            ...item,
                            presence: pres?.status === 'fulfilled' && pres.value?.success ? pres.value.data : null,
                        };
                    }),
                );
            } else {
                setHistory(rawHistory);
            }
        }

        if (jourRes.status === 'fulfilled' && jourRes.value?.success) {
            setJourneyRows(buildJourneyRows(jourRes.value.data?.events || []));
            setJourneyError(false);
        } else {
            setJourneyError(true);
        }

        if (statsRes.status === 'fulfilled' && statsRes.value?.success && statsRes.value.data) {
            setAttendanceStats(statsRes.value.data.summary || null);
        }

        if (penaltyRes.status === 'fulfilled' && penaltyRes.value?.success && penaltyRes.value.data) {
            setPenaltySummary(penaltyRes.value.data.summary || null);
        }

        if (summaryRes.status === 'fulfilled' && summaryRes.value?.success && summaryRes.value.data) {
            setCampusSummary(summaryRes.value.data);
        }

        setLoading(false);
        setRefreshing(false);
    }, []);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const todayKey = dayKey(now);

    const todayMeetings = useMemo(
        () => meetings.filter((m) => coversDay(m, todayKey)),
        [meetings, todayKey],
    );

    const upcomingMeetings = useMemo(
        () => meetings.filter((m) => phaseOf(m, now) !== 'done'),
        [meetings, now],
    );

    const nextMeeting = upcomingMeetings[0] || null;
    const liveTodayCount = useMemo(
        () => todayMeetings.filter((m) => phaseOf(m, now) === 'live').length,
        [todayMeetings, now],
    );

    const todayJourneyRows = useMemo(
        () => journeyRows.filter((r) => dayKey(r.time) === todayKey),
        [journeyRows, todayKey],
    );

    const todayGateCount = todayJourneyRows.filter((r) => typeOf(r) === 'gate').length;
    const todayMeetingCount = todayJourneyRows.filter((r) => typeOf(r) === 'meeting').length;
    const todayZoneCount = todayJourneyRows.filter((r) => typeOf(r) === 'zone').length;

    const gateAccessToday = campusSummary?.gateAccessToday || [];
    const lastGateEvent = gateAccessToday[gateAccessToday.length - 1] || null;
    const vehicleStatus = campusSummary?.vehicleStatus || null;

    const onTimeRate = attendanceStats?.onTimeRate != null ? Math.round(attendanceStats.onTimeRate) : null;
    const totalRequired = attendanceStats?.totalRequired ?? 0;
    const onTimeCount = attendanceStats?.onTimeCount ?? 0;

    const todayLabel = useMemo(() => {
        const text = now.toLocaleDateString('vi-VN', {
            weekday: 'long',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            timeZone: TZ,
        });
        return text.charAt(0).toUpperCase() + text.slice(1);
    }, [now]);

    const todayHelper = useMemo(() => {
        if (loading) return 'Đang đồng bộ lịch họp…';
        if (liveTodayCount > 0) return `${liveTodayCount} cuộc họp đang diễn ra`;
        const nextToday = todayMeetings.find((m) => phaseOf(m, now) === 'upcoming');
        if (nextToday) return `Kế tiếp lúc ${hhmm(nextToday.startTime)}`;
        return todayMeetings.length > 0 ? 'Đã hoàn thành lịch hôm nay' : 'Hôm nay chưa có lịch họp';
    }, [loading, liveTodayCount, todayMeetings, now]);

    const weekHelper = useMemo(() => {
        if (loading) return 'Đang tải lịch 7 ngày…';
        const nextToStart = upcomingMeetings.find((m) => phaseOf(m, now) === 'upcoming');
        if (nextToStart) return `Gần nhất: ${untilText(nextToStart.startTime, now).toLowerCase()}`;
        return upcomingMeetings.length ? 'Chỉ còn cuộc họp đang diễn ra' : 'Không có cuộc họp sắp tới';
    }, [loading, upcomingMeetings, now]);

    const attendanceHelper = useMemo(() => {
        if (loading) return 'Đang tải chuyên cần…';
        if (totalRequired > 0) return `${onTimeCount}/${totalRequired} lượt đúng giờ`;
        return 'Chưa có cuộc họp bắt buộc';
    }, [loading, totalRequired, onTimeCount]);

    const journeyHelper = useMemo(() => {
        if (loading) return 'Đang tải hành trình…';
        return `${todayGateCount} cổng · ${todayMeetingCount} họp · ${todayZoneCount} khu vực`;
    }, [loading, todayGateCount, todayMeetingCount, todayZoneCount]);

    return (
        <div className="emp-home-root space-y-6" data-typography-preserve>
            {/* Live Context & Quick Status Strip */}
            <section className="emp-context-bar px-[20px] py-3.5 flex flex-wrap items-center justify-between gap-3" aria-label="Trạng thái hiện tại">
                <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-xs font-bold emp-ink">
                        <Calendar className="w-3.5 h-3.5 text-sky-700" />
                        {todayLabel}
                    </span>

                    {lastGateEvent ? (
                        <Link
                            to={`${area}/user-journey`}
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
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-medium emp-muted">
                            <DoorOpen className="w-3.5 h-3.5 text-slate-400" />
                            Chưa ghi nhận qua cổng hôm nay
                        </span>
                    )}

                    {faceInfo && (
                        <Link
                            to={`${area}/face-register`}
                            className={`no-underline inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${faceInfo.className}`}
                        >
                            <ScanFace className="w-3.5 h-3.5" />
                            FaceID: {faceInfo.label}
                        </Link>
                    )}

                    {vehicleStatus?.plateNumber && (
                        <Link
                            to={`${area}/my-vehicles`}
                            className="no-underline inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold"
                        >
                            <Car className="w-3.5 h-3.5" />
                            {vehicleStatus.plateNumber}
                        </Link>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    {MEETING_BOOKING_ENABLED && MEETING_FEATURES_ENABLED && (
                        <Link
                            to={`${area}/book`}
                            className="no-underline px-3.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold transition-colors"
                        >
                            + Đăng ký họp
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => loadDashboard({ isRefresh: true })}
                        disabled={loading || refreshing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold emp-body cursor-pointer transition-colors disabled:opacity-50"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-sky-700 ${refreshing ? 'animate-spin' : ''}`} />
                        Làm mới
                    </button>
                </div>
            </section>

            {/* Optional Unit Clerk Pending Approvals Alert */}
            {MEETING_APPROVALS_ENABLED && pendingApprovals !== null && pendingApprovals > 0 && (
                <Link
                    to={`${area}/meeting-approvals`}
                    className="no-underline flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 hover:from-amber-100/80 hover:to-orange-100/80 transition-colors"
                >
                    <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                            <ClipboardCheck className="w-5 h-5" />
                        </span>
                        <div>
                            <p className="text-sm font-bold text-amber-950">
                                Có {pendingApprovals} lịch đơn vị đang chờ duyệt
                            </p>
                            <p className="text-xs text-amber-800">Nhấn để kiểm tra và xử lý phê duyệt lịch họp đơn vị.</p>
                        </div>
                    </div>
                    <span className="text-xs font-bold text-amber-900 shrink-0">Xử lý ngay →</span>
                </Link>
            )}

            {/* 4 Color-Coded KPI Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Thống kê nhanh hôm nay">
                <KpiTile
                    label="Cuộc họp hôm nay"
                    value={todayMeetings.length}
                    helper={todayHelper}
                    icon={Clock}
                    tone="blue"
                    to={`${area}/schedule`}
                    loading={loading}
                />
                <KpiTile
                    label="Sắp tới (7 ngày)"
                    value={upcomingMeetings.length}
                    helper={weekHelper}
                    icon={Calendar}
                    tone="violet"
                    to={`${area}/schedule`}
                    loading={loading}
                />
                <KpiTile
                    label="Đúng giờ tháng này"
                    value={onTimeRate != null ? `${onTimeRate}%` : '—'}
                    helper={attendanceHelper}
                    icon={CheckCircle2}
                    tone={onTimeRate != null && onTimeRate < 80 ? 'amber' : 'emerald'}
                    to={`${area}/personal-statistics`}
                    loading={loading}
                />
                <KpiTile
                    label="Di chuyển hôm nay"
                    value={todayJourneyRows.length}
                    helper={journeyHelper}
                    icon={Navigation}
                    tone="orange"
                    to={`${area}/user-journey`}
                    loading={loading}
                />
            </section>

            {/* Main Balanced 12-Column Workspace */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left Column: Upcoming Meetings + Meeting Participation History */}
                <div className="xl:col-span-7 space-y-6 min-w-0">
                    <EmployeeUpcomingMeetingsCard
                        meetings={meetings}
                        today={todayMeetings}
                        upcoming={upcomingMeetings}
                        nextMeeting={nextMeeting}
                        now={now}
                        filter={meetingFilter}
                        onFilterChange={setMeetingFilter}
                        loading={loading}
                        error={meetingsError}
                        onOpenMeeting={(id) => navigate(`${area}/meeting/${id}`)}
                    />

                    <EmployeeMeetingHistoryCard
                        history={history}
                        loading={loading}
                        attendanceStats={attendanceStats}
                        penaltySummary={penaltySummary}
                    />
                </div>

                {/* Right Column: Personal Attendance Stats + Campus Movement History */}
                <div className="xl:col-span-5 space-y-6 min-w-0">
                    <EmployeeAttendanceCard
                        stats={attendanceStats}
                        penaltySummary={penaltySummary}
                        loading={loading}
                    />

                    <EmployeeCampusJourneyCard
                        todayRows={todayJourneyRows}
                        weekRows={journeyRows}
                        scope={journeyScope}
                        onScopeChange={setJourneyScope}
                        loading={loading}
                        error={journeyError}
                    />
                </div>
            </div>
        </div>
    );
};

export default EmployeeTodayOverview;
