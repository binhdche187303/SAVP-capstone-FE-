import LoadingState from '../../components/common/LoadingState';
import { countBy } from '../../hooks/useFilterCounts';
import { matchesFilter } from '../../utils/filterSelection';
import PageHeading from '../../components/common/PageHeading';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import StatisticGrid from '../../components/common/StatisticGrid';
import StatisticCard from '../../components/common/StatisticCard';
import ReportActions from '../../components/common/ReportActions';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import CalendarRangePresets from '../../components/common/CalendarRangePresets';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import { AlertCircle, AlertTriangle, ArrowUpDown, Calendar, CalendarCheck, Car, Check, ChevronDown, Clock, Eye, Film, Map, RefreshCw, Route, Filter, Search, User, Loader2 } from 'lucide-react';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import ExportMenu from '../../components/report/ExportMenu';
import { downloadReport, currentUserName, fmtVN } from '../../utils/exportExcel';
import toast from '../../utils/toast';
import { hasPermission } from '../../utils/permissionUtils';

import JourneyEventViewer from '../../components/journey/JourneyEventViewer';
import ThumbnailImage from '../../components/common/ThumbnailImage';
import { getUsers, getUserById } from '../../service/businessAdminServices';
import { getUserJourney, getMyUserJourney } from '../../service/campusService';
import { buildJourneyRows, dirOf, typeOf } from './journeyRows';
import './UserJourney.css';
import useRefreshState from '../../hooks/useRefreshState';

/* ─── helpers ─────────────────────────────────────────────── */
const getVNTodayString = () => {
    const now = new Date();
    const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    return vn.toISOString().split('T')[0];
};

const toVNTime = (utcStr) => {
    if (!utcStr) return '';
    const d = new Date(utcStr);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
};

const toVNFull = (utcStr) => {
    if (!utcStr) return '';
    return new Date(utcStr).toLocaleString('vi-VN', {
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        day: '2-digit', month: '2-digit', year: 'numeric',
        timeZone: 'Asia/Ho_Chi_Minh',
    });
};

const formatDuration = (ms) => {
    if (!ms || ms <= 0) return null;
    const totalMin = Math.round(ms / 60000);
    if (totalMin < 60) return `${totalMin} phút`;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
};

const MAX_RANGE_DAYS = 31;

const toVNDateKey = (utcStr) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(utcStr));

const formatDateVN = (dateKey) => new Date(dateKey + 'T00:00:00').toLocaleDateString('vi-VN');

const formatDayHeading = (dateKey) => {
    const text = new Date(dateKey + 'T00:00:00').toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
    return text.charAt(0).toUpperCase() + text.slice(1);
};

const dayDiff = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

const TYPE_LABELS = { gate: 'Cổng', meeting: 'Phòng họp', zone: 'Khu vực' };

/** Tên nơi chốn của 1 sự kiện — dùng cho bộ lọc "nơi" và cột Excel. */
const getPlace = (event) => {
    const type = (event.type || '').toLowerCase();
    if (type === 'meeting') return event.roomName || null;
    return event.zoneName || null;
};

const FULL_SCOPE_ROLES = ['SYSTEM_ADMIN', 'BUSINESS_ADMIN', 'ADMIN', 'GUARD'];
const roleCodes = (user) => (user?.roles || []).map(r => (typeof r === 'string' ? r : r.roleCode || r.role_code || '').toUpperCase());
const hasFullScope = (user) => roleCodes(user).some(r => FULL_SCOPE_ROLES.includes(r));
// Phiên cũ chưa có user.permissions ⇒ theo vai trò như trước (BE vẫn kiểm quyền).
const canViewOthers = (user) => !!user && (Array.isArray(user.permissions)
    ? hasPermission('zones.gate_log.read')
    : hasFullScope(user));

/* ─── component ───────────────────────────────────────────── */
const UserJourney = () => {
    const [eventsPerPage, setEventsPerPage] = useState(10);
    const [searchParams, setSearchParams] = useSearchParams();

    const localUser = React.useMemo(() => {
        try {
            const userStr = localStorage.getItem('user');
            return userStr ? JSON.parse(userStr) : null;
        } catch {
            return null;
        }
    }, []);

    // Xem hành trình người khác theo bảng phân quyền (zones.gate_log.read), không theo tên vai trò.
    // Vai trò toàn trường xem mọi người; còn lại (vd Trưởng đơn vị) chỉ người trong phòng ban mình (BE kiểm lại).
    const isSelfOnly = !canViewOthers(localUser);
    const isDeptScoped = !isSelfOnly && !hasFullScope(localUser);

    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(() => (localUser && !hasFullScope(localUser) ? localUser : null));
    const [searchQuery, setSearchQuery] = useState(() => (localUser && !hasFullScope(localUser) ? localUser.fullName || '' : ''));
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [usersLoading, setUsersLoading] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    const [date, setDate] = useState(searchParams.get('date') || getVNTodayString());
    const [dateTo, setDateTo] = useState(searchParams.get('to') || searchParams.get('date') || getVNTodayString());
    const [typeFilter, setTypeFilter] = useState('');
    const [placeFilter, setPlaceFilter] = useState('');
    const isRange = dateTo !== date;
    const rangeError = dateTo < date
        ? 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.'
        : dayDiff(date, dateTo) + 1 > MAX_RANGE_DAYS ? `Chỉ xem tối đa ${MAX_RANGE_DAYS} ngày một lần.` : null;

    const [journeyData, setJourneyData] = useState(null);
    const [busyFormat, setBusyFormat] = useState(null);
    const [loading, setLoading] = useState(false);
    const { initialLoading } = useRefreshState(loading);
    const [error, setError] = useState(null);

    const [page, setPage] = useState(1);
    const [sortAsc, setSortAsc] = useState(true);
    const [expanded, setExpanded] = useState(() => new Set());


    // Cửa sổ chi tiết 1 lượt ghi nhận: Ảnh / Xem video / Hành trình.
    const [viewer, setViewer] = useState(null);
    const canWatch = hasPermission('hgvision.camera.read'); // video, hành trình lấy từ hệ thống camera

    const dropdownRef = useRef(null);
    const urlUserId = searchParams.get('userId');
    const autoLoadedRef = useRef(false);

    /* Gõ để tìm người; cuộn để tải thêm các kết quả khớp. */
    const [usersPage, setUsersPage] = useState(1);
    const [usersHasMore, setUsersHasMore] = useState(false);
    const [usersTotal, setUsersTotal] = useState(null);
    const usersReqRef = useRef(0);
    // Đã chọn người thì ô hiện tên người đó — mở lại vẫn duyệt cả danh sách, không lọc theo tên.
    const effectiveQuery = (selectedUser && searchQuery === selectedUser.fullName) ? '' : searchQuery.trim();

    const fetchUsers = useCallback(async (query, page) => {
        if (isSelfOnly) return;
        const reqId = ++usersReqRef.current;
        setUsersLoading(true);
        try {
            const params = { limit: USER_PAGE_SIZE, page };
            if (query) params.search = query;
            if (isDeptScoped && localUser?.departmentId) params.departmentId = localUser.departmentId;
            const res = await getUsers(params);
            if (reqId !== usersReqRef.current || !res?.success) return;
            const rows = res.data || [];
            const total = res.total ?? res.meta?.total ?? null;
            setUsers((prev) => (page === 1 ? rows : [...prev, ...rows]));
            setUsersPage(page);
            setUsersTotal(total);
            setUsersHasMore(total != null ? page * USER_PAGE_SIZE < total : rows.length === USER_PAGE_SIZE);
            if (page === 1) setActiveIndex(-1);
        } catch (_) { /* ignore */ }
        finally { if (reqId === usersReqRef.current) setUsersLoading(false); }
    }, [isSelfOnly, isDeptScoped, localUser]);

    useEffect(() => {
        setUsers([]);
        setUsersPage(1);
        setUsersHasMore(false);
        setUsersTotal(null);
        if (isSelfOnly || !isDropdownOpen || !effectiveQuery) {
            setUsersLoading(false);
            return undefined;
        }
        setUsersLoading(true);
        const t = setTimeout(() => fetchUsers(effectiveQuery, 1), effectiveQuery ? 300 : 0);
        return () => { clearTimeout(t); usersReqRef.current++; };
    }, [effectiveQuery, isDropdownOpen, fetchUsers, isSelfOnly]);

    const onUsersScroll = (e) => {
        const el = e.currentTarget;
        if (usersHasMore && !usersLoading && el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
            fetchUsers(effectiveQuery, usersPage + 1);
        }
    };


    /* auto-select user from URL — runs once per urlUserId, never re-runs after clear */
    useEffect(() => {
        if (isSelfOnly) return;
        if (!urlUserId || autoLoadedRef.current) return;
        autoLoadedRef.current = true;
        (async () => {
            try {
                // GET /users không lọc theo id ⇒ lấy thẳng người dùng theo id (DB có hàng chục nghìn tài khoản).
                const res = await getUserById(urlUserId);
                const match = res?.success ? res.data : null;
                if (match?.id) {
                    setSelectedUser(match);
                    setSearchQuery(match.fullName);
                }
            } catch (_) { /* ignore */ }
        })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [urlUserId, isSelfOnly]);

    useEffect(() => {
        const handler = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target))
                setIsDropdownOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    /* fetch journey */
    // isSelfOnly (EMPLOYEE) không có quyền zones.gate_log.read (BE campus/user-journey
    // admin route) — dùng GET /campus/user-journey/me (JWT-only, tự lọc theo user hiện tại,
    // userId lấy từ token) thay thế. Route "me" trả ĐẦY ĐỦ 3 nguồn (cổng/họp/khu vực) giống
    // hệt bản admin, chỉ khác ở chỗ luôn tự khoá vào chính user đang đăng nhập.
    const fetchJourney = useCallback(async () => {
        if (!selectedUser || rangeError) return;
        setLoading(true);
        setError(null);
        try {
            const range = isRange ? { date, to: dateTo } : { date };
            const res = isSelfOnly
                ? await getMyUserJourney(range)
                : await getUserJourney({ userId: selectedUser.id || selectedUser.uuid, ...range });
            if (res?.success) {
                setJourneyData(res.data);
                setPage(1);
                setTypeFilter('');
                setPlaceFilter('');
                setSearchParams({ userId: selectedUser.id || selectedUser.uuid, ...range });
            } else {
                setError(res?.message || 'Không thể tải hành trình di chuyển.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi tải hành trình.');
        } finally {
            setLoading(false);
        }
    }, [selectedUser, date, dateTo, isRange, rangeError, setSearchParams, isSelfOnly]);

    useEffect(() => {
        if (selectedUser) fetchJourney();
        else setJourneyData(null);
    }, [selectedUser, date, dateTo, fetchJourney]);

    /* dòng hiển thị: zone appear+disappear gộp thành 1 lượt ở, theo giờ tăng dần */
    const journeyRows = React.useMemo(() => buildJourneyRows(journeyData?.events || []), [journeyData?.events]);

    /* các nơi xuất hiện trong dữ liệu đã tải — nguồn cho dropdown lọc nơi */
    const placeOptions = React.useMemo(() => {
        const set = new Set();
        journeyRows.forEach(e => {
            if (typeFilter && (e.type || '').toLowerCase() !== typeFilter) return;
            const p = getPlace(e);
            if (p) set.add(p);
        });
        return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
    }, [journeyRows, typeFilter]);

    /* đã áp bộ lọc loại + nơi (lọc phía FE trên dữ liệu đã tải); mặc định cũ → mới */
    const sortedEvents = React.useMemo(() => {
        const rows = journeyRows.filter(e => (!typeFilter || typeOf(e) === typeFilter) && (matchesFilter(placeFilter, getPlace(e))));
        return sortAsc ? rows : [...rows].reverse();
    }, [journeyRows, typeFilter, placeFilter, sortAsc]);

    // Số đếm cạnh lựa chọn ô "Vị trí" (đếm tại chỗ theo loại sự kiện đang chọn).
    const placeCounts = React.useMemo(() => countBy(
        journeyRows.filter(e => !typeFilter || typeOf(e) === typeFilter),
        getPlace,
    ), [journeyRows, typeFilter]);

    useEffect(() => { setPage(1); }, [typeFilter, placeFilter, sortAsc]);
    useEffect(() => { setExpanded(new Set()); }, [journeyData]);

    /* dòng phụ dưới số đếm của 4 card */
    const cardHelpers = React.useMemo(() => {
        const of = (t) => journeyRows.filter(e => typeOf(e) === t);
        const gates = of('gate');
        const meetings = of('meeting');
        const zones = of('zone');
        const ends = journeyRows.map(e => e.endTime || e.time).sort((a, b) => new Date(a) - new Date(b));
        const days = new Set(journeyRows.map(e => toVNDateKey(e.time))).size;
        const meetingMs = meetings.reduce((sum, e) => sum + (e.durationMs || 0), 0);
        return {
            '': !journeyRows.length ? null : isRange ? `${days} ngày có hoạt động`
                : `Đầu ${toVNTime(journeyRows[0].time)} · Cuối ${toVNTime(ends[ends.length - 1])}`,
            gate: `${gates.filter(e => dirOf(e) === 'enter').length} vào · ${gates.filter(e => ['leave', 'exit'].includes(dirOf(e))).length} ra`,
            meeting: !meetings.length ? 'Không có buổi họp' : formatDuration(meetingMs) ? `Tổng ${formatDuration(meetingMs)}` : 'Chưa rõ thời lượng',
            zone: `${new Set(zones.map(getPlace).filter(Boolean)).size} khu vực khác nhau`,
        };
    }, [journeyRows, isRange]);

    const toggleRow = (key) => setExpanded(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    const handleExport = async (format, extra = {}) => {
        if (sortedEvents.length === 0) return;
        setBusyFormat(format);
        try {
            const rows = sortedEvents.map(e => {
                const type = (e.type || '').toLowerCase();
                const dir = (e.direction || '').toLowerCase();
                return {
                    day: formatDateVN(toVNDateKey(e.time)),
                    time: toVNTime(e.time),
                    until: e.endTime ? toVNTime(e.endTime) : '',
                    duration: formatDuration(e.durationMs) || '',
                    type: TYPE_LABELS[type] || type,
                    dir: dir === 'enter' ? 'Vào' : dir === 'leave' || dir === 'exit' ? 'Ra' : dir === 'stay' ? 'Lượt ở' : '',
                    place: getPlace(e) || '',
                    plate: e.plateNumber || '',
                    detail: e.detail || '',
                    camera: e.deviceName || '',
                    camCode: e.deviceCode || '',
                    group: (e.groupNames || []).join(', '),
                };
            });
            const who = (selectedUser?.fullName || journeyData?.fullName || 'nhan-vien').replace(/[\\/:*?"<>|]/g, '');
            const exportedAt = new Date();
            const byType = {};
            sortedEvents.forEach(e => { const t = TYPE_LABELS[(e.type || '').toLowerCase()] || e.type || 'Khác'; byType[t] = (byType[t] || 0) + 1; });
            await downloadReport({
                format,
                standard: extra,
                period: { from: date, to: isRange ? dateTo : date },
                docTitle: `Lịch sử di chuyển của ${selectedUser?.fullName || journeyData?.fullName || 'nhân sự'}`,
                dataSource: 'Hệ thống VISMA — camera nhận diện tại cổng, phòng họp và khu vực',
                fileName: `Hanh-trinh_${who}_${date}${isRange ? `_den_${dateTo}` : ''}`,
                title: 'BÁO CÁO LỊCH SỬ DI CHUYỂN THEO NGƯỜI',
                subtitle: 'Các lần camera ghi nhận một người (cổng, phòng họp, khu vực) trong khoảng thời gian đã chọn',
                info: [
                    { section: 'Phạm vi báo cáo' },
                    ['Họ tên', selectedUser?.fullName || journeyData?.fullName || ''],
                    ['Mã nhân sự', selectedUser?.employeeCode || selectedUser?.employee_code || ''],
                    ['Khoảng thời gian', rangeLabel],
                    ['Bộ lọc loại', typeFilter ? (TYPE_LABELS[typeFilter] || typeFilter) : 'Tất cả loại'],
                    ['Bộ lọc nơi', placeFilter || 'Tất cả nơi'],
                    { section: 'Kết quả tổng hợp' },
                    ['Tổng số sự kiện', sortedEvents.length],
                    ...Object.entries(byType).map(([t, n]) => [`Số sự kiện: ${t}`, n]),
                    { section: 'Thông tin xuất' },
                    ['Người xuất', currentUserName()],
                    ['Thời điểm xuất', fmtVN(exportedAt)],
                ],
                sheets: [{
                    name: 'Hành trình',
                    freezeCols: 2,
                    columns: [
                        { header: 'Ngày', key: 'day', width: 12 },
                        { header: 'Giờ', key: 'time', width: 9 },
                        { header: 'Đến', key: 'until', width: 9 },
                        { header: 'Thời lượng', key: 'duration', width: 12 },
                        { header: 'Loại', key: 'type', width: 14 },
                        { header: 'Hướng', key: 'dir', width: 8, align: 'center' },
                        { header: 'Nơi', key: 'place', width: 26 },
                        { header: 'Biển số', key: 'plate', width: 13 },
                        { header: 'Chi tiết', key: 'detail', width: 46, wrap: true },
                        { header: 'Camera', key: 'camera', width: 26 },
                        { header: 'Mã camera', key: 'camCode', width: 17 },
                        { header: 'Nhóm camera', key: 'group', width: 26, wrap: true },
                    ],
                    rows,
                }],
            });
            toast.success(extra.mode === 'standard' ? `Đã tải bản quy chuẩn (${format.toUpperCase()}).` : format === 'pdf' ? 'Đã mở bản in — chọn “Lưu thành PDF”.' : `Đã xuất ${rows.length} sự kiện (${{ xlsx: 'Excel', docx: 'Word' }[format]}).`);
        } catch (err) {
            return { success: false, message: err?.message || 'Không xuất được báo cáo.' };
        } finally {
            setBusyFormat(null);
        }
    };

    const rangeLabel = isRange ? `${formatDateVN(date)} → ${formatDateVN(dateTo)}` : formatDateVN(date);

    const totalEvents = sortedEvents.length;
    const totalPages = Math.ceil(totalEvents / eventsPerPage);
    const currentEvents = React.useMemo(() => {
        const start = (page - 1) * eventsPerPage;
        return sortedEvents.slice(start, start + eventsPerPage);
    }, [sortedEvents, page, eventsPerPage]);

    /* ── Một dòng sự kiện (gọn, bấm để mở chi tiết) ── */
    const rowKey = (e) => `${typeOf(e)}|${e.time}|${getPlace(e) || ''}|${e.deviceCode || e.deviceName || ''}`;

    const renderRow = (event) => {
        const type = typeOf(event);
        const dir = dirOf(event);
        const key = rowKey(event);
        const isOpen = expanded.has(key);
        const isKiosk = event.source === 'kiosk';
        const duration = formatDuration(event.durationMs);
        const tone = type === 'gate' ? (dir === 'enter' ? 'enter' : 'leave') : type;
        const tagCls =
            type === 'gate' ? (dir === 'enter' ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700') :
            type === 'meeting' ? 'bg-blue-100 text-action-blue' :
            'bg-purple-100 text-royal-amethyst';
        const tagLabel =
            type === 'gate' ? (dir === 'enter' ? 'Vào cổng' : 'Ra cổng') :
            isKiosk ? 'Máy điểm danh' :
            type === 'meeting' ? 'Phòng họp' : 'Khu vực';
        const partial = type === 'zone' && dir === 'appear' ? 'chỉ ghi nhận vào'
            : type === 'zone' && dir === 'disappear' ? 'chỉ ghi nhận rời' : null;
        const description = type === 'gate'
            ? (dir === 'enter' ? 'Ghi nhận lượt xe vào cổng' : 'Ghi nhận lượt xe ra cổng')
            : type === 'zone'
                ? (dir === 'stay' ? 'Có mặt tại khu vực' : dir === 'disappear' ? 'Ghi nhận rời khỏi khu vực' : 'Ghi nhận hiện diện tại khu vực')
                : isKiosk ? 'Điểm danh bằng khuôn mặt tại máy'
                    : event.detail || 'Ghi nhận tham dự cuộc họp';
        const camera = event.deviceName || event.deviceCode;
        // Người (khu vực / phòng họp): ảnh toàn thân như HGVision; xe ở cổng giữ ảnh toàn cảnh.
        const photoType = type === 'gate' ? undefined : 'body';
        const openViewer = (id, tab, time = event.time) => setViewer({
            eventId: id,
            tab,
            photoType,
            title: getPlace(event) || 'Chi tiết lượt ghi nhận',
            subtitle: [toVNFull(time), camera].filter(Boolean).join(' · '),
        });
        // Phiên gộp nhiều lượt camera: mỗi lượt xem được ảnh, clip và hành trình của chính nó.
        const sightings = event.sightings?.length > 1 ? event.sightings : null;
        const photos = sightings
            ? sightings.map((s) => ({ id: s.eventId, time: s.time, caption: toVNFull(s.time).split(' ')[0] }))
            : event.endTime && !event.sightings
                ? [{ id: event.sourceEventId, caption: 'Lúc vào' }, { id: event.endSourceEventId, time: event.endTime, caption: 'Lúc rời' }]
                : [{ id: event.sourceEventId }];

        return (
            <li key={key} className="journey-row" data-tone={tone} data-open={isOpen || undefined}>
                <div className="journey-row-line">
                    <button type="button" className="journey-row-main" aria-expanded={isOpen} onClick={() => toggleRow(key)}>
                        <span data-ui-text="primary" className="journey-row-time" title={toVNFull(event.time)}>
                            {toVNTime(event.time)}
                            {event.endTime && <span title={toVNFull(event.endTime)}> → {toVNTime(event.endTime)}</span>}
                        </span>
                        <span className="journey-row-tag"><span data-ui-text="badge" className={`journey-event-badge ${tagCls}`}>{tagLabel}</span></span>
                        <span className="journey-row-place">
                            <span data-ui-text="primary" className="font-semibold">{getPlace(event) || '—'}</span>
                            {duration && <span data-ui-text="secondary" className="journey-row-muted"> · {duration}</span>}
                            {partial && <span data-ui-text="secondary" className="journey-row-muted"> · {partial}</span>}
                            {type === 'meeting' && event.meetingTitle && <span data-ui-text="secondary" className="journey-row-muted"> · {event.meetingTitle}</span>}
                            {type === 'gate' && event.plateNumber && <span data-ui-text="primary" className="journey-event-plate">{event.plateNumber}</span>}
                        </span>
                        <span data-ui-text="secondary" className="journey-row-camera">{camera || ''}</span>
                        <ChevronDown className="journey-row-chevron" aria-hidden="true" />
                    </button>
                    <span className="journey-row-thumb-slot">
                        {event.sourceEventId && (
                            <ThumbnailImage hideOnError eventId={event.sourceEventId} type={photoType}
                                className={photoType ? 'journey-row-thumb journey-row-thumb-body' : 'journey-row-thumb aspect-video'}
                                onClick={() => openViewer(event.sourceEventId, 'photo')} />
                        )}
                    </span>
                </div>
                {event.afterExitAt && (
                    <p data-ui-text="secondary" className="journey-row-warn">
                        <AlertTriangle size={13} aria-hidden="true" />
                        Ghi nhận khi đã ra cổng lúc {toVNTime(event.afterExitAt)} — có thể camera lệch giờ.
                    </p>
                )}
                {isOpen && (
                    <dl className={`journey-row-details${photoType ? ' journey-row-details-body' : ''}`}>
                        <div><dt data-ui-text="label">Mô tả</dt><dd data-ui-text="body">{description}</dd></div>
                        {camera && <div><dt data-ui-text="label">{isKiosk ? 'Thiết bị' : 'Camera'}</dt><dd data-ui-text="body">{event.deviceName || '—'}{event.deviceCode && event.deviceName ? ` (${event.deviceCode})` : ''}</dd></div>}
                        {event.groupNames?.length > 0 && <div><dt data-ui-text="label">Nhóm camera</dt><dd data-ui-text="body">{event.groupNames.join(', ')}</dd></div>}
                        <div><dt data-ui-text="label">Thời điểm</dt><dd data-ui-text="body">{toVNFull(event.time)}{event.endTime ? ` → ${toVNFull(event.endTime)}` : ''}</dd></div>
                        {type === 'meeting' && event.eventCount > 0 && <div><dt data-ui-text="label">Số lần ghi nhận</dt><dd data-ui-text="body">{event.eventCount} lần trong buổi họp</dd></div>}
                        {canWatch && event.sourceEventId && !isKiosk && !sightings && (
                            <div>
                                <dt data-ui-text="label">Xem lại</dt>
                                <dd className="flex flex-wrap gap-2">
                                    <button type="button" className="journey-row-action" onClick={() => openViewer(event.sourceEventId, 'video')}>
                                        <Film size={14} aria-hidden="true" /> Xem video
                                    </button>
                                    {type !== 'gate' && (
                                        <button type="button" className="journey-row-action" onClick={() => openViewer(event.sourceEventId, 'trajectory')}>
                                            <Route size={14} aria-hidden="true" /> Xem hành trình
                                        </button>
                                    )}
                                </dd>
                            </div>
                        )}
                        <div className={`journey-row-photos${sightings ? ' journey-row-photos-many' : ''}`}>
                            <dt data-ui-text="label">Ảnh hiện trường</dt>
                            <dd>
                                {photos.map(({ id, time, caption }, i) => (
                                    <figure key={i} className="journey-row-photo">
                                        {id ? (
                                            <ThumbnailImage eventId={id} type={photoType}
                                                className={photoType ? 'journey-row-photo-img journey-row-photo-body' : 'journey-row-photo-img'}
                                                onClick={() => openViewer(id, 'photo', time)} />
                                        ) : (
                                            <span className={`journey-row-photo-img journey-row-photo-empty${photoType ? ' journey-row-photo-body' : ''}`}>Không có ảnh</span>
                                        )}
                                        {caption && <figcaption data-ui-text="secondary">{caption}</figcaption>}
                                        {canWatch && sightings && (
                                            <span className="flex gap-1.5">
                                                <button type="button" className="journey-row-action" title="Xem video" aria-label={`Xem video lúc ${caption}`} onClick={() => openViewer(id, 'video', time)}>
                                                    <Film size={14} aria-hidden="true" />
                                                </button>
                                                <button type="button" className="journey-row-action" title="Xem hành trình" aria-label={`Xem hành trình lúc ${caption}`} onClick={() => openViewer(id, 'trajectory', time)}>
                                                    <Route size={14} aria-hidden="true" />
                                                </button>
                                            </span>
                                        )}
                                    </figure>
                                ))}
                            </dd>
                        </div>
                    </dl>
                )}
            </li>
        );
    };

    /* nhóm các dòng của trang hiện tại theo ngày */
    const dayGroups = React.useMemo(() => {
        const groups = [];
        currentEvents.forEach(e => {
            const day = toVNDateKey(e.time);
            if (groups[groups.length - 1]?.day !== day) groups.push({ day, rows: [] });
            groups[groups.length - 1].rows.push(e);
        });
        return groups;
    }, [currentEvents]);

    /* ════════════════════════════════════════════════════════ */
    return (
        <div data-page-surface="wide" className="space-y-6 max-w-5xl mx-auto pb-12 animate-fade-in-up">

            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-platinum-tint pb-5">
                <div className="min-w-0">
                    <PageHeading forceStandard badge="Hành trình" icon={<Map />} className="text-2xl font-bold text-midnight-indigo tracking-tight">Lịch sử di chuyển theo người</PageHeading>
                    <p data-page-description className="text-slate-blue text-sm mt-1">
                        {isSelfOnly
                            ? 'Xem lại hành trình di chuyển (ra/vào cổng, phòng họp, khu vực) của bạn trong khoảng thời gian đã chọn.'
                            : 'Theo dõi hành trình (ra/vào cổng, phòng họp, khu vực) của một người trong khoảng thời gian đã chọn.'}
                    </p>
                </div>
                {selectedUser && (
                    <ReportActions>
                        <ExportMenu compact askMode initialRange={{ from: date, to: isRange ? dateTo : date }} filterSummary={[`Người: ${selectedUser.fullName || selectedUser.full_name || ''}`, typeFilter ? `Loại sự kiện: ${TYPE_LABELS[typeFilter] || typeFilter}` : 'Tất cả loại sự kiện', placeFilter ? `Vị trí: ${placeFilter}` : 'Tất cả vị trí']} onExport={handleExport} busyFormat={busyFormat} disabled={loading || !journeyData || sortedEvents.length === 0} label={`Xuất báo cáo (${sortedEvents.length})`} />
                        <RefreshButton
                            forceStandard
                            onClick={fetchJourney}
                            disabled={loading}
                            title="Làm mới dữ liệu hành trình"
                            busy={loading}
                        />
                    </ReportActions>
                )}
            </div>

            {/* Filter controls */}
            <FilterBar forceStandard variant="card" className="bg-white p-5 rounded-2xl border border-platinum-tint shadow-sm-2">
                {/* Tự xem hành trình: dùng hàng "khoảng thời gian" chuẩn (nút nhanh 28rem + 2 ô ngày) như các màn lọc khác → nút không rớt dòng. */}
                <div data-filter-grid={isSelfOnly ? undefined : true} className={isSelfOnly ? "camai-filter-period-row" : "journey-person-filter-grid grid grid-cols-1 md:grid-cols-2 gap-5"}>

                    {/* User search / Display own user profile */}
                    {isSelfOnly ? (
                        <CalendarRangePresets
                            from={date}
                            to={dateTo}
                            options={[["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"], ["custom", "Tùy chọn khoảng"]]}
                            onChange={({ from, to }) => { setDate(from); setDateTo(to); }}
                        />
                    ) : (
                        <div className="camai-filter-field space-y-1.5 relative" ref={dropdownRef}>
                            <label className="text-xs font-bold text-slate-blue uppercase tracking-wider block">Chọn người *</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-blue">
                                    <User className="w-4 h-4" />
                                </div>
                                <input
                                    type="text"
                                    placeholder="Chọn hoặc gõ tên, email, mã để lọc..." title="Nhập tên, email hoặc mã"
                                    value={searchQuery}
                                    aria-label="Tìm người theo tên, email hoặc mã"
                                    autoComplete="off"
                                    role="combobox"
                                    aria-expanded={isDropdownOpen}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') { setIsDropdownOpen(false); return; }
                                        if (!users.length) return;
                                        if (e.key === 'ArrowDown') { e.preventDefault(); setIsDropdownOpen(true); setActiveIndex((i) => (i + 1) % users.length); }
                                        else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex((i) => (i <= 0 ? users.length - 1 : i - 1)); }
                                        else if (e.key === 'Enter' && isDropdownOpen) {
                                            e.preventDefault();
                                            const u = users[activeIndex >= 0 ? activeIndex : 0];
                                            if (u) { setSelectedUser(u); setSearchQuery(u.fullName); setIsDropdownOpen(false); }
                                        }
                                    }}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setIsDropdownOpen(Boolean(e.target.value.trim()));
                                        if (selectedUser && selectedUser.fullName !== e.target.value)
                                            setSelectedUser(null);
                                    }}
                                    onFocus={() => setIsDropdownOpen(Boolean(searchQuery.trim()) && !selectedUser)}
                                    className="w-full pl-9 pr-9 py-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all"
                                />
                                {searchQuery && (
                                    <button
                                        onClick={() => {
                                            setSearchQuery('');
                                            setIsDropdownOpen(false);
                                            setSelectedUser(null);
                                            setJourneyData(null);
                                            autoLoadedRef.current = false;
                                            setSearchParams({});
                                        }}
                                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-blue hover:text-midnight-indigo text-xs font-medium"
                                    >
                                        Xóa
                                    </button>
                                )}
                            </div>
                            {isDropdownOpen && searchQuery.trim() && (
                                <div style={{ top: '100%', left: 0 }} role="listbox" onScroll={onUsersScroll} className="absolute top-full left-0 z-30 w-full mt-1.5 bg-white border border-platinum-tint rounded-xl shadow-lg max-h-72 overflow-y-auto divide-y divide-platinum-tint/40">

                                    {usersLoading && users.length === 0 ? (
                                        <div className="p-4 text-center text-xs text-slate-blue flex items-center justify-center gap-2">
                                            <Loader2 className="w-3.5 h-3.5 animate-spin text-action-blue" />
                                            Đang tìm kiếm...
                                        </div>
                                    ) : users.length === 0 ? (
                                        <div className="p-4 text-center text-xs text-slate-blue">Không tìm thấy ai phù hợp</div>
                                    ) : (
                                        <>
                                        {users.map((u, idx) => {
                                            const isSel = selectedUser && (selectedUser.id === u.id || selectedUser.uuid === u.uuid);
                                            return (
                                                <div
                                                    key={u.id || u.uuid}
                                                    role="option"
                                                    aria-selected={idx === activeIndex}
                                                    ref={idx === activeIndex ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                                                    onMouseEnter={() => setActiveIndex(idx)}
                                                    onClick={() => { setSelectedUser(u); setSearchQuery(u.fullName); setIsDropdownOpen(false); }}
                                                    className={`px-4 py-2.5 hover:bg-cloud-mist cursor-pointer flex items-center justify-between transition-colors ${idx === activeIndex ? 'bg-cloud-mist' : isSel ? 'bg-blue-50/50' : ''}`}
                                                >
                                                    <div>
                                                        <div className="text-sm font-bold text-midnight-indigo flex items-center gap-2">
                                                            {u.fullName}
                                                            {(u.employeeCode || u.employee_code) && (
                                                                <span data-ui-text="code" className="text-[10px] font-mono font-bold text-slate-blue bg-cloud-mist px-1.5 py-0.5 rounded border border-platinum-tint">
                                                                    {u.employeeCode || u.employee_code}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-xs text-slate-blue mt-0.5">{u.email}</div>
                                                    </div>
                                                    {isSel && <Check className="w-4 h-4 text-action-blue" />}
                                                </div>
                                            );
                                        })}
                                        {(usersLoading || usersHasMore) && (
                                            <div className="px-4 py-2 text-center text-[11px] text-slate-blue flex items-center justify-center gap-1.5">
                                                {usersLoading ? <><Loader2 className="w-3 h-3 animate-spin" /> Đang tải thêm...</> : 'Cuộn để tải thêm'}
                                            </div>
                                        )}
                                        {usersTotal != null && (
                                            <div className="sticky bottom-0 px-4 py-1.5 text-center text-[11px] text-slate-blue bg-cloud-mist border-t border-platinum-tint">
                                                {users.length}/{usersTotal} người{effectiveQuery ? ` khớp "${effectiveQuery}"` : ' — gõ để lọc nhanh'}
                                            </div>
                                        )}
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Date picker */}
                    {isSelfOnly ? (
                        <div className="min-w-0">
                            <div className="camai-filter-period-dates">
                                <FilterField label="Từ ngày">
                                    <input type="date" value={date} max={dateTo || getVNTodayString()}
                                        onChange={e => e.target.value && setDate(e.target.value)} />
                                </FilterField>
                                <FilterField label="Đến ngày">
                                    <input type="date" value={dateTo} min={date} max={getVNTodayString()}
                                        onChange={e => e.target.value && setDateTo(e.target.value)} />
                                </FilterField>
                            </div>
                            {rangeError && <p className="text-xs font-semibold text-red-600 mt-2">{rangeError}</p>}
                        </div>
                    ) : (
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-blue uppercase tracking-wider block">Khoảng ngày * <span className="normal-case font-semibold text-slate-400">(tối đa {MAX_RANGE_DAYS} ngày)</span></label>
                        <div className="flex items-center gap-2">
                            {[
                                { value: date, onChange: (v) => { setDate(v); if (v > dateTo) setDateTo(v); }, title: 'Từ ngày' },
                                { value: dateTo, onChange: setDateTo, title: 'Đến ngày', min: date },
                            ].map((p, i) => (
                                <React.Fragment key={p.title}>
                                    {i === 1 && <span data-filter-separator className="text-slate-blue text-sm">→</span>}
                                    <div className="relative flex-1">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-blue">
                                            <Calendar className="w-4 h-4" />
                                        </div>
                                        <input
                                            type="date"
                                            title={p.title}
                                            value={p.value}
                                            min={p.min}
                                            max={getVNTodayString()}
                                            onChange={(e) => e.target.value && p.onChange(e.target.value)}
                                            className="w-full pl-9 pr-2 py-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all"
                                        />
                                    </div>
                                </React.Fragment>
                            ))}
                        </div>
                        {rangeError && <p data-ui-text="secondary" className="text-xs font-semibold text-red-600">{rangeError}</p>}
                    </div>
                    )}
                </div>
            </FilterBar>

            {/* Main area */}
            {initialLoading ? (
                <LoadingState compact />
            ) : error ? (
                <div role="alert" className="p-6 bg-red-50 border border-red-200 rounded-2xl text-red-800 flex flex-col items-center justify-center text-center space-y-3 shadow-sm">
                    <AlertCircle className="w-10 h-10 text-red-600" />
                    <div>
                        <h4 className="font-bold text-base">Đã xảy ra lỗi</h4>
                        <p className="text-sm mt-1">{error}</p>
                    </div>
                    <button onClick={fetchJourney} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5" />Thử lại
                    </button>
                </div>
            ) : !selectedUser ? (
                <div className="bg-white p-12 text-center rounded-2xl border border-platinum-tint shadow-sm-2">
                    <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-4">
                        <div className="w-16 h-16 bg-action-blue/10 rounded-full flex items-center justify-center text-action-blue">
                            <Search className="w-8 h-8" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-midnight-indigo">Chưa chọn người</h3>
                            <p className="text-slate-blue text-sm mt-1">Vui lòng tìm kiếm và chọn một người (giảng viên, sinh viên, nhân viên) để tra cứu lịch trình di chuyển và hiện diện trong khuôn viên.</p>
                        </div>
                    </div>
                </div>
            ) : !journeyData?.events?.length ? (
                <><div className="bg-white p-12 text-center rounded-2xl border border-platinum-tint shadow-sm-2">
                    <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-4">
                        <div className="w-16 h-16 bg-cloud-mist rounded-full flex items-center justify-center text-slate-blue border border-platinum-tint">
                            <Clock className="w-8 h-8" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-midnight-indigo">Không có dữ liệu hành trình</h3>
                            <p className="text-slate-blue text-sm mt-1">
                                Không tìm thấy bất kỳ hoạt động nào của <strong>{selectedUser.fullName}</strong> trong {isRange ? 'khoảng' : 'ngày'} {rangeLabel}.
                            </p>
                        </div>
                    </div>
                </div><PaginationRegion legacyVisible={false}><PaginationFooter
                                currentPage={page}
                                totalPages={totalPages}
                                totalItems={totalEvents}
                                pageSize={eventsPerPage}
                                onPageChange={setPage}
                                itemLabel={"sự kiện"}
                                loading={loading}
                             onPageSizeChange={size => { setEventsPerPage(size); setPage(1); }} /></PaginationRegion></>
            ) : (
                <div className="space-y-6">

                    <StatisticGrid forceStandard columns={4}>
                        {[
                            ['', 'Tất cả sự kiện', Clock, 'slate'],
                            ['gate', 'Cổng', Car, 'success'],
                            ['meeting', 'Phòng họp', CalendarCheck, 'blue'],
                            ['zone', 'Khu vực', Eye, 'purple'],
                        ].map(([value, label, icon, tone]) => (
                            <StatisticCard key={value} label={label} icon={icon} tone={tone}
                                value={journeyRows.filter(event => !value || typeOf(event) === value).length}
                                helper={cardHelpers[value]}
                                selected={typeFilter === value}
                                onClick={() => { setTypeFilter(value); setPlaceFilter(''); }}
                            />
                        ))}
                    </StatisticGrid>

                    {/* Timeline */}
                    <div className="journey-timeline bg-white p-6 md:p-8 rounded-2xl border border-platinum-tint shadow-sm-2">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-platinum-tint/60">
                            <h3 className="font-bold text-base text-midnight-indigo flex items-center gap-2">
                                <Clock className="w-4 h-4 text-action-blue" />
                                Nhật ký Hành trình chi tiết
                            </h3>
                            <div className="flex flex-wrap items-center gap-2">
                                <span data-ui-text="badge" className="text-xs font-bold px-3 py-1 bg-cloud-mist border border-platinum-tint text-slate-blue rounded-full">
                                    {selectedUser.fullName} &bull; {rangeLabel}
                                </span>
                                <button type="button" onClick={() => setSortAsc(v => !v)} title="Đổi thứ tự thời gian"
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-platinum-tint text-xs font-semibold text-slate-blue hover:bg-cloud-mist">
                                    <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />{sortAsc ? 'Cũ → Mới' : 'Mới → Cũ'}
                                </button>
                            </div>
                        </div>

                        <FilterBar forceStandard variant="card" className="journey-place-filters">
                            <FilterField label="Vị trí">
                                <FilterMultiSelect counts={placeCounts} value={placeFilter} onChange={e => setPlaceFilter(e.target.value)} disabled={placeOptions.length === 0}>
                                    <option value="">Tất cả vị trí</option>
                                    {placeOptions.map(place => <option key={place} value={place}>{place}</option>)}
                                </FilterMultiSelect>
                            </FilterField>
                            <button data-filter-action type="button"
                                onClick={() => { setTypeFilter(''); setPlaceFilter(''); setPage(1); }}
                                className="px-4 py-2 bg-cloud-mist/50 text-slate-blue font-semibold rounded-xl text-sm hover:bg-cloud-mist border border-platinum-tint transition-colors">
                                <Filter className="w-4 h-4 inline mr-2" /> Xóa bộ lọc
                            </button>
                        </FilterBar>

                        {/* legend */}
                        <div data-ui-text="secondary" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-slate-blue">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                                Vào cổng
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" />
                                Ra cổng
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-action-blue shrink-0" />
                                Phòng họp
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-royal-amethyst shrink-0" />
                                Khu vực
                            </span>
                        </div>

                        {/* timeline gọn theo ngày */}
                        {currentEvents.length === 0 ? (
                            <p className="text-sm text-slate-blue py-6">Không có sự kiện nào khớp bộ lọc.</p>
                        ) : (
                            <div className="journey-days">
                                {dayGroups.map(group => (
                                    <section key={group.day} className="journey-day">
                                        <h4 data-ui-text="label" className="journey-day-heading">{formatDayHeading(group.day)}</h4>
                                        <ol className="journey-day-list">{group.rows.map(renderRow)}</ol>
                                    </section>
                                ))}
                            </div>
                        )}

                        {/* pagination */}
                        {<PaginationRegion legacyVisible={totalPages > 1}><PaginationFooter
                                currentPage={page}
                                totalPages={totalPages}
                                totalItems={totalEvents}
                                pageSize={eventsPerPage}
                                onPageChange={setPage}
                                itemLabel={"sự kiện"}
                                loading={loading}
                             onPageSizeChange={size => { setEventsPerPage(size); setPage(1); }} /></PaginationRegion>}
                    </div>
                </div>
            )}

            {viewer && (
                <JourneyEventViewer key={`${viewer.eventId}-${viewer.tab}`} eventId={viewer.eventId} initialTab={viewer.tab}
                    title={viewer.title} subtitle={viewer.subtitle} photoType={viewer.photoType} onClose={() => setViewer(null)} />
            )}
        </div>
    );
};

const USER_PAGE_SIZE = 30;

export default UserJourney;
