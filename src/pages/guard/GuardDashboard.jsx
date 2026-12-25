import PaginationFooter from '../../components/common/PaginationFooter';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import RefreshButton from '../../components/common/RefreshButton';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    AlertTriangle, Camera, Car, CheckCircle2, Clock, Eye, LogIn, LogOut,
    Shield, ShieldAlert, UserCheck, Users, Video,
} from 'lucide-react';
import { acknowledgeSecurityAlert, getSecurityAlerts, resolveSecurityAlert } from '../../service/securityAlertService';
import { getAdminGateAccessLogs } from '../../service/sysAdminServices';
import { getHgCameras } from '../../service/hgvisionService';
import { getDesk } from '../../service/visitorService';
import { getAlertTypeLabel } from '../../constants/alertType';
import { subscribeToSecurityAlerts } from '../../utils/socket';
import DashboardBanner from '../../components/common/DashboardBanner';
import EventSnapshotModal from '../../components/security/EventSnapshotModal';
import SimpleModal from '../../components/common/SimpleModal';
import { getDeviceErrorDetail } from '../../utils/deviceErrorDetail';
import GuardAnalyticsRow from './components/GuardAnalyticsRow';
import './GuardDashboard.css';

const REFRESH_MS = 15000;
const TZ = 'Asia/Ho_Chi_Minh';

const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Tóm tắt camera HGVision: trực tuyến/tổng + phân loại sức khỏe.
export const summarizeCameras = (cams = []) => {
    const online = cams.filter((c) => c.status === 'online').length;
    const good = cams.filter((c) => c.status === 'online' && c.health?.level !== 'weak').length;
    const weak = cams.filter((c) => c.status === 'online' && c.health?.level === 'weak').length;
    const offline = cams.length - online;
    return { total: cams.length, online, good, weak, offline };
};

const SEVERITY_BADGE = {
    critical: 'bg-rose-50 text-rose-700 border-rose-200',
    high: 'bg-orange-50 text-orange-700 border-orange-200',
    medium: 'bg-amber-50 text-amber-700 border-amber-200',
    low: 'bg-slate-100 text-slate-600 border-slate-200',
};
const SEVERITY_LABEL = {
    critical: 'Nghiêm trọng',
    high: 'Cao',
    medium: 'Trung bình',
    low: 'Thấp',
};

const startOfToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
};

const formatTime = (value) => (value ? new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--');

const alertPayload = (alert) => alert?.payload_json || {};
const getAlertLocation = (alert) => {
    const payload = alertPayload(alert);
    return payload.zoneName || payload.zone_name || alert?.zone?.zone_name || alert?.zone_name || 'Chưa xác định';
};
const getAlertCamera = (alert) => {
    const payload = alertPayload(alert);
    return payload.cameraName || payload.camera_name || payload.cameraId || payload.camera_id || 'Chưa xác định';
};
const getAlertCameraGroup = (alert) => {
    const payload = alertPayload(alert);
    const groupName = payload.cameraGroupName || payload.camera_group_name;
    const zoneName = payload.zoneName || payload.zone_name || alert?.zone?.zone_name || alert?.zone_name;
    // Real gate inventory uses Gate1-*, Gate2-*, Gate2A-* and Gate3-*.
    // Older ANPR alerts only carry the camera code; do not display a group UUID.
    const gate = String(getAlertCamera(alert)).match(/^Gate(\d+[A-Z]?)-\d+$/i);
    const name = groupName || zoneName || (gate ? `Cổng ${gate[1].toUpperCase()}` : null);
    if (!name) return 'Chưa xác định';
    if (/^cổng\s*\d+[a-z]?$/i.test(String(name).trim())) return `${name} - Cổng ra vào`;
    return name;
};
const getAlertSubject = (alert) => {
    const payload = alertPayload(alert);
    return payload.visitorName || payload.fullName || payload.visitor_name || payload.code || payload.plateNumber || null;
};

const getErrorMessage = (error) => error?.error?.message
    || error?.message
    || 'Không kết nối được backend hoặc backend từ chối thao tác.';

const GuardKpiTile = ({ icon: Icon, label, value, helper, tone, to }) => {
    const body = (
        <div className="guard-kpi-card h-full flex flex-col justify-between gap-3" data-tone={tone}>
            <div className="flex items-start justify-between gap-3">
                <span className="guard-kpi-label">{label}</span>
                <span className="guard-kpi-icon w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
            </div>
            <div>
                <p className="guard-kpi-value">{value ?? '--'}</p>
                {helper && <p className="text-xs guard-muted mt-1.5 line-clamp-1">{helper}</p>}
            </div>
        </div>
    );
    return to ? <Link to={to} className="no-underline block h-full">{body}</Link> : body;
};

const GuardDashboard = () => {
    const [alerts, setAlerts] = useState([]);
    const [counts, setCounts] = useState({ new: null, acknowledged: null });
    const [logs, setLogs] = useState([]);
    const [traffic, setTraffic] = useState({ in: null, out: null });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [alertActionId, setAlertActionId] = useState(null);
    const [snapshotEventId, setSnapshotEventId] = useState(null);
    const [alertPage, setAlertPage] = useState(1);
    const [alertPageSize, setAlertPageSize] = useState(5); // thẻ cảnh báo cao → 5 thẻ/trang cho cân với bảng ra vào
    const [alertTotal, setAlertTotal] = useState(0);
    const [logPage, setLogPage] = useState(1);
    const [logPageSize, setLogPageSize] = useState(10);
    const [logTotal, setLogTotal] = useState(0);

    const [camSummary, setCamSummary] = useState(null);
    const [visitorKpis, setVisitorKpis] = useState(null);
    const [todayLogsSample, setTodayLogsSample] = useState([]);
    const [openAlertsSample, setOpenAlertsSample] = useState([]);

    // Số liệu phụ & dữ liệu biểu đồ: lỗi ở đây không làm hỏng phần chính của trang.
    const loadExtras = useCallback(async () => {
        const today = ymd();
        const from = startOfToday();
        const [camRes, deskRes, logsSampleRes, openSampleRes] = await Promise.allSettled([
            getHgCameras(),
            getDesk({ from: today, to: today }),
            getAdminGateAccessLogs({ from, page: 1, limit: 100 }, { skipToast: true }),
            getSecurityAlerts({ status: 'open', page: 1, limit: 50 }, { skipToast: true }),
        ]);
        if (camRes.status === 'fulfilled') setCamSummary(summarizeCameras(camRes.value?.data ?? []));
        if (deskRes.status === 'fulfilled') setVisitorKpis(deskRes.value?.data?.kpis ?? null);
        if (logsSampleRes.status === 'fulfilled') setTodayLogsSample(logsSampleRes.value?.data || []);
        if (openSampleRes.status === 'fulfilled') setOpenAlertsSample(openSampleRes.value?.data || []);
    }, []);

    useEffect(() => {
        loadExtras();
        const t = setInterval(loadExtras, REFRESH_MS * 2);
        return () => clearInterval(t);
    }, [loadExtras]);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        const from = startOfToday();
        try {
            const [newRes, ackRes, openRes, logRes, inRes, outRes] = await Promise.all([
                getSecurityAlerts({ status: 'new', page: 1, limit: 1 }),
                getSecurityAlerts({ status: 'acknowledged', page: 1, limit: 1 }),
                getSecurityAlerts({ status: 'open', page: alertPage, limit: alertPageSize }),
                getAdminGateAccessLogs({ from, page: logPage, limit: logPageSize }),
                getAdminGateAccessLogs({ from, direction: 'enter', page: 1, limit: 1 }),
                getAdminGateAccessLogs({ from, direction: 'leave', page: 1, limit: 1 }),
            ]);
            setAlerts(openRes?.data || []);
            setAlertTotal(openRes?.meta?.total ?? 0);
            setCounts({ new: newRes?.meta?.total ?? 0, acknowledged: ackRes?.meta?.total ?? 0 });
            setLogs(logRes?.data || []);
            setLogTotal(logRes?.meta?.total ?? 0);
            setTraffic({ in: inRes?.meta?.total ?? 0, out: outRes?.meta?.total ?? 0 });
        } catch (err) {
            setError(err?.message || 'Không tải được dữ liệu trực cổng.');
        } finally {
            setLoading(false);
        }
    }, [alertPage, alertPageSize, logPage, logPageSize]);

    useEffect(() => {
        if (loading) return;
        const lastAlertPage = Math.max(1, Math.ceil(alertTotal / alertPageSize));
        const lastLogPage = Math.max(1, Math.ceil(logTotal / logPageSize));
        if (alertPage > lastAlertPage) setAlertPage(lastAlertPage);
        if (logPage > lastLogPage) setLogPage(lastLogPage);
    }, [loading, alertTotal, alertPageSize, alertPage, logTotal, logPageSize, logPage]);

    // Tiếp nhận / Đóng cảnh báo đều qua modal của hệ thống (không dùng window.prompt).
    //  - Tiếp nhận: ghi chú KHÔNG bắt buộc (BE lưu payload_json.acknowledgeNote).
    //  - Đóng: ghi chú BẮT BUỘC (resolution_note).
    const DEFAULT_RESOLVE_NOTE = 'Đã kiểm tra và xử lý tại hiện trường';
    const [action, setAction] = useState(null); // { kind: 'ack' | 'resolve', alert, note, error }
    const [notice, setNotice] = useState('');
    useEffect(() => {
        if (!notice) return undefined;
        const t = setTimeout(() => setNotice(''), 4000);
        return () => clearTimeout(t);
    }, [notice]);
    const handleAcknowledge = (alert) => setAction({ kind: 'ack', alert, note: '', error: '' });
    const handleResolve = (alert) => setAction({ kind: 'resolve', alert, note: DEFAULT_RESOLVE_NOTE, error: '' });
    const submitAction = async () => {
        if (!action) return;
        const note = action.note.trim();
        if (action.kind === 'resolve' && !note) {
            setAction((a) => ({ ...a, error: 'Vui lòng nhập ghi chú trước khi đóng cảnh báo.' }));
            return;
        }
        const label = `${getAlertTypeLabel(action.alert.alert_type)}${getAlertSubject(action.alert) ? ` · ${getAlertSubject(action.alert)}` : ''}`;
        setAlertActionId(action.alert.id);
        try {
            if (action.kind === 'ack') await acknowledgeSecurityAlert(action.alert.id, note);
            else await resolveSecurityAlert(action.alert.id, { resolution_note: note });
            setAction(null);
            setNotice(action.kind === 'ack' ? `Đã tiếp nhận cảnh báo: ${label}` : `Đã đóng cảnh báo: ${label}`);
            await Promise.all([load(), loadExtras()]);
        } catch (err) {
            setAction((a) => a && ({ ...a, error: getErrorMessage(err) }));
        } finally {
            setAlertActionId(null);
        }
    };

    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH_MS);
        const unsubscribe = subscribeToSecurityAlerts(load, load);
        return () => {
            clearInterval(timer);
            unsubscribe();
        };
    }, [load]);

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

    const visitorsOnSite = visitorKpis?.onSite ?? null;
    const visitorsOverstay = visitorKpis?.overstay ?? 0;
    const totalTrafficToday = (traffic.in ?? 0) + (traffic.out ?? 0);
    const inRatio = totalTrafficToday > 0 && traffic.in != null ? Math.round((traffic.in / totalTrafficToday) * 100) : null;
    const estimatedInside = traffic.in != null && traffic.out != null ? Math.max(0, traffic.in - traffic.out) : null;

    return (
        <div className="space-y-6 animate-fade-in-up">
            <h1 className="sr-only">Trang chủ bảo vệ</h1>
            <DashboardBanner roleName="Bảo vệ" compact />

            <div className="guard-home-root space-y-6" data-typography-preserve>
                {error && <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">{error}</div>}
                {notice && (
                    <div role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-700 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{notice}</span>
                    </div>
                )}

                {/* Operational Status Context Strip */}
                <section className="guard-context-bar px-5 py-3.5 flex flex-wrap items-center justify-between gap-3" aria-label="Chỉ số khác">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-xs font-bold guard-ink">
                            <Shield className="w-3.5 h-3.5 text-sky-700" />
                            Trực cổng · {todayLabel}
                        </span>

                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            Giám sát trực tiếp (15s)
                        </span>

                        <Link
                            to="/guard/live"
                            className={`no-underline inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold transition-colors ${
                                camSummary && camSummary.offline === 0
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100/70'
                                    : 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100/70'
                            }`}
                        >
                            <Camera className="w-3.5 h-3.5" />
                            Camera trực tuyến: {camSummary ? `${camSummary.online}/${camSummary.total}` : '—'}
                        </Link>

                        <Link
                            to="/guard/visitors/desk"
                            className={`no-underline inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold transition-colors ${
                                visitorsOverstay > 0
                                    ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100/70'
                                    : 'bg-slate-50 border-slate-200 guard-body hover:bg-slate-100'
                            }`}
                        >
                            <Users className="w-3.5 h-3.5" />
                            Khách tại cổng: {visitorsOnSite ?? '—'}
                            {visitorsOverstay > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px]">
                                    {visitorsOverstay} quá giờ
                                </span>
                            )}
                        </Link>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            to="/guard/live"
                            className="no-underline inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold transition-colors"
                        >
                            <Video className="w-3.5 h-3.5" /> Xem Camera
                        </Link>
                        <Link
                            to="/guard/anpr"
                            className="no-underline inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold guard-body transition-colors"
                        >
                            <Car className="w-3.5 h-3.5 text-emerald-600" /> Xe vào ra
                        </Link>
                    </div>
                </section>

                {/* 4 Color-Coded KPI Cards */}
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Tổng quan trực cổng">
                    <GuardKpiTile
                        icon={AlertTriangle}
                        label="Cảnh báo mới"
                        value={counts.new}
                        helper={counts.new > 0 ? 'Cần tiếp nhận xử lý ngay' : 'Hiện chưa có cảnh báo mới'}
                        tone="rose"
                        to="/guard/security-alerts?status=new"
                    />
                    <GuardKpiTile
                        icon={Clock}
                        label="Đang xử lý"
                        value={counts.acknowledged}
                        helper={counts.acknowledged > 0 ? 'Đã tiếp nhận, chờ đóng sự vụ' : 'Không có cảnh báo đang treo'}
                        tone="amber"
                        to="/guard/security-alerts?status=acknowledged"
                    />
                    <GuardKpiTile
                        icon={LogIn}
                        label="Lượt vào hôm nay"
                        value={traffic.in}
                        helper={inRatio != null ? `Chiếm ${inRatio}% tổng lưu lượng cổng` : 'Ghi nhận qua cổng hôm nay'}
                        tone="emerald"
                        to="/guard/anpr"
                    />
                    <GuardKpiTile
                        icon={LogOut}
                        label="Lượt ra hôm nay"
                        value={traffic.out}
                        helper={estimatedInside != null ? `Chênh lệch trong trường: ~${estimatedInside} lượt` : 'Ghi nhận qua cổng hôm nay'}
                        tone="blue"
                        to="/guard/anpr"
                    />
                </section>

                {/* Analytics & Camera/Visitor Monitoring Row */}
                <GuardAnalyticsRow
                    todayLogs={todayLogsSample}
                    openAlerts={openAlertsSample.length > 0 ? openAlertsSample : alerts}
                    camHealth={camSummary}
                    visitorKpis={visitorKpis}
                    loading={loading}
                />

                {/* Operational Split: Recent Gate Logs + Open Security Alerts */}
                <div className="grid grid-cols-1 xl:grid-cols-12 items-start gap-6">
                    <section aria-label="Ra vào cổng gần nhất" className="guard-card min-w-0 xl:col-span-7">
                        <div className="guard-card-head flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <span
                                    className="guard-head-badge"
                                    style={{ background: 'linear-gradient(135deg, #059669 0%, #0ea5e9 100%)' }}
                                >
                                    <UserCheck className="w-4 h-4" />
                                </span>
                                <div>
                                    <h2 className="guard-card-title">Ra vào cổng gần nhất</h2>
                                    <p className="guard-card-subtitle">Nhật ký kiểm soát người và phương tiện qua cổng hôm nay</p>
                                </div>
                            </div>
                            {/* Link "Xe vào ra" đứng sát nút làm mới; giờ làm mới nằm dưới cả cụm */}
                            <RefreshButton
                                type="button"
                                onClick={() => { load(); loadExtras(); }}
                                disabled={loading}
                                busy={loading}
                                before={(
                                    <Link to="/guard/anpr" className="text-xs font-bold guard-brand-link no-underline flex items-center gap-1 whitespace-nowrap">
                                        <Car className="w-3.5 h-3.5" /> Xe vào ra →
                                    </Link>
                                )}
                            />
                        </div>

                        <div className="p-5">
                            <div className="min-w-0">
                                <ResponsiveTable className="w-full text-sm">
                                    <colgroup>
                                        <col style={{ width: '15%' }} />
                                        <col style={{ width: '13%' }} />
                                        <col style={{ width: '32%' }} />
                                        <col style={{ width: '20%' }} />
                                        <col style={{ width: '20%' }} />
                                    </colgroup>
                                    <thead>
                                        <tr className="text-left text-xs uppercase tracking-wider guard-muted border-b border-slate-200 whitespace-nowrap">
                                            <th className="py-2.5 pr-3 font-bold">Giờ</th>
                                            <th className="py-2.5 pr-3 font-bold">Hướng</th>
                                            <th className="py-2.5 pr-3 font-bold">Người</th>
                                            <th className="py-2.5 pr-3 font-bold">Biển số</th>
                                            <th className="py-2.5 font-bold">Cổng</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {logs.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="py-10 text-center text-sm guard-muted">
                                                    Chưa có lượt ra vào hôm nay.
                                                </td>
                                            </tr>
                                        ) : logs.map((log) => {
                                            const isEnter = log.direction === 'enter';
                                            return (
                                                <tr key={log.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/80 transition-colors">
                                                    <td className="py-2.5 pr-3 font-mono text-xs font-semibold guard-body tabular-nums">
                                                        {formatTime(log.access_time)}
                                                    </td>
                                                    <td className="py-2.5 pr-3">
                                                        <span
                                                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                                                isEnter
                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                    : 'bg-sky-50 text-sky-700 border-sky-200'
                                                            }`}
                                                        >
                                                            {isEnter ? <LogIn className="w-3 h-3" /> : <LogOut className="w-3 h-3" />}
                                                            {isEnter ? 'Vào' : 'Ra'}
                                                        </span>
                                                    </td>
                                                    <td className="py-2.5 pr-3 guard-ink font-semibold">
                                                        {log.user?.full_name || <span className="guard-muted font-normal">Không xác định</span>}
                                                    </td>
                                                    <td className="py-2.5 pr-3">
                                                        {log.plate_number ? (
                                                            <span className="inline-block font-mono text-xs font-bold guard-ink bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                                                                {log.plate_number}
                                                            </span>
                                                        ) : (
                                                            <span className="text-xs guard-muted">--</span>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 text-xs font-medium guard-body">{log.zone_name || '--'}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </ResponsiveTable>
                            </div>
                            <div className="pt-2">
                                <PaginationFooter
                                    currentPage={logPage}
                                    totalPages={Math.max(1, Math.ceil(logTotal / logPageSize))}
                                    totalItems={logTotal}
                                    pageSize={logPageSize}
                                    visibleCount={logs.length}
                                    itemLabel="lượt ra/vào"
                                    onPageChange={setLogPage}
                                    onPageSizeChange={(size) => { setLogPageSize(size); setLogPage(1); }}
                                    loading={loading}
                                    compact={false}
                                />
                            </div>
                        </div>
                    </section>

                    <section aria-label="Cảnh báo cần xử lý" className="guard-card min-w-0 xl:col-span-5">
                        <div className="guard-card-head flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <span
                                    className="guard-head-badge"
                                    style={{ background: 'linear-gradient(135deg, #dc2626 0%, #f97316 100%)' }}
                                >
                                    <ShieldAlert className="w-4 h-4" />
                                </span>
                                <div>
                                    <h2 className="guard-card-title flex items-center gap-2">
                                        Cảnh báo cần xử lý
                                        {alertTotal > 0 && (
                                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-extrabold tabular-nums">
                                                {alertTotal}
                                            </span>
                                        )}
                                    </h2>
                                    <p className="guard-card-subtitle">Tiếp nhận và xác nhận sự vụ an ninh tại cổng</p>
                                </div>
                            </div>
                            {/* Giống mục Ra vào cổng: link đứng sát nút làm mới, giờ làm mới nằm dưới cả cụm */}
                            <RefreshButton
                                type="button"
                                onClick={() => { load(); loadExtras(); }}
                                disabled={loading}
                                busy={loading}
                                title="Làm mới cảnh báo"
                                before={(
                                    <Link to="/guard/security-alerts" className="text-xs font-bold guard-brand-link no-underline whitespace-nowrap">
                                        Cảnh báo an ninh →
                                    </Link>
                                )}
                            />
                        </div>

                        <div className="p-5">
                            {alerts.length === 0 ? (
                                <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                                    <p className="text-sm font-bold guard-ink">Không có cảnh báo đang chờ</p>
                                    <p className="text-xs guard-muted mt-1">Tất cả cảnh báo an ninh hiện đã được xử lý.</p>
                                </div>
                            ) : (
                                <ul className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                                    {alerts.map((alert) => {
                                        const payload = alertPayload(alert);
                                        const subject = getAlertSubject(alert);
                                        const evidenceId = alert.source_event_id || payload.sourceEventId || payload.source_event_id;
                                        const busy = alertActionId === alert.id;
                                        const sev = (alert.severity || 'low').toLowerCase();
                                        const deviceErr = getDeviceErrorDetail(alert);

                                        return (
                                            <li key={alert.id} className="guard-alert-item p-3.5 pl-4 space-y-2.5" data-severity={sev}>
                                                <div className="flex items-start justify-between gap-2.5">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-bold guard-ink leading-snug">
                                                            {getAlertTypeLabel(alert.alert_type)}
                                                            {subject && <span className="ml-1.5 font-semibold guard-body">· {subject}</span>}
                                                        </p>
                                                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                                                            <span className="text-xs guard-muted tabular-nums">
                                                                {formatTime(alert.triggered_at || alert.created_at)}
                                                            </span>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                                                    alert.status === 'new'
                                                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                                        : 'bg-sky-50 text-sky-700 border-sky-200'
                                                                }`}
                                                            >
                                                                {alert.status === 'new' ? 'Mới' : 'Đã tiếp nhận'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${SEVERITY_BADGE[sev] || SEVERITY_BADGE.low}`}>
                                                        {SEVERITY_LABEL[sev] || 'Thấp'}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px] guard-muted bg-slate-50/90 rounded-lg px-2.5 py-1.5 border border-slate-100">
                                                    <span className="min-w-0 break-words"><b className="guard-ink">Vị trí:</b> {getAlertCameraGroup(alert)}</span>
                                                    <span className="min-w-0 break-words"><b className="guard-ink">Camera:</b> {getAlertCamera(alert)}</span>
                                                </div>

                                                {deviceErr ? (
                                                    <p className="text-xs text-rose-700 font-medium">
                                                        <b>{deviceErr.kind}</b>
                                                        {deviceErr.devices.length > 0 && `: ${deviceErr.devices.map((d) => d.name).join(', ')}`}
                                                    </p>
                                                ) : (payload.detail || payload.reason || payload.message) && (
                                                    <p className="text-xs guard-body">{payload.detail || payload.reason || payload.message}</p>
                                                )}

                                                {payload.acknowledgeNote && (
                                                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                                                        <b>Ghi chú tiếp nhận:</b> {payload.acknowledgeNote}
                                                    </p>
                                                )}

                                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                                    {evidenceId && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSnapshotEventId(evidenceId)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold guard-body cursor-pointer transition-colors"
                                                        >
                                                            <Eye className="w-3 h-3" /> Xem ảnh bằng chứng
                                                        </button>
                                                    )}
                                                    {alert.status === 'new' && (
                                                        <button
                                                            type="button"
                                                            disabled={busy}
                                                            onClick={() => handleAcknowledge(alert)}
                                                            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer border-0 transition-colors disabled:opacity-60"
                                                        >
                                                            {busy ? 'Đang xử lý...' : 'Tiếp nhận'}
                                                        </button>
                                                    )}
                                                    {alert.status === 'acknowledged' && (
                                                        <button
                                                            type="button"
                                                            disabled={busy}
                                                            onClick={() => handleResolve(alert)}
                                                            className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold cursor-pointer border-0 transition-colors disabled:opacity-60"
                                                        >
                                                            {busy ? 'Đang xử lý...' : 'Đóng cảnh báo'}
                                                        </button>
                                                    )}
                                                    <Link
                                                        to="/guard/security-alerts"
                                                        className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 guard-brand-link text-[11px] font-bold no-underline transition-colors"
                                                    >
                                                        Mở trung tâm
                                                    </Link>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                            <div className="pt-2">
                                <PaginationFooter
                                    currentPage={alertPage}
                                    totalPages={Math.max(1, Math.ceil(alertTotal / alertPageSize))}
                                    totalItems={alertTotal}
                                    pageSize={alertPageSize}
                                    visibleCount={alerts.length}
                                    itemLabel="cảnh báo"
                                    onPageChange={setAlertPage}
                                    onPageSizeChange={(size) => { setAlertPageSize(size); setAlertPage(1); }}
                                    loading={loading}
                                    compact={false}
                                />
                            </div>
                        </div>
                    </section>
                </div>
            </div>

            <EventSnapshotModal
                isOpen={Boolean(snapshotEventId)}
                eventId={snapshotEventId}
                onClose={() => setSnapshotEventId(null)}
            />
            <SimpleModal
                isOpen={!!action}
                size="sm"
                title={action?.kind === 'ack' ? 'Tiếp nhận cảnh báo' : 'Đóng cảnh báo'}
                onClose={alertActionId ? undefined : () => setAction(null)}
                footer={(
                    <>
                        <button
                            type="button"
                            onClick={() => setAction(null)}
                            disabled={!!alertActionId}
                            className="px-4 py-2 rounded-xl border border-platinum-tint text-sm font-semibold text-slate-blue hover:bg-cloud-mist disabled:opacity-60"
                        >
                            Hủy
                        </button>
                        <button
                            type="button"
                            onClick={submitAction}
                            disabled={!!alertActionId}
                            className={`px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60 ${action?.kind === 'ack' ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-action-blue text-white hover:bg-glacier-blue'}`}
                        >
                            {alertActionId ? 'Đang xử lý...' : action?.kind === 'ack' ? 'Tiếp nhận' : 'Đóng cảnh báo'}
                        </button>
                    </>
                )}
            >
                {action && (
                    <form onSubmit={(e) => { e.preventDefault(); submitAction(); }} className="space-y-3">
                        <div className="rounded-xl bg-cloud-mist/50 border border-platinum-tint px-3 py-2 text-sm">
                            <p className="font-bold text-midnight-indigo">
                                {getAlertTypeLabel(action.alert.alert_type)}
                                {getAlertSubject(action.alert) && <span className="font-semibold text-slate-blue"> · {getAlertSubject(action.alert)}</span>}
                            </p>
                            <p className="text-xs text-slate-blue mt-0.5">{formatTime(action.alert.triggered_at || action.alert.created_at)} · {getAlertLocation(action.alert)}</p>
                        </div>
                        <p className="text-sm text-slate-blue">
                            {action.kind === 'ack'
                                ? 'Xác nhận bạn đã nhận cảnh báo này và sẽ xử lý. Có thể ghi chú thêm (không bắt buộc).'
                                : 'Ghi lại cách đã xử lý trước khi đóng cảnh báo.'}
                        </p>
                        <label className="block text-xs font-bold text-slate-blue uppercase tracking-wide" htmlFor="guard-action-note">
                            {action.kind === 'ack' ? 'Ghi chú tiếp nhận' : 'Ghi chú xử lý'}
                        </label>
                        <textarea
                            id="guard-action-note"
                            autoFocus
                            rows={3}
                            maxLength={action.kind === 'ack' ? 500 : 1000}
                            value={action.note}
                            placeholder={action.kind === 'ack' ? 'VD: Đang ra cổng kiểm tra' : ''}
                            onChange={(e) => setAction((a) => ({ ...a, note: e.target.value, error: '' }))}
                            className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:outline-none focus:border-action-blue focus:ring-2 focus:ring-action-blue/10"
                        />
                        {action.error && <p role="alert" className="text-xs font-semibold text-red-600">{action.error}</p>}
                    </form>
                )}
            </SimpleModal>
        </div>
    );
};

export default GuardDashboard;
