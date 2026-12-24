import LoadingState from '../../components/common/LoadingState';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import FilterBar from '../../components/common/FilterBar';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import DateInput from '../../components/common/DateInput';
import CalendarRangePresets from '../../components/common/CalendarRangePresets';
import { Play, Route as RouteIcon, ScanSearch } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CameraMapModal from '../../components/anpr/CameraMapModal';
import UserSearchPicker from '../../components/common/UserSearchPicker';
import EventPlaybackModal from '../../components/anpr/EventPlaybackModal';
import RecentSearchModal from '../../components/zones/RecentSearchModal';
import { camerasInZones } from '../../utils/filterSelection';
import { getHgCameras } from '../../service/hgvisionService';
import { Activity, AlertTriangle, BarChart3, Building2, ChevronRight, Camera, CheckCircle, Edit2, Eye, History, Info, LogIn, LogOut, Map, MapPin, Monitor, Plus, Search, Server, Shield, ShieldCheck, ShieldQuestion, Trash2, Users, Video, X, Loader2 } from 'lucide-react';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { createPortal } from 'react-dom';
import {
    getZones, getZoneById, createZone, updateZone,
    deleteZone, getZoneTypes
} from '../../service/zoneServices';
import ZoneTypesModal, { DEFAULT_ZONE_TYPES } from '../../components/zones/ZoneTypesModal';
import { getZoneAccessLog, getAllZonesAccessLog, getZoneAccessCameras, getZonePresenceTimeline } from '../../service/sysAdminServices';
import { subscribeToZonePresence } from '../../utils/socket';
import EventSnapshotModal from '../../components/security/EventSnapshotModal';
import ThumbnailImage from '../../components/common/ThumbnailImage';
import { groupZones, zoneLocationOptions, zonePathLabel } from '../../utils/zoneGroups';
import ZoneLocationPicker, { parseZoneCoordinates } from '../../components/campus/ZoneLocationPicker';
import useRefreshState from '../../hooks/useRefreshState';
import fetchAllPages from '../../utils/fetchAllPages';
import './ZoneManagement.css';


// ─── helpers ────────────────────────────────────────────────────────────────

const getTodayVN = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const fmtEventTime = (iso, withDate = false) => {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleString('vi-VN', {
            hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23',
            ...(withDate ? { day: '2-digit', month: '2-digit' } : {}),
        });
    } catch { return '—'; }
};

// Nút Ngày/Tuần/Tháng/Năm cỡ nhỏ cho đầu thẻ (ẩn nhãn "Khoảng thời gian").
// Giữ chuỗi class nguyên văn để Tailwind quét được.
const PRESET_COMPACT = '[&_.camai-time-label]:sr-only [&_[data-filter-preset]]:!min-h-0 [&_[data-filter-preset]]:!h-8 [&_[data-filter-preset]]:!py-0 [&_[data-filter-preset]]:!px-3 [&_[data-filter-preset]]:!text-xs [&_.camai-time-buttons]:!gap-1.5';

/** Cụm nút lọc Tất cả / Người quen / Người lạ — dùng chung cho Nhật ký và Dòng thời gian. */
const StatusFilterChips = ({ value, onChange, counts }) => (
    <div className="zone-event-status flex items-center gap-1.5 flex-wrap" role="group" aria-label="Lọc theo trạng thái">
        {[
            ['', 'Tất cả', counts.all, 'bg-action-blue text-white border-action-blue'],
            ['matched', 'Người quen', counts.matched, 'bg-emerald-600 text-white border-emerald-600'],
            ['stranger', 'Người lạ', counts.stranger, 'bg-red-600 text-white border-red-600'],
        ].map(([key, label, count, active]) => (
            <button key={key || 'all'} type="button" onClick={() => onChange(key)} aria-pressed={value === key}
                className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${value === key ? active : 'bg-white text-slate-blue border-platinum-tint hover:border-action-blue/50'}`}>
                {label} <span className="tabular-nums">{count ?? 0}</span>
            </button>
        ))}
    </div>
);

// Tên camera HGVision là ASCII không dấu, tên lưu ở SAVP có thể có dấu → so khớp sau khi bỏ dấu (mirror ANPR).
const camKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/\s+/g, ' ').trim().toLowerCase();
const DIRECTION_LABEL = { enter: 'Vào', leave: 'Ra' };
const fmtSimilarity = (s) => (typeof s === 'number' && Number.isFinite(s) ? `${(s <= 1 ? s * 100 : s).toFixed(1)}%` : null);

// ─── inline badges ───────────────────────────────────────────────────────────

const ZoneDirectionBadge = ({ direction }) => {
    if (direction === 'enter')
        return <span data-ui-text="badge" className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 whitespace-nowrap"><LogIn className="w-2.5 h-2.5" />Vào</span>;
    if (direction === 'leave')
        return <span data-ui-text="badge" className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold text-orange-700 bg-orange-50 border border-orange-200 whitespace-nowrap"><LogOut className="w-2.5 h-2.5" />Ra</span>;
    return <span data-ui-text="badge" className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold text-slate-600 bg-slate-50 border border-slate-200 whitespace-nowrap"><Eye className="w-2.5 h-2.5" />Thấy</span>;
};

const ZoneStatusBadge = ({ isStranger }) => {
    if (isStranger)
        return <span data-ui-text="badge" className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 whitespace-nowrap"><AlertTriangle className="w-2.5 h-2.5" />Người lạ</span>;
    return <span data-ui-text="badge" className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 whitespace-nowrap"><ShieldCheck className="w-2.5 h-2.5" />Khớp</span>;
};

// ─── ZoneAccessLogCard ───────────────────────────────────────────────────────



// zoneId null = tổng quan TẤT CẢ khu vực (mỗi thẻ có nhãn khu vực, bấm → onOpenZone(zoneId)).
const ZoneAccessLogCard = ({ zoneId, onOpenZone }) => {
    const [ZONE_LOG_LIMIT, setZoneLogLimit] = useState(9); // lưới 3 cột → 9 = 3 hàng đủ
    const [statusFilter, setStatusFilter] = useState('');
    const [fromDate, setFromDate] = useState(getTodayVN);
    const [toDate, setToDate] = useState(getTodayVN);
    const multiDay = fromDate !== toDate;
    const [page, setPage] = useState(1);
    const [events, setEvents] = useState([]);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);
    const [matchedCount, setMatchedCount] = useState(0);
    const [unmatchedCount, setUnmatchedCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const { initialLoading, refreshing } = useRefreshState(loading);
    const [error, setError] = useState(null);
    const [snapshotEventId, setSnapshotEventId] = useState(null);
    const [isSnapshotOpen, setIsSnapshotOpen] = useState(false);
    // Danh sách ảnh của popup chi tiết được "đóng băng" lúc mở — poll 2s không làm nhảy ảnh đang xem.
    const [snapshotEvents, setSnapshotEvents] = useState([]);
    const [activeIndex, setActiveIndex] = useState(0);
    const [personFilter, setPersonFilter] = useState(null); // người đã chọn (lọc theo users.id)
    const [recentFilter, setRecentFilter] = useState(null); // kết quả "Tìm gần đây" đang áp
    const [recentEvent, setRecentEvent] = useState(null);
    const [cameraList, setCameraList] = useState(null);
    const [cameraZones, setCameraZones] = useState(); // { tên camera: [id khu vực] }
    const [hgCameras, setHgCameras] = useState(null);
    const [mapCamera, setMapCamera] = useState(null);
    const [playbackItem, setPlaybackItem] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        if (!isSnapshotOpen || hgCameras) return;
        getHgCameras().then((res) => setHgCameras(res?.data || [])).catch(() => setHgCameras([]));
    }, [isSnapshotOpen, hgCameras]);
    useEffect(() => {
        if (!recentEvent || cameraList) return;
        getZoneAccessCameras().then((res) => { setCameraZones(res?.meta?.zoneIds); setCameraList(res?.data || []); }).catch(() => setCameraList([]));
    }, [recentEvent, cameraList]);

    // reset page when zone or date changes
    const prevZoneRef = useRef(zoneId);
    useEffect(() => {
        if (prevZoneRef.current !== zoneId) {
            prevZoneRef.current = zoneId;
            setPage(1);
        }
    }, [zoneId]);

    useEffect(() => { setPage(1); }, [fromDate, toDate, statusFilter, personFilter, recentFilter]);
    // Đổi khoảng ngày = thoát "Tìm gần đây" (bộ lọc đó có khoảng giờ riêng).
    useEffect(() => { setRecentFilter(null); }, [fromDate, toDate, zoneId]);

    const fetchLog = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        try {
            // "Tìm gần đây" đang áp → đè khoảng ngày + trạng thái, thêm mốc giờ + camera.
            const rf = recentFilter;
            const status = rf ? rf.status : statusFilter;
            const params = {
                from: rf ? rf.fromDate : fromDate, to: rf ? rf.toDate : toDate, page, limit: ZONE_LOG_LIMIT,
                ...(status ? { status } : {}),
                ...(personFilter ? { userId: personFilter.id } : {}),
                ...(rf ? { fromTime: rf.fromTime, toTime: rf.toTime, ...(rf.cameras ? { cameras: rf.cameras } : {}) } : {}),
            };
            const res = zoneId ? await getZoneAccessLog(zoneId, undefined, params) : await getAllZonesAccessLog(params);
            if (res?.success && res.data) {
                const evList = res.data.events || res.data.items || [];
                const sorted = [...evList].sort((a, b) =>
                    new Date(b.eventTime || b.timestamp) - new Date(a.eventTime || a.timestamp)
                );
                setEvents(sorted);
                const pag = res.data.pagination || {};
                const tp = pag.totalPages ?? Math.max(1, Math.ceil((pag.total ?? evList.length) / ZONE_LOG_LIMIT));
                setTotalPages(tp);
                setTotal(res.data.totalEvents ?? pag.total ?? pag.totalItems ?? evList.length);
                setMatchedCount(res.data.matchedCount ?? 0);
                setUnmatchedCount(res.data.unmatchedCount ?? 0);
            } else {
                throw new Error(res?.message || 'Không thể tải nhật ký.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi khi tải nhật ký ra vào.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, [zoneId, fromDate, toDate, page, ZONE_LOG_LIMIT, statusFilter, personFilter, recentFilter]);

    useEffect(() => { fetchLog(); }, [fetchLog]);

    // silent polling — tự động cập nhật nhật ký ra/vào mỗi 2s
    useEffect(() => {
        const id = setInterval(() => fetchLog(true), 2000);
        return () => clearInterval(id);
    }, [fetchLog]);

    // B2 (Zone realtime, gate ZONE_REALTIME_ENABLED ở BE — mặc định OFF): khi BE
    // bật, nhận 'zone.presence.updated' để refetch ngay thay vì đợi vòng poll kế
    // tiếp. Polling 2s ở trên VẪN CHẠY SONG SONG không đổi — lưới an toàn khi
    // socket rớt/lỡ event hoặc lúc flag đang tắt. Ref giữ fetchLog mới nhất
    // (có date/page hiện tại) để effect chỉ resubscribe khi ĐỔI ZONE, không phải
    // mỗi lần đổi ngày/trang.
    const fetchLogRef = useRef(fetchLog);
    useEffect(() => { fetchLogRef.current = fetchLog; }, [fetchLog]);
    useEffect(() => {
        if (!zoneId) return;
        return subscribeToZonePresence(zoneId, () => fetchLogRef.current(true));
    }, [zoneId]);

    const openSnapshot = (eventId) => {
        const list = events;
        setSnapshotEvents(list);
        setActiveIndex(Math.max(0, list.findIndex((e) => e.id === eventId)));
        setSnapshotEventId(eventId);
        setIsSnapshotOpen(true);
    };
    const closeSnapshot = () => { setIsSnapshotOpen(false); setSnapshotEventId(null); };
    // Giữ nguyên tham chiếu mảng: EventSnapshotModal reset vị trí khi eventIds đổi → mảng mới mỗi render
    // (poll 2s, bấm trước/sau) sẽ kéo popup về ảnh ban đầu.
    const snapshotIds = useMemo(() => snapshotEvents.map((e) => e.id), [snapshotEvents]);
    const active = isSnapshotOpen ? snapshotEvents[activeIndex] : null;
    const activeHgCam = active?.cameraName
        ? (hgCameras || []).find((c) => camKey(c.name) === camKey(active.cameraName))
        : null;
    const activeHasCoords = activeHgCam && activeHgCam.latitude != null && activeHgCam.longitude != null;

    return (
        <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm overflow-hidden">
            {/* Card header: hàng 1 = tiêu đề · giờ cập nhật | Ngày/Tuần/Tháng/Năm + làm mới; hàng 2 = trạng thái | từ – đến */}
            <div className="zone-event-filters px-4 py-3 border-b border-platinum-tint bg-cloud-mist/30 space-y-2">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-blue uppercase tracking-wider flex items-center gap-2 h-9">
                        <History className="w-4 h-4 text-action-blue" />
                        {zoneId ? 'Nhật ký ra vào khu vực' : 'Ra/vào gần đây · tất cả khu vực'}
                    </h3>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                        <CalendarRangePresets
                            from={fromDate}
                            to={toDate}
                            options={[['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng'], ['year', 'Năm']]}
                            onChange={(range) => { setFromDate(range.from); setToDate(range.to); }}
                            className={PRESET_COMPACT}
                        />
                        <RefreshButton
                            onClick={() => fetchLog()}
                            title="Làm mới (tự động cập nhật mỗi 2 giây)"
                            busy={loading}
                        />
                    </div>
                </div>
                {/* Hàng tìm theo tên + dải "Tìm gần đây" đang áp */}
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Chọn đúng 1 người (tên/email/mã) — lọc theo users.id nên người TRÙNG TÊN không lẫn nhau. */}
                    <UserSearchPicker value={personFilter} onChange={setPersonFilter} className="flex-1 min-w-[240px]" />
                    {recentFilter && (
                        <span className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-blue-50 border border-action-blue/30 text-xs text-action-blue">
                            <ScanSearch className="w-4 h-4 shrink-0" />
                            <span className="truncate max-w-[420px]" title={recentFilter.label}>Đang lọc: {recentFilter.label}</span>
                            <button type="button" onClick={() => setRecentFilter(null)} className="font-bold hover:underline">Bỏ lọc</button>
                        </span>
                    )}
                </div>
                {/* Hàng 2: lọc trạng thái (số đếm theo khoảng đã chọn) | khoảng ngày tùy chọn */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                <StatusFilterChips value={recentFilter ? recentFilter.status : statusFilter}
                    onChange={(k) => { setStatusFilter(k); if (recentFilter) setRecentFilter({ ...recentFilter, status: k }); }}
                    counts={{ all: (recentFilter ? recentFilter.status : statusFilter) ? matchedCount + unmatchedCount : total, matched: matchedCount, stranger: unmatchedCount }} />
                    <span className="zone-event-dates flex items-center gap-1.5 text-xs text-slate-blue">
                        <span className="block w-32 shrink-0">
                            <DateInput type="date" aria-label="Từ ngày" value={fromDate} max={toDate}
                                onChange={(e) => e.target.value && setFromDate(e.target.value)}
                                className="w-full h-9 px-3 border border-platinum-tint rounded-xl text-xs font-semibold text-midnight-indigo bg-white focus:outline-none focus:border-action-blue" />
                        </span>
                        –
                        <span className="block w-32 shrink-0">
                            <DateInput type="date" aria-label="Đến ngày" value={toDate} min={fromDate} max={getTodayVN()}
                                onChange={(e) => e.target.value && setToDate(e.target.value)}
                                className="w-full h-9 px-3 border border-platinum-tint rounded-xl text-xs font-semibold text-midnight-indigo bg-white focus:outline-none focus:border-action-blue" />
                        </span>
                    </span>
                </div>
            </div>

            {/* Error */}
            {error && (
                <div data-ui-text="badge" className="mx-5 mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    {error}
                </div>
            )}

            {/* Event grid */}
            <div className={`p-3${refreshing ? ' camai-refreshing' : ''}`}>
                {initialLoading ? (
                    <div className="grid grid-cols-3 gap-2.5">
                        {Array.from({ length: 9 }).map((_, i) => (
                            <div key={i} className="rounded-xl border border-platinum-tint overflow-hidden animate-pulse">
                                <div className="w-full aspect-video bg-slate-100" />
                                <div className="p-3 space-y-2">
                                    <div className="h-3 bg-slate-100 rounded w-3/4" />
                                    <div className="flex gap-1.5 mt-1">
                                        <div className="h-4 w-10 bg-slate-100 rounded-full" />
                                        <div className="h-4 w-14 bg-slate-100 rounded-full" />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : events.length === 0 ? (
                    <div className="py-10 text-center text-slate-400">
                        <History className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="text-xs">{statusFilter === 'matched' ? 'Chưa có người quen nào được nhận diện trong khoảng thời gian này' : statusFilter === 'stranger' ? 'Không có người lạ trong khoảng thời gian này' : 'Không có sự kiện nào trong khoảng thời gian này'}</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-3 gap-2.5">
                        {events.map((ev) => {
                            const time = fmtEventTime(ev.eventTime || ev.timestamp, multiDay);
                            const name = ev.fullName || (ev.isStranger ? 'Người lạ' : 'Không nhận diện được');
                            const cardStyle = ev.isStranger
                                ? 'border-red-300 ring-1 ring-red-200'
                                : 'border-platinum-tint';
                            return (
                                <div key={ev.id} className={`rounded-xl border overflow-hidden bg-white hover:shadow-md transition-shadow ${cardStyle}`}>
                                    {/* Thumbnail — full width, 16:9 */}
                                    <div className="relative w-full">
                                        <ThumbnailImage
                                            eventId={ev.id}
                                            onClick={() => openSnapshot(ev.id)}
                                            className="w-full aspect-video cursor-pointer"
                                            blurFill
                                        />
                                        {/* Time overlay */}
                                        <span data-ui-text="secondary" className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-mono leading-none">
                                            {time}
                                        </span>
                                        {/* Direction badge overlay */}
                                        <span className="absolute top-1.5 right-1.5">
                                            <ZoneDirectionBadge direction={ev.direction} />
                                        </span>
                                    </div>
                                    {/* Info row */}
                                    <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <p data-ui-text="primary" className={`text-xs font-bold truncate ${ev.isStranger ? 'text-red-700' : 'text-midnight-indigo'}`}
                                                title={ev.user ? [name, ev.user.employeeCode, ev.user.email, ev.user.department].filter(Boolean).join(' · ') : name}>
                                                {name}
                                            </p>
                                            {/* Mã người — phân biệt người trùng tên ngay trên thẻ */}
                                            {ev.user?.employeeCode && (
                                                <p data-ui-text="code" className="text-[10px] font-mono text-slate-blue truncate">{ev.user.employeeCode}</p>
                                            )}
                                        </div>
                                        <ZoneStatusBadge isStranger={ev.isStranger} />
                                    </div>
                                    {!zoneId && (() => {
                                        const path = zonePathLabel(ev) || 'Khu vực không xác định';
                                        return (
                                            <button type="button" onClick={() => onOpenZone?.(ev.zoneId)} title={`Mở khu vực: ${path}`}
                                                className="w-full px-3 pb-2.5 -mt-1 flex items-center gap-1 text-[11px] text-action-blue hover:underline text-left">
                                                <MapPin className="w-3 h-3 shrink-0" />
                                                <span className="truncate">{path}</span>
                                            </button>
                                        );
                                    })()}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Pagination */}
            {<PaginationRegion legacyVisible={!loading && events.length > 0}><PaginationFooter
                    currentPage={page}
                    totalPages={totalPages}
                    totalItems={total}
                    pageSize={ZONE_LOG_LIMIT}
                    onPageChange={setPage}
                    itemLabel={"sự kiện"}
                    loading={loading}
                 onPageSizeChange={size => { setZoneLogLimit(size); setPage(1); }} /></PaginationRegion>}

            {/* Popup "Chi tiết phát hiện" (mirror HGVision) — 1 ảnh/sự kiện IVSS */}
            <EventSnapshotModal
                isOpen={isSnapshotOpen}
                onClose={closeSnapshot}
                eventId={snapshotEventId}
                eventIds={snapshotIds}
                onIndexChange={setActiveIndex}
                badge={active ? fmtSimilarity(active.similarity) : null}
                details={active ? [
                    { label: 'Camera', value: active.deviceName || active.cameraName },
                    { label: 'Khu vực', value: zonePathLabel(active) },
                    { label: 'Thời gian', value: active.eventTime ? new Date(active.eventTime).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23' }) : null },
                    { label: 'Hướng', value: DIRECTION_LABEL[active.direction] || 'Thấy' },
                    { label: 'Người', value: active.isStranger ? 'Người lạ' : [active.fullName, active.user?.employeeCode].filter(Boolean).join(' · ') },
                    ...(active.isStranger ? [] : [
                        { label: 'Email', value: active.user?.email },
                        { label: 'Đơn vị', value: active.user?.department },
                    ]),
                    { label: 'Nhận diện', value: active.isStranger ? 'Không khớp danh tính' : 'Khớp danh tính' },
                ] : null}
                actions={active ? (() => {
                    const btn = 'p-2 rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed border-orange-200 bg-orange-50 text-orange-600 hover:bg-orange-100';
                    const canJourney = !active.isStranger && !!active.userId;
                    return (
                        <>
                            <button type="button" title="Tìm gần đây" className={btn}
                                onClick={() => { setRecentEvent(active); closeSnapshot(); }}>
                                <ScanSearch className="w-4 h-4" />
                            </button>
                            <button type="button" disabled={!activeHasCoords} className={btn}
                                title={activeHasCoords ? 'Xem vị trí camera trên bản đồ' : hgCameras ? 'Camera chưa có toạ độ trên HGVision' : 'Đang tải danh sách camera…'}
                                onClick={() => setMapCamera(activeHgCam)}>
                                <MapPin className="w-4 h-4" />
                            </button>
                            <button type="button" disabled={!canJourney} className={btn}
                                title={canJourney ? 'Xem hành trình người này' : 'Chỉ xem được hành trình của người đã nhận diện'}
                                onClick={() => navigate(`/${window.location.pathname.split('/')[1]}/user-journey?userId=${active.userId}&date=${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(active.eventTime))}`)}>
                                <RouteIcon className="w-4 h-4" />
                            </button>
                            <button type="button" disabled={!activeHgCam} className={btn}
                                title={activeHgCam ? 'Xem lại video' : 'Không tìm thấy camera trên HGVision'}
                                onClick={() => setPlaybackItem({ cameraName: activeHgCam.name, eventTime: active.eventTime })}>
                                <Play className="w-4 h-4" />
                            </button>
                        </>
                    );
                })() : null}
            />
            <RecentSearchModal
                isOpen={!!recentEvent}
                event={recentEvent}
                cameras={cameraList || []}
                zoneCameras={camerasInZones(cameraList || [], cameraZones, zoneId)}
                onClose={() => setRecentEvent(null)}
                onApply={(f) => { setRecentFilter(f); setRecentEvent(null); }}
            />
            <CameraMapModal camera={mapCamera} onClose={() => setMapCamera(null)} />
            <EventPlaybackModal item={playbackItem} onClose={() => setPlaybackItem(null)} />
        </div>
    );
};

// ─── ZoneTimelineCard ────────────────────────────────────────────────────────
// UC-110: GET /campus-dashboard/zones/:zoneId/timeline
// BE trả event log thô (appear/disappear/count) — FE tự aggregate theo giờ VN

const toVnHour = (isoStr) => {
    try {
        return parseInt(
            new Date(isoStr).toLocaleString('en-US', {
                timeZone: 'Asia/Ho_Chi_Minh', hour: 'numeric', hour12: false
            }),
            10
        ) % 24;
    } catch { return 0; }
};

const buildIso = (dateStr, isEnd) =>
    isEnd ? `${dateStr}T23:59:59+07:00` : `${dateStr}T00:00:00+07:00`;

const MAX_TIMELINE_DAYS = 366; // > 31 ngày BE trả số liệu tổng hợp (summary)

const EVENT_TYPE_BADGE = {
    appear: (
        <span data-ui-text="badge" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
            <Eye className="w-2.5 h-2.5" />Xuất hiện
        </span>
    ),
    disappear: (
        <span data-ui-text="badge" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-50 text-slate-600 border border-slate-200 whitespace-nowrap">
            <X className="w-2.5 h-2.5" />Rời đi
        </span>
    ),
};

// BE chỉ ghi số người hiện diện cho các loại khu này (PRESENCE_ZONE_TYPES).
const PRESENCE_ZONE_TYPES = ['corridor', 'lobby', 'parking'];

const ZoneTimelineCard = ({ zoneId, zoneType }) => {
    const [fromDate, setFromDate] = useState(getTodayVN);
    const [toDate, setToDate] = useState(getTodayVN);
    const [data, setData] = useState(null);
    const [statusFilter, setStatusFilter] = useState('');
    const [loading, setLoading] = useState(false);
    const { initialLoading } = useRefreshState(loading);
    const [error, setError] = useState(null);

    const fetchTimeline = useCallback(async (silent = false) => {
        if (!zoneId) return;
        const fromMs = new Date(fromDate).getTime();
        const toMs = new Date(toDate).getTime();
        if (toMs < fromMs) {
            setError('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
            return;
        }
        if ((toMs - fromMs) > MAX_TIMELINE_DAYS * 86400000) {
            setError(`Khoảng thời gian tối đa ${MAX_TIMELINE_DAYS} ngày.`);
            return;
        }
        if (!silent) {
            setLoading(true);
            setData(null);
        }
        setError(null);
        try {
            const res = await getZonePresenceTimeline(zoneId, {
                from: buildIso(fromDate, false),
                to: buildIso(toDate, true),
                ...(statusFilter ? { status: statusFilter } : {}),
            });
            if (res?.success) {
                setData(res.data);
            } else {
                throw new Error(res?.message || 'Không thể tải dữ liệu timeline.');
            }
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Lỗi khi tải timeline.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, [zoneId, fromDate, toDate, statusFilter]);

    // Reset + refetch khi đổi zone
    useEffect(() => {
        setData(null);
        setError(null);
        fetchTimeline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [zoneId]);

    // silent polling — tự động cập nhật timeline mỗi 6s
    useEffect(() => {
        const id = setInterval(() => fetchTimeline(true), 6000);
        return () => clearInterval(id);
    }, [fetchTimeline]);

    // B2 (Zone realtime, gate ZONE_REALTIME_ENABLED ở BE — mặc định OFF): khi BE
    // bật, nhận 'zone.presence.updated' để refetch ngay thay vì đợi vòng poll kế
    // tiếp. Polling 6s ở trên VẪN CHẠY SONG SONG không đổi — lưới an toàn khi
    // socket rớt/lỡ event hoặc lúc flag đang tắt. Ref giữ fetchTimeline mới nhất
    // (có fromDate/toDate hiện tại) để effect chỉ resubscribe khi ĐỔI ZONE.
    const fetchTimelineRef = useRef(fetchTimeline);
    useEffect(() => { fetchTimelineRef.current = fetchTimeline; }, [fetchTimeline]);
    useEffect(() => {
        if (!zoneId) return;
        return subscribeToZonePresence(zoneId, () => fetchTimelineRef.current(true));
    }, [zoneId]);

    // Aggregate events by VN hour (0–23) cho BarChart
    const hourlyData = useMemo(() => {
        if (data?.summary?.hourly) return data.summary.hourly;
        if (!data?.events?.length) return [];
        const buckets = Array.from({ length: 24 }, (_, h) => ({
            hour: h, appear: 0, disappear: 0,
        }));
        data.events.forEach(ev => {
            const h = toVnHour(ev.eventTime);
            if (ev.eventType === 'appear') buckets[h].appear++;
            if (ev.eventType === 'disappear') buckets[h].disappear++;
        });
        return buckets;
    }, [data]);

    // Khoảng dài: events chỉ là vài sự kiện gần nhất, tổng thật nằm ở summary.total.
    const eventTotal = data?.summary?.total ?? data?.events?.length ?? 0;
    // Số cho nút lọc: ưu tiên BE (tính cả khoảng); BE cũ chưa có thì tự đếm từ events đang có.
    const timelineCounts = useMemo(() => data?.statusCounts ?? {
        all: eventTotal,
        matched: (data?.events ?? []).filter(e => e.userId).length,
        stranger: (data?.events ?? []).filter(e => e.isStranger).length,
    }, [data, eventTotal]);
    const recentEvents = useMemo(() => [...(data?.events ?? [])].filter(e => e.eventType !== 'count').reverse().slice(0, 30), [data]);
    const hasChart = hourlyData.some(b => b.appear > 0 || b.disappear > 0);

    return (
        <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm overflow-hidden">
            {/* Header: hàng 1 = tiêu đề · giờ cập nhật | Ngày/Tuần/Tháng/Năm + làm mới; hàng 2 = lọc trạng thái | từ – đến */}
            <div className="zone-event-filters px-4 py-3 border-b border-platinum-tint bg-cloud-mist/30 space-y-2">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-blue uppercase tracking-wider flex items-center gap-2 h-9">
                        <Activity className="w-4 h-4 text-action-blue" />
                        Dòng thời gian hiện diện
                    </h3>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                        <CalendarRangePresets
                            from={fromDate}
                            to={toDate}
                            options={[['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng'], ['year', 'Năm']]}
                            onChange={(range) => { setFromDate(range.from); setToDate(range.to); }}
                            className={PRESET_COMPACT}
                        />
                        <RefreshButton
                            onClick={() => fetchTimeline()}
                            disabled={loading}
                            title="Làm mới (tự động cập nhật mỗi 6 giây)"
                            busy={loading}
                        />
                    </div>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <StatusFilterChips value={statusFilter} onChange={setStatusFilter} counts={timelineCounts} />
                    <span className="zone-event-dates flex items-center gap-1.5 text-xs text-slate-blue">
                        <span className="block w-32 shrink-0">
                            <DateInput type="date" aria-label="Từ ngày" value={fromDate} max={toDate}
                                onChange={e => e.target.value && setFromDate(e.target.value)}
                                className="w-full h-9 px-3 border border-platinum-tint rounded-xl text-xs font-semibold text-midnight-indigo bg-white focus:outline-none focus:border-action-blue" />
                        </span>
                        –
                        <span className="block w-32 shrink-0">
                            <DateInput type="date" aria-label="Đến ngày" value={toDate} min={fromDate} max={getTodayVN()}
                                onChange={e => e.target.value && setToDate(e.target.value)}
                                className="w-full h-9 px-3 border border-platinum-tint rounded-xl text-xs font-semibold text-midnight-indigo bg-white focus:outline-none focus:border-action-blue" />
                        </span>
                    </span>
                </div>
            </div>

            {/* Body */}
            {initialLoading ? (
                <div className="flex items-center justify-center h-36 text-slate-blue text-sm gap-2"><LoadingState compact label="Đang tải timeline..." /></div>
            ) : error ? (
                <div className="p-5 flex items-center gap-2 text-sm text-red-600 bg-red-50 border-t border-red-100">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                </div>
            ) : !data || eventTotal === 0 ? (
                <div className="p-10 text-center text-slate-blue">
                    <Activity className="w-10 h-10 mx-auto mb-3 opacity-20" />
                    <p className="text-sm font-medium">{data?.message || 'Không có sự kiện trong khoảng thời gian này.'}</p>
                    <p className="text-xs mt-1">
                        {zoneType && !PRESENCE_ZONE_TYPES.includes(zoneType)
                            ? 'Khu vực này không thuộc loại Hành lang, Sảnh bảo vệ hoặc Bãi đỗ xe nên hệ thống không đếm người hiện diện. Sửa loại khu vực nếu cần theo dõi.'
                            : 'Camera khu vực cần ghi nhận sự kiện hiện diện để hiển thị dữ liệu.'}
                    </p>
                </div>
            ) : (
                <div className="p-5 space-y-5">
                    {/* personDataAvailable warning */}
                    {data.personDataAvailable === false && (
                        <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>Khu vực chưa có dữ liệu nhận diện khuôn mặt — tất cả sự kiện không gắn danh tính người dùng.</span>
                        </div>
                    )}

                    {/* Bar chart — appear events by VN hour */}
                    {hasChart && (
                        <div>
                            <p data-ui-text="label" className="text-[10px] font-bold text-midnight-indigo uppercase mb-3 flex items-center gap-1.5">
                                <BarChart3 className="w-3.5 h-3.5 text-action-blue" />
                                Phân bố lượt xuất hiện theo giờ (giờ VN)
                            </p>
                            <div className="h-44">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={hourlyData} barSize={10} margin={{ left: -20, right: 8, top: 4, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                        <XAxis
                                            dataKey="hour"
                                            tickLine={false}
                                            axisLine={false}
                                            style={{ fontSize: 9, fill: '#64748b' }}
                                            tickFormatter={h => `${h}h`}
                                            interval={2}
                                        />
                                        <YAxis
                                            tickLine={false}
                                            axisLine={false}
                                            style={{ fontSize: 9, fill: '#64748b' }}
                                            allowDecimals={false}
                                        />
                                        <Tooltip
                                            labelFormatter={h => `${h}:00 – ${h}:59`}
                                            formatter={(v, name) => [v, name === 'appear' ? 'Xuất hiện' : 'Rời đi']}
                                            contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e2e8f0' }}
                                        />
                                        <Bar dataKey="appear" radius={[3, 3, 0, 0]} name="appear">
                                            {hourlyData.map((entry, i) => (
                                                <Cell key={i} fill={entry.appear === 0 ? '#e2e8f0' : '#3b82f6'} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}

                    {/* Recent events list (30 sự kiện gần nhất) */}
                    <div>
                        <p data-ui-text="label" className="text-[10px] font-bold text-midnight-indigo uppercase mb-3 flex items-center gap-1.5">
                            <History className="w-3.5 h-3.5 text-slate-blue" />
                            {recentEvents.length < eventTotal
                                ? `${recentEvents.length} sự kiện gần nhất (tổng ${eventTotal})`
                                : `${recentEvents.length} sự kiện`}
                        </p>
                        <div className="border border-platinum-tint rounded-xl overflow-hidden">
                            <PaginatedCollection items={recentEvents} itemLabel="sự kiện">
{(camaiPageItems, camaiStartIndex) => (
<ResponsiveTable className="w-full text-left text-xs">
<colgroup>
<col style={{ width: '22%' }} />
<col style={{ width: '22%' }} />
<col style={{ width: '56%' }} />
</colgroup>
                                <thead>
                                    <tr className="bg-slate-50 border-b border-platinum-tint text-[10px] font-bold text-slate-blue uppercase">
                                        <th className="px-3 py-2">Thời điểm</th>
                                        <th className="px-3 py-2">Loại</th>
                                        <th className="px-3 py-2">Danh tính</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-platinum-tint">
                                    {camaiPageItems.map((camaiRecord, camaiIndex) => ((ev, i) => (
                                        <tr key={i} className="hover:bg-cloud-mist/30 transition-colors">
                                            <td data-ui-text="primary" className="px-3 py-2 font-mono text-[10px] text-midnight-indigo whitespace-nowrap">
                                                {fmtEventTime(ev.eventTime)}
                                            </td>
                                            <td className="px-3 py-2">
                                                {EVENT_TYPE_BADGE[ev.eventType] ?? (
                                                    <span data-ui-text="secondary" className="text-[10px] text-slate-blue">{ev.eventType}</span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2">
                                                {ev.isStranger ? (
                                                    <span data-ui-text="secondary" className="inline-flex items-center gap-1 text-[10px] text-red-700 font-medium">
                                                        <AlertTriangle className="w-2.5 h-2.5" />Người lạ
                                                    </span>
                                                ) : ev.userId ? (
                                                    <span data-ui-text="secondary" className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium">
                                                        <CheckCircle className="w-2.5 h-2.5" />Đã nhận dạng
                                                    </span>
                                                ) : (
                                                    <span data-ui-text="secondary" className="inline-flex items-center gap-1 text-[10px] text-steel-gray">
                                                        <Shield className="w-2.5 h-2.5" />Chưa xác định
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))(camaiRecord, camaiStartIndex + camaiIndex, (recentEvents)))}
                                </tbody>
                            </ResponsiveTable>
)}
</PaginatedCollection>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// ─── main component ───────────────────────────────────────────────────────────

const ZoneManagement = () => {
    // Data states
    const [zones, setZones] = useState([]);
    const [selectedZone, setSelectedZone] = useState(null);

    // UI states
    const [loading, setLoading] = useState(true);
    const { initialLoading, refreshing } = useRefreshState(loading);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailTab, setDetailTab] = useState('log'); // 'log' | 'timeline'
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    // Nhóm tòa nhà/tầng: mặc định đóng; tự mở khi đang tìm kiếm hoặc chứa khu đang chọn.
    const [openGroups, setOpenGroups] = useState({});
    const isGroupOpen = (key, hasSelected) => openGroups[key] ?? (!!searchTerm.trim() || hasSelected);
    const toggleGroup = (key, current) => setOpenGroups(prev => ({ ...prev, [key]: !current }));

    // Modal states
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [zoneErrors, setZoneErrors] = useState({});
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [zoneToDelete, setZoneToDelete] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
    const [editForm, setEditForm] = useState({
        zone_code: '',
        zone_name: '',
        zone_type: 'gate',
        status: 'active',
        visitor_policy: 'grantable',
        building: '',
        floor: '',
        description: '',
        metadata_json: '',
        latitude: '',
        longitude: ''
    });

    const ZONE_TYPE_LABELS = {
        gate: 'Cổng ra vào',
        corridor: 'Hành lang',
        lobby: 'Sảnh bảo vệ',
        parking: 'Bãi đỗ xe',
        room: 'Phòng'
    };

    // Chính sách cho khách đến làm việc: quyết định khu nào khách được cấp khi duyệt (BE: zones.visitor_policy).
    const VISITOR_POLICY_OPTIONS = [
        ['open', 'Mở — mọi khách tự được cấp (cổng/sảnh mặc định)'],
        ['grantable', 'Người được gặp cấp khi duyệt'],
        ['restricted', 'Hạn chế — chỉ quản lý khách / an ninh cấp'],
    ];
    const VISITOR_POLICY_LABELS = { open: 'Mở cho mọi khách', grantable: 'Người được gặp cấp', restricted: 'Hạn chế' };

    const [createForm, setCreateForm] = useState({
        zone_code: '',
        zone_name: '',
        zone_type: 'gate',
        visitor_policy: '',
        building: '',
        floor: '',
        description: '',
        latitude: '',
        longitude: ''
    });


    const fetchZones = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        try {
            const res = await fetchAllPages(getZones);
            if (res?.success) {
                setZones(res.data || []);
            } else {
                setError('Không thể tải danh sách khu vực.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi khi tải dữ liệu hệ thống.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchZones();
    }, [fetchZones]);

    // Danh mục loại khu vực (quản lý được). Chọn trong form theo MÃ LOẠI: loại hệ thống = zone_type,
    // loại tự thêm ⇒ gửi zone_type = loại hệ thống nó hoạt động như + zone_category = mã loại.
    const [zoneTypes, setZoneTypes] = useState(DEFAULT_ZONE_TYPES);
    const [isZoneTypesOpen, setIsZoneTypesOpen] = useState(false);
    const fetchZoneTypes = useCallback(async () => {
        try {
            const res = await getZoneTypes();
            if (res?.success && Array.isArray(res.data) && res.data.length) setZoneTypes(res.data);
        } catch { /* giữ danh sách mặc định */ }
    }, []);
    useEffect(() => { fetchZoneTypes(); }, [fetchZoneTypes]);
    const zoneTypeKey = (zone) => zone?.zone_category || zone?.zone_type || '';
    const zoneTypeLabel = (zone) => zoneTypes.find(t => t.type_code === zoneTypeKey(zone))?.type_name
        || ZONE_TYPE_LABELS[zone?.zone_type] || zone?.zone_type || '—';
    const zoneTypePayload = (code) => {
        const t = zoneTypes.find(x => x.type_code === code);
        return t && !t.is_system ? { zone_type: t.behavior, zone_category: t.type_code } : { zone_type: code, zone_category: null };
    };
    const zoneTypeOptions = zoneTypes.map(t => <option key={t.type_code} value={t.type_code}>{t.type_name}</option>);

    // silent polling — tự động cập nhật danh sách khu vực mỗi 2s
    useEffect(() => {
        const id = setInterval(() => fetchZones(true), 2000);
        return () => clearInterval(id);
    }, [fetchZones]);

    useEffect(() => {
        if (successMessage || error) {
            const timer = setTimeout(() => {
                setSuccessMessage(null);
                setError(null);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [successMessage, error]);

    const handleSelectZone = async (zone) => {
        setDetailLoading(true);
        setDetailTab('log');
        setError(null);
        try {
            const res = await getZoneById(zone.id);
            if (res?.success) {
                setSelectedZone(res.data);
            } else {
                setSelectedZone(zone); // Fallback
            }
        } catch (err) {
            setSelectedZone(zone);
        } finally {
            setDetailLoading(false);
        }
    };

    // Gõ vào ô nào thì bỏ lỗi của ô đó (trước đây lỗi chỉ mất khi bấm lưu lại).
    const clearZoneError = (field) => setZoneErrors(prev => (prev[field] ? { ...prev, [field]: undefined } : prev));

    // Lỗi trường bắt buộc hiển thị dưới ô nhập (thay tooltip mặc định tiếng Anh của trình duyệt).
    const validateZoneRequired = (form) => {
        const errors = {};
        const code = form.zone_code.trim();
        const name = form.zone_name.trim();
        if (!code) errors.zone_code = 'Mã khu vực không được để trống';
        else if (code.length > 80) errors.zone_code = 'Mã khu vực tối đa 80 ký tự';
        if (!name) errors.zone_name = 'Tên khu vực không được để trống';
        else if (name.length > 150) errors.zone_name = 'Tên khu vực tối đa 150 ký tự';
        setZoneErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccessMessage(null);

        // Client-side validations
        if (!validateZoneRequired(createForm)) return;
        if (createForm.building && createForm.building.trim().length > 100) {
            setError("Tên tòa nhà tối đa 100 ký tự.");
            return;
        }
        if (createForm.floor && createForm.floor.trim().length > 30) {
            setError("Tầng tối đa 30 ký tự.");
            return;
        }
        if (createForm.description && createForm.description.trim().length > 255) {
            setError("Mô tả tối đa 255 ký tự.");
            return;
        }
        const createCoords = parseZoneCoordinates(createForm.latitude, createForm.longitude);
        if (createCoords.error) {
            setError(createCoords.error);
            return;
        }

        try {
            // visitor_policy rỗng = để BE chọn mặc định (cổng → open, khu khác → grantable).
            const { visitor_policy: createPolicy, ...createRest } = createForm;
            const res = await createZone({ ...createRest, ...zoneTypePayload(createRest.zone_type), ...(createPolicy ? { visitor_policy: createPolicy } : {}), ...createCoords });
            if (res?.success) {
                setSuccessMessage('Tạo khu vực mới thành công!');
                setIsCreateModalOpen(false);
                setCreateForm({ zone_code: '', zone_name: '', zone_type: 'gate', visitor_policy: '', building: '', floor: '', description: '', latitude: '', longitude: '' });
                fetchZones();
            } else {
                setError(res?.message || 'Tạo khu vực thất bại.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi tạo.');
        }
    };

    const handleDeleteClick = (zone, e) => {
        e.stopPropagation();
        setZoneToDelete(zone);
        setIsDeleteModalOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!zoneToDelete) return;
        setIsDeleting(true);
        try {
            const res = await deleteZone(zoneToDelete.id);
            if (res?.success) {
                setSuccessMessage(`Đã xóa khu vực ${zoneToDelete.zone_name} thành công.`);
                setIsDeleteModalOpen(false);
                if (selectedZone?.id === zoneToDelete.id) {
                    setSelectedZone(null);
                }
                fetchZones();
            } else {
                setError(res?.message || 'Không thể xóa khu vực.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi xóa.');
        } finally {
            setIsDeleting(false);
            setZoneToDelete(null);
        }
    };

    const handleEditClick = (zone, e) => {
        if (e) e.stopPropagation();
        setEditForm({
            zone_code: zone.zone_code || '',
            zone_name: zone.zone_name || '',
            zone_type: zoneTypeKey(zone) || 'gate',
            status: zone.status || 'active',
            visitor_policy: zone.visitor_policy || 'grantable',
            building: zone.building || '',
            floor: zone.floor || '',
            description: zone.description || '',
            metadata_json: zone.metadata_json ? JSON.stringify(zone.metadata_json, null, 2) : '',
            latitude: zone.latitude != null ? String(zone.latitude) : '',
            longitude: zone.longitude != null ? String(zone.longitude) : ''
        });
        setSelectedZone(zone);
        setZoneErrors({});
        setIsEditModalOpen(true);
    };

    const handleEditSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccessMessage(null);

        // Client-side validations
        if (!validateZoneRequired(editForm)) return;
        if (editForm.building && editForm.building.trim().length > 100) {
            setError("Tên tòa nhà tối đa 100 ký tự.");
            return;
        }
        if (editForm.floor && editForm.floor.trim().length > 30) {
            setError("Tầng tối đa 30 ký tự.");
            return;
        }
        if (editForm.description && editForm.description.trim().length > 255) {
            setError("Mô tả tối đa 255 ký tự.");
            return;
        }

        const payload = {};
        if (editForm.zone_code.trim() !== selectedZone.zone_code) {
            payload.zone_code = editForm.zone_code.trim();
        }
        if (editForm.zone_name.trim() !== selectedZone.zone_name) {
            payload.zone_name = editForm.zone_name.trim();
        }
        if (editForm.zone_type !== zoneTypeKey(selectedZone)) {
            Object.assign(payload, zoneTypePayload(editForm.zone_type));
        }
        if (editForm.status !== selectedZone.status) {
            payload.status = editForm.status;
        }
        if (editForm.visitor_policy !== (selectedZone.visitor_policy || 'grantable')) {
            payload.visitor_policy = editForm.visitor_policy;
        }

        const oldBuilding = selectedZone.building || '';
        if (editForm.building.trim() !== oldBuilding) {
            payload.building = editForm.building.trim() === '' ? null : editForm.building.trim();
        }

        const oldFloor = selectedZone.floor || '';
        if (editForm.floor.trim() !== oldFloor) {
            payload.floor = editForm.floor.trim() === '' ? null : editForm.floor.trim();
        }

        const oldDesc = selectedZone.description || '';
        if (editForm.description.trim() !== oldDesc) {
            payload.description = editForm.description.trim() === '' ? null : editForm.description.trim();
        }

        const editCoords = parseZoneCoordinates(editForm.latitude, editForm.longitude);
        if (editCoords.error) {
            setError(editCoords.error);
            return;
        }
        if (editCoords.latitude !== (selectedZone.latitude ?? null) || editCoords.longitude !== (selectedZone.longitude ?? null)) {
            payload.latitude = editCoords.latitude;
            payload.longitude = editCoords.longitude;
        }

        let parsedMetadata = null;
        if (editForm.metadata_json.trim()) {
            try {
                parsedMetadata = JSON.parse(editForm.metadata_json);
            } catch (err) {
                setError("Định dạng JSON của metadata không hợp lệ.");
                return;
            }
        }
        const oldMetadataStr = selectedZone.metadata_json ? JSON.stringify(selectedZone.metadata_json) : '';
        const newMetadataStr = parsedMetadata ? JSON.stringify(parsedMetadata) : '';
        if (newMetadataStr !== oldMetadataStr) {
            payload.metadata_json = parsedMetadata;
        }

        if (Object.keys(payload).length === 0) {
            setSuccessMessage("Không có thay đổi nào được thực hiện.");
            setIsEditModalOpen(false);
            return;
        }

        try {
            const res = await updateZone(selectedZone.id, payload);
            if (res?.success) {
                setSuccessMessage('Cập nhật khu vực thành công!');
                setIsEditModalOpen(false);
                setSelectedZone(res.data || { ...selectedZone, ...payload });
                fetchZones();
            } else {
                setError(res?.message || 'Cập nhật khu vực thất bại.');
            }
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Lỗi khi gửi yêu cầu cập nhật.');
        }
    };

        const filteredZones = zones.filter(z => {
            const searchLower = searchTerm.toLowerCase();
            const loc = [z.building, z.floor].filter(Boolean).join(' - ').toLowerCase();
            return z.zone_name?.toLowerCase().includes(searchLower) || loc.includes(searchLower);
        });

        return (
            <div className="h-full flex flex-col space-y-4">
                {/* HEADER */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm-1 border border-platinum-tint">
                    <div>
                        <span data-ui-text="badge" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-action-blue mb-2">
                            <MapPin className="w-3.5 h-3.5" />
                            Khu vực
                        </span>
                        <h1 className="text-2xl font-bold text-midnight-indigo tracking-tight">Quản lý khu vực</h1>
                        <p className="text-slate-blue text-sm mt-1">
                            Thiết lập các khu vực giám sát và gán camera AI để quản lý hiện diện.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setIsZoneTypesOpen(true)}
                        className="inline-flex items-center justify-center px-4 py-2 bg-white border border-platinum-tint text-slate-blue rounded-xl text-sm font-semibold shadow-sm hover:bg-cloud-mist transition-all"
                    >
                        Loại khu vực
                    </button>
                    <button
                        onClick={() => { setZoneErrors({}); setIsCreateModalOpen(true); }}
                        className="inline-flex items-center justify-center px-4 py-2 bg-action-blue text-white rounded-xl text-sm font-semibold shadow-sm hover:bg-glacier-blue transition-all"
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Tạo khu vực
                    </button>
                    </div>
                </div>
                {isZoneTypesOpen && (
                    <ZoneTypesModal types={zoneTypes} onClose={() => setIsZoneTypesOpen(false)}
                        onChanged={() => { fetchZoneTypes(); fetchZones(true); }} />
                )}

                {/* MESSAGES */}
                {(error || successMessage) && (
                    <div className={`p-4 rounded-xl border flex items-center ${error ? 'bg-red-50 border-red-200 text-red-700' : 'bg-green-50 border-green-200 text-green-700'}`}>
                        {error ? <AlertTriangle className="w-5 h-5 mr-3 shrink-0" /> : <CheckCircle className="w-5 h-5 mr-3 shrink-0" />}
                        <p className="text-sm font-medium">{error || successMessage}</p>
                    </div>
                )}

                {/* MAIN CONTENT PANES */}
                <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
                    {/* ZONES LIST PANE */}
                    <div className="w-full lg:w-1/3 flex flex-col bg-white rounded-2xl shadow-sm-1 border border-platinum-tint overflow-hidden">
                        <FilterBar variant="inline" className="p-4 border-b border-platinum-tint bg-cloud-mist/30">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-blue" />
                                <input
                                    type="text"
                                    placeholder="Tìm kiếm khu vực..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue bg-white"
                                />
                            </div>
                        </FilterBar>

                        <div className={`flex-1 overflow-y-auto p-3 space-y-2${refreshing ? ' camai-refreshing' : ''}`}>
                            {initialLoading ? (
                                <div className="flex flex-col items-center justify-center h-40 text-slate-blue"><LoadingState compact label="Đang tải danh sách..." /></div>
                            ) : filteredZones.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-40 text-slate-blue opacity-70">
                                    <Map className="w-8 h-8 mb-3" />
                                    <p className="text-sm">Không tìm thấy khu vực nào</p>
                                </div>
                            ) : groupZones(filteredZones).map((b) => {
                                const bOpen = isGroupOpen(b.key, b.floors.some(f => f.zones.some(z => z.id === selectedZone?.id)));
                                return (
                                <section key={b.key} className="rounded-xl border border-platinum-tint overflow-hidden">
                                    <button type="button" onClick={() => toggleGroup(b.key, bOpen)} aria-expanded={bOpen}
                                        className="w-full flex items-center gap-2 px-3 py-2.5 bg-cloud-mist/40 hover:bg-cloud-mist text-left">
                                        <ChevronRight className={`w-4 h-4 text-slate-blue transition-transform ${bOpen ? 'rotate-90' : ''}`} />
                                        <Building2 className="w-4 h-4 text-action-blue" />
                                        <span className="flex-1 text-sm font-bold text-midnight-indigo truncate">{b.label}</span>
                                        <span className="px-2 py-0.5 rounded-full bg-white text-xs font-semibold text-slate-blue">{b.count}</span>
                                    </button>
                                    {bOpen && b.floors.map((f) => {
                                        const fOpen = isGroupOpen(f.key, f.zones.some(z => z.id === selectedZone?.id));
                                        return (
                                        <div key={f.key} className="border-t border-platinum-tint">
                                            <button type="button" onClick={() => toggleGroup(f.key, fOpen)} aria-expanded={fOpen}
                                                className="w-full flex items-center gap-2 pl-8 pr-3 py-2 hover:bg-cloud-mist/30 text-left">
                                                <ChevronRight className={`w-3.5 h-3.5 text-slate-blue transition-transform ${fOpen ? 'rotate-90' : ''}`} />
                                                <span className="flex-1 text-xs font-semibold text-slate-blue">{f.label}</span>
                                                <span className="text-xs text-slate-blue tabular-nums">{f.zones.length}</span>
                                            </button>
                                            {fOpen && (
                                                <div className="pl-8 pr-2 pb-2 space-y-1.5">
                                                    {f.zones.map((zone) => (
                                            <div
                                                key={zone.id}
                                                onClick={() => handleSelectZone(zone)}
                                                className={`p-3 rounded-xl border transition-all cursor-pointer group ${selectedZone?.id === zone.id
                                                    ? 'border-action-blue bg-blue-50/50 shadow-sm'
                                                    : 'border-platinum-tint bg-white hover:border-action-blue/50 hover:bg-cloud-mist/20'
                                                    }`}
                                            >
                                                <div className="flex justify-between items-start mb-1">
                                                    <h3 className="font-bold text-sm text-midnight-indigo">{zone.zone_name}</h3>
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            onClick={(e) => handleEditClick(zone, e)}
                                                            className="p-1 text-slate-blue hover:text-action-blue hover:bg-blue-50 rounded transition-colors"
                                                            title="Sửa khu vực"
                                                        >
                                                            <Edit2 className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button
                                                            onClick={(e) => handleDeleteClick(zone, e)}
                                                            className="p-1 text-slate-blue hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                                                            title="Xóa khu vực"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                                <p className="text-xs text-slate-blue flex items-center mt-1">
                                                    <MapPin className="w-3 h-3 mr-1" />
                                                    {[zone.building, zone.floor].filter(Boolean).join(' - ') || 'Chưa cập nhật vị trí'}
                                                </p>
                                            </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        );
                                    })}
                                </section>
                                );
                            })}
                        </div>
                        {!loading && filteredZones.length > 0 && (
                            <p className="px-4 py-3 border-t border-platinum-tint text-xs text-slate-blue">{filteredZones.length} khu vực</p>
                        )}
                    </div>

                    {/* ZONE DETAIL PANE */}
                    <div className="w-full lg:w-2/3 flex flex-col bg-white rounded-2xl shadow-sm-1 border border-platinum-tint overflow-hidden">
                        {selectedZone ? (
                            <>
                                <div className="p-4 border-b border-platinum-tint bg-cloud-mist/30 flex justify-between items-center">
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => setSelectedZone(null)}
                                            className="mr-1 px-2 py-1 rounded-lg text-xs font-semibold text-action-blue hover:bg-blue-50 transition-colors"
                                            title="Quay lại tổng quan tất cả khu vực"
                                        >
                                            ← Tất cả khu vực
                                        </button>
                                        <Map className="w-5 h-5 text-action-blue shrink-0" />
                                        <h2 className="font-bold text-midnight-indigo">{selectedZone.zone_name}</h2>
                                        <button
                                            onClick={() => setIsInfoModalOpen(true)}
                                            className="p-1 rounded-full text-action-blue hover:bg-blue-50 transition-colors"
                                            title="Xem thông tin chi tiết khu vực"
                                        >
                                            <Info className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Tab bar */}
                                <div className="border-b border-platinum-tint bg-white px-4 flex gap-0">
                                    <button
                                        onClick={() => setDetailTab('log')}
                                        className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                                            detailTab === 'log'
                                                ? 'border-action-blue text-action-blue'
                                                : 'border-transparent text-slate-blue hover:text-midnight-indigo'
                                        }`}
                                    >
                                        <History className="w-3.5 h-3.5" />
                                        Nhật ký ra/vào
                                    </button>
                                    <button
                                        onClick={() => setDetailTab('timeline')}
                                        className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                                            detailTab === 'timeline'
                                                ? 'border-action-blue text-action-blue'
                                                : 'border-transparent text-slate-blue hover:text-midnight-indigo'
                                        }`}
                                    >
                                        <Activity className="w-3.5 h-3.5" />
                                        Dòng thời gian
                                    </button>
                                </div>
                                <p className="px-4 pt-3 text-xs text-slate-blue bg-slate-50/50">
                                    {detailTab === 'log'
                                        ? 'Từng lượt camera nhận diện khuôn mặt trong khu vực: ảnh, giờ, người quen hay người lạ.'
                                        : 'Số người có mặt trong khu vực theo thời gian (đếm đầu người), không phân biệt danh tính.'}
                                </p>

                                <div className="zone-detail-content flex-1 overflow-y-auto p-4 bg-slate-50/50">
                                    {detailLoading ? (
                                        <div className="flex flex-col items-center justify-center h-40 text-slate-blue"><LoadingState compact label="Đang tải chi tiết..." /></div>
                                    ) : (
                                        <div className="space-y-6">
                                            {detailTab === 'log' && (
                                                <ZoneAccessLogCard zoneId={selectedZone.id} />
                                            )}
                                            {detailTab === 'timeline' && (
                                                <ZoneTimelineCard zoneId={selectedZone.id} zoneType={selectedZone.zone_type} />
                                            )}
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            // Chưa chọn khu vực → tổng quan ra/vào của mọi khu vực (thay cho màn trống).
                            <div className="flex-1 overflow-y-auto p-4 bg-slate-50/50">
                                <ZoneAccessLogCard
                                    zoneId={null}
                                    onOpenZone={(id) => { const z = zones.find(x => x.id === id); if (z) handleSelectZone(z); }}
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* CREATE MODAL */}
                {isCreateModalOpen && createPortal(
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4 animate-fade-in-up">
                        <div className="bg-white rounded-2xl border border-platinum-tint shadow-xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between bg-white shrink-0">
                                <h3 className="font-bold text-midnight-indigo">Tạo khu vực mới</h3>
                                <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-blue hover:text-midnight-indigo">✕</button>
                            </div>
                            <form onSubmit={handleCreateSubmit} noValidate className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mã khu vực <span className="text-red-500">*</span></label>
                                    <input type="text" value={createForm.zone_code} onChange={e => { setCreateForm({ ...createForm, zone_code: e.target.value }); clearZoneError('zone_code'); }} className={`w-full px-3 py-2 border rounded-xl text-sm ${zoneErrors.zone_code ? '!border-red-500' : 'border-platinum-tint'}`} placeholder="VD: ROOM-101" />
                                    {zoneErrors.zone_code && <p className="text-red-500 text-xs mt-1">{zoneErrors.zone_code}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tên khu vực <span className="text-red-500">*</span></label>
                                    <input type="text" value={createForm.zone_name} onChange={e => { setCreateForm({ ...createForm, zone_name: e.target.value }); clearZoneError('zone_name'); }} className={`w-full px-3 py-2 border rounded-xl text-sm ${zoneErrors.zone_name ? '!border-red-500' : 'border-platinum-tint'}`} placeholder="VD: Phòng họp 1" />
                                    {zoneErrors.zone_name && <p className="text-red-500 text-xs mt-1">{zoneErrors.zone_name}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Loại khu vực <span className="text-red-500">*</span></label>
                                    <div className="flex gap-2">
                                        <select value={createForm.zone_type} onChange={e => setCreateForm({ ...createForm, zone_type: e.target.value })} className="flex-1 min-w-0 px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white">
                                            {zoneTypeOptions}
                                        </select>
                                        <button type="button" onClick={() => setIsZoneTypesOpen(true)} title="Thêm / sửa loại khu vực" className="px-3 py-2 border border-platinum-tint rounded-xl text-xs font-semibold text-action-blue hover:bg-blue-50 whitespace-nowrap">Quản lý loại</button>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Khách đến làm việc</label>
                                    <select value={createForm.visitor_policy} onChange={e => setCreateForm({ ...createForm, visitor_policy: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white">
                                        <option value="">Mặc định ({zoneTypePayload(createForm.zone_type).zone_type === 'gate' ? 'mở cho mọi khách' : 'người được gặp cấp'})</option>
                                        {VISITOR_POLICY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                    </select>
                                </div>
                                <div className="flex gap-4">
                                    <div className="flex-1">
                                        <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tòa nhà</label>
                                        <input type="text" list="create-zone-buildings" autoComplete="off" value={createForm.building} onChange={e => setCreateForm({ ...createForm, building: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white" placeholder="VD: Tòa nhà A" title="Chọn từ gợi ý hoặc nhập tòa nhà mới" />
                                        <datalist id="create-zone-buildings">{zoneLocationOptions(zones).buildings.map(v => <option key={v} value={v} />)}</datalist>
                                    </div>
                                    <div className="flex-1">
                                        <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tầng</label>
                                        <input type="text" list="create-zone-floors" autoComplete="off" value={createForm.floor} onChange={e => setCreateForm({ ...createForm, floor: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white" placeholder="VD: Tầng 1" title="Chọn từ gợi ý hoặc nhập tầng mới" />
                                        <datalist id="create-zone-floors">{zoneLocationOptions(zones, createForm.building || '').floors.map(v => <option key={v} value={v} />)}</datalist>
                                    </div>
                                </div>
                                <ZoneLocationPicker
                                    latitude={createForm.latitude}
                                    longitude={createForm.longitude}
                                    onChange={(latitude, longitude) => setCreateForm({ ...createForm, latitude, longitude })}
                                />
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mô tả</label>
                                    <textarea rows="3" value={createForm.description} onChange={e => setCreateForm({ ...createForm, description: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm resize-none" placeholder="Mô tả chức năng khu vực..." />
                                </div>
                                <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-platinum-tint">
                                    <button type="button" onClick={() => setIsCreateModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-blue border border-platinum-tint rounded-xl hover:bg-cloud-mist">Hủy</button>
                                    <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-action-blue rounded-xl hover:bg-glacier-blue">Tạo mới</button>
                                </div>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}

                {/* EDIT MODAL */}
                {isEditModalOpen && selectedZone && createPortal(
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4 animate-fade-in-up">
                        <div className="bg-white rounded-2xl border border-platinum-tint shadow-xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between bg-white shrink-0">
                                <h3 className="font-bold text-midnight-indigo">Cập nhật khu vực</h3>
                                <button onClick={() => setIsEditModalOpen(false)} className="text-slate-blue hover:text-midnight-indigo">✕</button>
                            </div>
                            <form onSubmit={handleEditSubmit} noValidate className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mã khu vực <span className="text-red-500">*</span></label>
                                    <input type="text" value={editForm.zone_code} onChange={e => { setEditForm({ ...editForm, zone_code: e.target.value }); clearZoneError('zone_code'); }} className={`w-full px-3 py-2 border rounded-xl text-sm ${zoneErrors.zone_code ? '!border-red-500' : 'border-platinum-tint'}`} placeholder="VD: ROOM-101" />
                                    {zoneErrors.zone_code && <p className="text-red-500 text-xs mt-1">{zoneErrors.zone_code}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tên khu vực <span className="text-red-500">*</span></label>
                                    <input type="text" value={editForm.zone_name} onChange={e => { setEditForm({ ...editForm, zone_name: e.target.value }); clearZoneError('zone_name'); }} className={`w-full px-3 py-2 border rounded-xl text-sm ${zoneErrors.zone_name ? '!border-red-500' : 'border-platinum-tint'}`} placeholder="VD: Phòng họp 1" />
                                    {zoneErrors.zone_name && <p className="text-red-500 text-xs mt-1">{zoneErrors.zone_name}</p>}
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Loại khu vực <span className="text-red-500">*</span></label>
                                        <select value={editForm.zone_type} onChange={e => setEditForm({ ...editForm, zone_type: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white">
                                            {zoneTypeOptions}
                                        </select>
                                        <button type="button" onClick={() => setIsZoneTypesOpen(true)} className="mt-1 text-[11px] font-semibold text-action-blue hover:underline">Quản lý loại khu vực</button>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Trạng thái <span className="text-red-500">*</span></label>
                                        <select value={editForm.status} onChange={e => setEditForm({ ...editForm, status: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white">
                                            <option value="active">Đang hoạt động</option>
                                            <option value="inactive">Không hoạt động</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Khách đến làm việc</label>
                                    <select value={editForm.visitor_policy} onChange={e => setEditForm({ ...editForm, visitor_policy: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white">
                                        {VISITOR_POLICY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                    </select>
                                    <p data-ui-text="secondary" className="text-[11px] text-slate-blue mt-1">Lượt khách đã duyệt giữ nguyên khu đã cấp; chính sách mới áp cho lần duyệt / sửa khu sau.</p>
                                </div>
                                <div className="flex gap-4">
                                    <div className="flex-1">
                                        <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tòa nhà</label>
                                        <input type="text" list="edit-zone-buildings" autoComplete="off" value={editForm.building} onChange={e => setEditForm({ ...editForm, building: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white" placeholder="VD: Tòa nhà A" title="Chọn từ gợi ý hoặc nhập tòa nhà mới" />
                                        <datalist id="edit-zone-buildings">{zoneLocationOptions(zones).buildings.map(v => <option key={v} value={v} />)}</datalist>
                                    </div>
                                    <div className="flex-1">
                                        <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tầng</label>
                                        <input type="text" list="edit-zone-floors" autoComplete="off" value={editForm.floor} onChange={e => setEditForm({ ...editForm, floor: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm bg-white" placeholder="VD: Tầng 1" title="Chọn từ gợi ý hoặc nhập tầng mới" />
                                        <datalist id="edit-zone-floors">{zoneLocationOptions(zones, editForm.building || '').floors.map(v => <option key={v} value={v} />)}</datalist>
                                    </div>
                                </div>
                                <ZoneLocationPicker
                                    latitude={editForm.latitude}
                                    longitude={editForm.longitude}
                                    onChange={(latitude, longitude) => setEditForm({ ...editForm, latitude, longitude })}
                                />
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mô tả</label>
                                    <textarea rows="2" value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm resize-none" placeholder="Mô tả chức năng khu vực..." />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Metadata (JSON format)</label>
                                    <textarea rows="3" value={editForm.metadata_json} onChange={e => setEditForm({ ...editForm, metadata_json: e.target.value })} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm font-mono resize-none" placeholder='VD: { "note": "Ghi chú thêm" }' />
                                </div>
                                <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-platinum-tint">
                                    <button type="button" onClick={() => setIsEditModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-blue border border-platinum-tint rounded-xl hover:bg-cloud-mist">Hủy</button>
                                    <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-action-blue rounded-xl hover:bg-glacier-blue">Lưu thay đổi</button>
                                </div>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}

                {/* INFO MODAL */}
                {isInfoModalOpen && selectedZone && createPortal(
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4" onClick={() => setIsInfoModalOpen(false)}>
                        <div className="bg-white rounded-2xl border border-platinum-tint shadow-xl max-w-md w-full overflow-hidden" onClick={e => e.stopPropagation()}>
                            <div className="px-6 py-4 border-b border-platinum-tint bg-cloud-mist/30 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Info className="w-4 h-4 text-action-blue" />
                                    <h3 className="font-bold text-midnight-indigo">Thông tin khu vực</h3>
                                </div>
                                <button onClick={() => setIsInfoModalOpen(false)} className="p-1.5 text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist rounded-lg transition-colors">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-action-blue flex items-center justify-center shrink-0">
                                        <Map className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="font-bold text-midnight-indigo text-base">{selectedZone.zone_name}</p>
                                        <p className="text-xs font-mono text-slate-400 mt-0.5">{selectedZone.zone_code || selectedZone.id}</p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-3 gap-2.5 pt-2">
                                    <div className="bg-cloud-mist/40 rounded-xl p-3">
                                        <p data-ui-text="label" className="text-[10px] font-bold text-slate-blue uppercase tracking-wider mb-1">Loại khu vực</p>
                                        <p className="text-sm font-semibold text-midnight-indigo">
                                            {zoneTypeLabel(selectedZone)}
                                        </p>
                                    </div>
                                    <div className="bg-cloud-mist/40 rounded-xl p-3">
                                        <p data-ui-text="label" className="text-[10px] font-bold text-slate-blue uppercase tracking-wider mb-1">Trạng thái</p>
                                        <span className={`inline-flex items-center gap-1 text-xs font-bold ${selectedZone.status === 'active' || !selectedZone.status ? 'text-emerald-700' : 'text-slate-500'}`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${selectedZone.status === 'inactive' ? 'bg-slate-400' : 'bg-emerald-500'}`} />
                                            {selectedZone.status === 'inactive' ? 'Không hoạt động' : 'Đang hoạt động'}
                                        </span>
                                    </div>
                                    <div className="bg-cloud-mist/40 rounded-xl p-3">
                                        <p data-ui-text="label" className="text-[10px] font-bold text-slate-blue uppercase tracking-wider mb-1">Khách đến làm việc</p>
                                        <p className={`text-sm font-semibold ${selectedZone.visitor_policy === 'restricted' ? 'text-red-700' : 'text-midnight-indigo'}`}>
                                            {VISITOR_POLICY_LABELS[selectedZone.visitor_policy] || '—'}
                                        </p>
                                    </div>
                                    <div className="bg-cloud-mist/40 rounded-xl p-3">
                                        <p data-ui-text="label" className="text-[10px] font-bold text-slate-blue uppercase tracking-wider mb-1">Tòa nhà</p>
                                        <p className="text-sm font-semibold text-midnight-indigo">{selectedZone.building || 'Chưa cung cấp'}</p>
                                    </div>
                                    <div className="bg-cloud-mist/40 rounded-xl p-3">
                                        <p data-ui-text="label" className="text-[10px] font-bold text-slate-blue uppercase tracking-wider mb-1">Tầng</p>
                                        <p className="text-sm font-semibold text-midnight-indigo">{selectedZone.floor || 'Chưa cung cấp'}</p>
                                    </div>
                                </div>
                                {selectedZone.description && (
                                    <div className="bg-cloud-mist/40 rounded-xl p-3">
                                        <p data-ui-text="label" className="text-[10px] font-bold text-slate-blue uppercase tracking-wider mb-1">Mô tả</p>
                                        <p className="text-sm text-midnight-indigo">{selectedZone.description}</p>
                                    </div>
                                )}
                                {selectedZone.createdAt && (
                                    <div className="bg-cloud-mist/40 rounded-xl p-3">
                                        <p data-ui-text="label" className="text-[10px] font-bold text-slate-blue uppercase tracking-wider mb-1">Ngày tạo</p>
                                        <p className="text-sm font-semibold text-midnight-indigo">
                                            {new Date(selectedZone.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

                {/* DELETE MODAL */}
                {isDeleteModalOpen && zoneToDelete && createPortal(
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4 animate-fade-in-up">
                        <div className="bg-white rounded-2xl border border-platinum-tint shadow-xl max-w-sm w-full flex flex-col overflow-hidden">
                            <div className="p-6 text-center">
                                <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <AlertTriangle className="w-8 h-8" />
                                </div>
                                <h3 className="text-lg font-bold text-midnight-indigo mb-2">Xác nhận xóa khu vực</h3>
                                <p className="text-sm text-slate-blue mb-1">
                                    Bạn có chắc chắn muốn xóa khu vực <span className="font-bold text-midnight-indigo">{zoneToDelete.zone_name}</span>?
                                </p>
                            </div>
                            <div className="p-4 bg-cloud-mist/30 border-t border-platinum-tint flex justify-end gap-3">
                                <button onClick={() => setIsDeleteModalOpen(false)} disabled={isDeleting} className="px-4 py-2 bg-white border border-platinum-tint text-slate-blue font-semibold rounded-xl text-sm hover:bg-cloud-mist">Hủy</button>
                                <button onClick={handleConfirmDelete} disabled={isDeleting} className="inline-flex items-center px-4 py-2 bg-red-600 text-white font-semibold rounded-xl text-sm hover:bg-red-700">
                                    {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Xóa vĩnh viễn'}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
            </div>
        );
    };

export default ZoneManagement;
