import LoadingState from '../../components/common/LoadingState';
import PageHeading from '../../components/common/PageHeading';
import { filterValues } from '../../utils/filterSelection';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import CalendarRangePresets from '../../components/common/CalendarRangePresets';
import { buildSecurityAlertQuery } from '../../utils/securityAlertFilters';
import { totalOf, useFacetCounts } from '../../hooks/useFilterCounts';
import '../../components/security/AlertFilters.css';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import StatisticGrid from '../../components/common/StatisticGrid';
import ReportActions from '../../components/common/ReportActions';
import ReportExportButton from '../../components/common/ReportExportButton';
import StatisticCard, { statisticTone } from '../../components/common/StatisticCard';
import FilterBar from '../../components/common/FilterBar';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import { AlertTriangle, CheckCircle, CheckSquare, Clock, Download, Edit3, Eye, Filter, RefreshCw, Search, Shield, ShieldAlert, Image as ImageIcon, Users, Car, Tag, User, AlertCircle, Loader2, WifiOff, Wrench, Play } from 'lucide-react';
import React, { useState, useEffect, useCallback, useRef } from 'react';

import { createPortal } from 'react-dom';
import { useLocation, useSearchParams } from 'react-router-dom';

import {
    getSecurityAlerts, getSecurityAlertSightings, acknowledgeSecurityAlert,
    resolveSecurityAlert, bulkAcknowledgeSecurityAlerts
} from '../../service/securityAlertService';
import ExportReportModal from '../../components/common/ExportReportModal';
import { getZones } from '../../service/zoneServices';
import { getUserById } from '../../service/sysAdminServices';
import EventSnapshotModal from '../../components/security/EventSnapshotModal';
import EventPlaybackModal from '../../components/anpr/EventPlaybackModal';
import SimpleModal from '../../components/common/SimpleModal';
import { getDeviceErrorDetail } from '../../utils/deviceErrorDetail';
import ThumbnailImage from '../../components/common/ThumbnailImage';

import { getAlertTypeLabel } from '../../constants/alertType';
import { subscribeToSecurityAlerts } from '../../utils/socket';
import fetchAllPages from '../../utils/fetchAllPages';
import { alertSightings } from '../../utils/alertSightings';
import { floorLabel } from '../../utils/zoneGroups';

const FALLBACK_POLL_MS = 30000;
const PAGE_SIZE = 10;
const STATUS_CARDS = [
    { value: 'new', label: 'Mới', hint: 'Chưa ai tiếp nhận', icon: AlertTriangle, tone: 'text-red-600 bg-red-50 border-red-200', ring: 'ring-red-400' },
    { value: 'acknowledged', label: 'Đã tiếp nhận', hint: 'Đang chờ xử lý xong', icon: Clock, tone: 'text-yellow-700 bg-yellow-50 border-yellow-200', ring: 'ring-yellow-400' },
    { value: 'resolved', label: 'Đã xử lý', hint: 'Đã đóng (người xử lý / tự động)', icon: CheckCircle, tone: 'text-green-700 bg-green-50 border-green-200', ring: 'ring-green-400' },
];
const WS_BATCH_MS = 1500;
const FLASH_MS = 4000;
const SOUND_THROTTLE_MS = 5000;
const HIGH_SEVERITIES = new Set(['high', 'critical']);

// Tiếng "ting" ngắn bằng WebAudio (không cần file âm thanh). Trình duyệt có thể chặn
// khi người dùng chưa tương tác với trang — bỏ qua lỗi, không ảnh hưởng hiển thị.
const playAlertSound = () => {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
        osc.onended = () => ctx.close();
    } catch {
        // ignore
    }
};

// Biển số nằm ở payload_json gốc (được lưu ngay từ lần vi phạm đầu tiên, occurrence_count=1),
// KHÔNG chỉ trong payload_json.occurrences[] (chỉ có từ lần vi phạm thứ 2 trở đi).
const getAlertPlateNumber = (alert) => alert?.payload_json?.plateNumber || null;

// Icon + tiêu đề cho "x lần" theo loại cảnh báo (trước đây luôn là icon người, sai với lỗi thiết bị/xe).
const OCCURRENCE_META = {
    device_error: { Icon: WifiOff, title: 'Các lần mất kết nối' },
    device_maintenance: { Icon: Wrench, title: 'Các lần nhắc bảo trì' },
    unknown_vehicle: { Icon: Car, title: 'Các lượt xe xuất hiện' },
    vehicle_unauthorized: { Icon: Car, title: 'Các lượt xe xuất hiện' },
    vehicle_control_match: { Icon: Car, title: 'Các lượt xe xuất hiện' },
};
const occurrenceMeta = (alert) => OCCURRENCE_META[alert?.alert_type] || { Icon: Users, title: 'Chi tiết lượt vi phạm' };

// Extract all valid event snapshot IDs from an alert's payload and source.
// [FIX] Loại trùng sourceEventId — BE (bumpOccurrence()) có thể ghi 2 entry trùng hệt
// {userId, occurredAt, sourceEventId} cho CÙNG 1 sự kiện thật khi occurrence không có
// userId (người lạ hoàn toàn — debounce chống trùng ở BE chỉ so khớp khi userId khác
// null, xem AlertsService.bumpOccurrence(), KHÔNG sửa ở đây — ngoài phạm vi FE). Chưa
// dedupe khiến cùng 1 ảnh hiện lặp lại trong stack + số đếm ở badge bị thổi phồng so
// với số ảnh THẬT SỰ khác nhau.
const getAlertImages = (alert) => {
    if (!alert) return [];
    const occurrences = alert.payload_json?.occurrences || [];
    const ids = occurrences.map(occ => occ.sourceEventId).filter(Boolean);
    if (alert.source_event_id && !ids.includes(alert.source_event_id)) {
        ids.unshift(alert.source_event_id);
    }
    return [...new Set(ids)];
};

// Stack component to display stacked event snapshots
const AlertImagesStack = ({ alert, onClick }) => {
    const ids = getAlertImages(alert);

    if (ids.length === 0) {
        return (
            <div className="w-32 md:w-40 aspect-video bg-slate-100 rounded-lg flex flex-col items-center justify-center border border-slate-200 mx-auto select-none">
                <ImageIcon className="w-4.5 h-4.5 text-slate-400" />
                <span data-ui-text="label" className="text-[8px] text-slate-400 mt-1 uppercase font-bold tracking-wider">Không ảnh</span>
            </div>
        );
    }

    if (ids.length === 1) {
        return (
            <div className="relative w-32 md:w-40 aspect-video mx-auto">
                <ThumbnailImage
                    eventId={ids[0]}
                    onClick={onClick}
                    className="w-full h-full object-cover rounded-lg"
                />
            </div>
        );
    }

    return (
        <div
            onClick={(e) => {
                e.stopPropagation();
                if (onClick) onClick();
            }}
            className="relative w-32 md:w-40 aspect-video mx-auto cursor-pointer group select-none"
        >
            {/* Third photo (bottom-most) */}
            {ids.length > 2 && (
                <div
                    className="absolute inset-0 rounded-lg shadow-sm transition-all duration-300 group-hover:-translate-y-2 group-hover:translate-x-2 group-hover:rotate-[6deg]"
                    style={{
                        transform: 'translate(8px, -8px) rotate(4deg)',
                        zIndex: 10,
                        opacity: 0.7
                    }}
                >
                    <ThumbnailImage
                        eventId={ids[2]}
                        className="w-full h-full object-cover rounded-lg border-0 pointer-events-none"
                    />
                </div>
            )}

            {/* Second photo (middle) */}
            <div
                className="absolute inset-0 rounded-lg shadow-sm transition-all duration-300 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:rotate-[3deg]"
                style={{
                    transform: 'translate(4px, -4px) rotate(-3deg)',
                    zIndex: 20,
                    opacity: 0.9
                }}
            >
                <ThumbnailImage
                    eventId={ids[1]}
                    className="w-full h-full object-cover rounded-lg border-0 pointer-events-none"
                />
            </div>

            {/* Top photo (main) */}
            <div
                className="absolute inset-0 bg-white rounded-lg shadow-md transition-all duration-300 group-hover:-translate-y-0.5 group-hover:rotate-0 z-30 overflow-hidden"
            >
                <ThumbnailImage
                    eventId={ids[0]}
                    className="w-full h-full object-cover rounded-lg pointer-events-none"
                />

                {/* Count badge */}
                <div data-ui-text="secondary" className="absolute bottom-1.5 right-1.5 bg-slate-950/80 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-md border border-white/10">
                    <ImageIcon className="w-3.5 h-3.5 text-white/90" />
                    <span>{ids.length}</span>
                </div>
            </div>
        </div>
    );
};

const VEHICLE_ALERT_TYPES = ['vehicle_control_match', 'unknown_vehicle', 'vehicle_unauthorized'];
const VEHICLE_DECISIONS = { allow: 'Cho xe qua', block: 'Chặn xe' };

/** Cảnh báo "Người lạ" đã có lượt được bảo vệ chuyển theo dõi (payload_json.watchlistConversions, BE giữ alert_type gốc). */
const getConversions = (alert) => alert?.payload_json?.watchlistConversions || [];
const getTypeDisplay = (alert) => getConversions(alert).length ? 'Đối tượng theo dõi' : getAlertTypeLabel(alert?.alert_type);
const PRIORITY_LABEL = { low: 'Thấp', medium: 'Trung bình', high: 'Cao', critical: 'Nghiêm trọng' };

const SecurityAlerts = () => {
    const [alerts, setAlerts] = useState([]);
    const [searchParams] = useSearchParams();
    const isGuardArea = useLocation().pathname.startsWith('/guard');
    const [zones, setZones] = useState([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);

    // Pagination & Filters
    const [filters, setFilters] = useState({
        page: 1,
        limit: PAGE_SIZE,
        status: searchParams.get('status') || '',
        // Thông báo dẫn link tới đây kèm ?alert_type=… (&alert=<id> để tô sáng đúng cảnh báo).
        alert_type: searchParams.get('alert_type') || '',
        severity: searchParams.get('severity') || '',
        from: '',
        to: '',
        q: '',
        // Bản đồ khuôn viên mở trang này kèm ?zone_id=… để lọc sẵn theo khu vực.
        zone_id: searchParams.get('zone_id') || ''
    });
    const [meta, setMeta] = useState(null);
    const focusAlertId = searchParams.get('alert');
    const focusRowRef = useRef(null);
    // Cuộn tới cảnh báo được dẫn link (từ thông báo) khi danh sách đã tải.
    useEffect(() => {
        if (focusAlertId && focusRowRef.current) focusRowRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, [focusAlertId, alerts]);
    const [counts, setCounts] = useState({});

    // Bulk selection
    const [selectedIds, setSelectedIds] = useState([]);

    // Modals
    const [resolveModal, setResolveModal] = useState({ open: false, alert: null });
    const [resolutionNote, setResolutionNote] = useState('');
    // Quyết định với cảnh báo xe (bảo vệ tại cổng): ghi vào đầu resolution_note — BE không có cột riêng.
    const [vehicleDecision, setVehicleDecision] = useState('');

    const [snapshotEventId, setSnapshotEventId] = useState(null);
    const [snapshotEventIds, setSnapshotEventIds] = useState([]);
    const [snapshotAlert, setSnapshotAlert] = useState(null);
    const [playbackItem, setPlaybackItem] = useState(null);
    const [isSnapshotOpen, setIsSnapshotOpen] = useState(false);
    const [deviceListAlert, setDeviceListAlert] = useState(null); // Lỗi thiết bị nhiều camera → modal danh sách

    const [isExportOpen, setIsExportOpen] = useState(false);

    // FE-AC: Occurrences detail modal
    const [occurrencesModal, setOccurrencesModal] = useState({ open: false, alert: null });
    // Cảnh báo xe: tải đủ mọi lượt từ sự kiện camera (cảnh báo chỉ lưu kèm một số lượt gần nhất).
    const [vehicleSightings, setVehicleSightings] = useState({ id: null, items: [], loading: false });
    const occurrencesAlertId = occurrencesModal.open && VEHICLE_ALERT_TYPES.includes(occurrencesModal.alert?.alert_type) ? occurrencesModal.alert.id : null;
    useEffect(() => {
        if (!occurrencesAlertId) return undefined;
        let active = true;
        setVehicleSightings({ id: occurrencesAlertId, items: [], loading: true });
        getSecurityAlertSightings(occurrencesAlertId)
            .then((res) => res?.data || [])
            .catch(() => [])
            .then((items) => { if (active) setVehicleSightings({ id: occurrencesAlertId, items, loading: false }); });
        return () => { active = false; };
    }, [occurrencesAlertId]);
    const shownSightings = alertSightings(occurrencesModal.alert, vehicleSightings.id === occurrencesAlertId ? vehicleSightings.items : []);

    // FE-AC: modal xem lịch sử xử lý (tiếp nhận/đóng) của alert đã resolved
    const [historyModal, setHistoryModal] = useState({ open: false, alert: null });
    const [userNamesCache, setUserNamesCache] = useState({});

    const resolveUserName = useCallback(async (userId) => {
        if (!userId || userNamesCache[userId]) return;
        try {
            const res = await getUserById(userId);
            if (res?.success && res.data) {
                const name = res.data.fullName || res.data.email || userId;
                setUserNamesCache(prev => ({ ...prev, [userId]: name }));
            }
        } catch (e) {
            console.error(e);
        }
    }, [userNamesCache]);

    const getUserDisplay = (userId) => userId ? (userNamesCache[userId] || userId) : null;

    const fetchZones = async () => {
        try {
            const res = await fetchAllPages(getZones);
            if (res?.success) setZones(res.data || []);
        } catch (e) {
            console.error(e);
        }
    };

    const fetchAlerts = useCallback(async (currentFilters = filters, silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        try {
            const requestFilters = buildSecurityAlertQuery(currentFilters);
            const res = await getSecurityAlerts(requestFilters);
            // Ô thống kê: đếm theo trạng thái (giữ lọc Loại/Khu vực) — limit 1, chỉ lấy meta.total.
            const base = { ...requestFilters, page: 1, limit: 1 };
            Promise.all(STATUS_CARDS.map(c => getSecurityAlerts({ ...base, status: c.value })))
                .then(rs => setCounts(Object.fromEntries(STATUS_CARDS.map((c, i) => [c.value, rs[i]?.meta?.total ?? 0]))))
                .catch(() => {});
            if (res?.success) {
                setAlerts(res.data || []);
                setMeta(res.meta);
            } else {
                setError(res?.message || 'Không thể tải danh sách cảnh báo.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi tải dữ liệu.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        fetchZones();
    }, []);

    // Số đếm cạnh lựa chọn của từng ô lọc (mỗi ô đếm theo các bộ lọc khác).
    const alertTotal = useCallback(
        (f) => getSecurityAlerts({ ...buildSecurityAlertQuery(f), page: 1, limit: 1 }).then(totalOf),
        [],
    );
    const statusCounts = useFacetCounts(filters, 'status', ['open', 'new', 'acknowledged', 'resolved'], alertTotal);
    const typeCounts = useFacetCounts(filters, 'alert_type', ['stranger', 'crowd', 'intrusion', 'person_watchlist_match', 'unknown_vehicle', 'vehicle_unauthorized', 'vehicle_control_match', 'device_error', 'device_maintenance'], alertTotal);
    const severityCounts = useFacetCounts(filters, 'severity', ['critical', 'urgent', 'high', 'medium', 'low'], alertTotal);
    const zoneCounts = useFacetCounts(filters, 'zone_id', zones.map(z => z.id), alertTotal);

    useEffect(() => {
        fetchAlerts(filters);

        // Polling dự phòng 30s (khi mất WS) — nguồn cập nhật chính là WS bên dưới.
        const intervalId = setInterval(() => {
            fetchAlerts(filters, true);
        }, FALLBACK_POLL_MS);

        return () => clearInterval(intervalId);
    }, [filters, fetchAlerts]);

    // Realtime: BE phát `security.alert.new` khi có cảnh báo MỚI. Gom lô (nhiều camera
    // báo cùng lúc → chỉ tải lại 1 lần); banner góc màn hình đã có sẵn qua
    // notification.created, ở đây thêm âm thanh cho mức cao (giới hạn tần suất).
    // Cảnh báo đang mở có thêm lượt (security.alert.updated): đếm "+N mới" + tô vàng dòng.
    const [freshBumps, setFreshBumps] = useState({}); // alertId → số lượt mới chưa xem
    const [flashIds, setFlashIds] = useState(new Set());

    useEffect(() => {
        let batchTimer = null;
        let lastSoundAt = 0;
        const reload = () => {
            if (batchTimer) return;
            batchTimer = setTimeout(() => {
                batchTimer = null;
                fetchAlerts(filters, true);
            }, WS_BATCH_MS);
        };
        const unsubscribe = subscribeToSecurityAlerts((evt) => {
            if (HIGH_SEVERITIES.has(evt?.severity) && Date.now() - lastSoundAt > SOUND_THROTTLE_MS) {
                lastSoundAt = Date.now();
                playAlertSound();
            }
            reload();
        }, (evt) => {
            const id = evt?.alertId;
            if (!id) return;
            setFreshBumps(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
            setFlashIds(prev => new Set(prev).add(id));
            setTimeout(() => setFlashIds(prev => { const n = new Set(prev); n.delete(id); return n; }), FLASH_MS);
            reload();
        });
        return () => {
            unsubscribe();
            if (batchTimer) clearTimeout(batchTimer);
        };
    }, [filters, fetchAlerts]);

    const clearBump = (id) => setFreshBumps(prev => {
        if (!prev[id]) return prev;
        const n = { ...prev };
        delete n[id];
        return n;
    });

    useEffect(() => {
        if (successMessage || error) {
            const timer = setTimeout(() => {
                setSuccessMessage(null);
                setError(null);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [successMessage, error]);

    const handleFilterChange = (key, value) => {
        // [FIX] Object literal { ...prev, [key]: value, page: 1 } — khi key='page' (đổi
        // trang), 'page: 1' viết SAU '[key]: value' trong CÙNG object literal nên đè mất
        // giá trị page vừa set (JS: key trùng trong 1 literal, giá trị SAU CÙNG thắng) →
        // bấm "Sau"/số trang nào cũng bị kéo về trang 1. Chỉ ép page=1 khi đổi filter KHÁC
        // page (status/alert_type/zone_id) — đổi chính page thì giữ nguyên giá trị mới.
        setFilters(prev => ({ ...prev, [key]: value, ...(key !== 'page' ? { page: 1 } : {}) }));
        setSelectedIds([]); // reset selection when filter changes
    };

    const handleAcknowledge = async (id) => {
        setActionLoading(true);
        try {
            const res = await acknowledgeSecurityAlert(id);
            if (res?.success) {
                setSuccessMessage('Đã xác nhận cảnh báo.');
                fetchAlerts();
            } else {
                setError(res?.message || 'Lỗi khi xác nhận.');
            }
        } catch (err) {
            setError('Lỗi kết nối.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleBulkAcknowledge = async () => {
        if (selectedIds.length === 0) return;
        setActionLoading(true);
        try {
            const res = await bulkAcknowledgeSecurityAlerts({ ids: selectedIds });
            if (res?.success) {
                setSuccessMessage(`Đã xác nhận ${selectedIds.length} cảnh báo.`);
                setSelectedIds([]);
                fetchAlerts();
            } else {
                setError(res?.message || 'Lỗi xác nhận hàng loạt.');
            }
        } catch (err) {
            setError('Lỗi kết nối.');
        } finally {
            setActionLoading(false);
        }
    };

    const openResolveModal = (alert) => {
        setResolveModal({ open: true, alert });
        setResolutionNote('');
        setVehicleDecision('');
        resolveUserName(alert.acknowledged_by);
    };

    const openHistoryModal = (alert) => {
        setHistoryModal({ open: true, alert });
        resolveUserName(alert.acknowledged_by);
        resolveUserName(alert.resolved_by);
    };

    const handleResolve = async (e) => {
        e.preventDefault();
        const isVehicle = VEHICLE_ALERT_TYPES.includes(resolveModal.alert?.alert_type);
        if (isVehicle && !vehicleDecision) {
            setError('Vui lòng chọn Cho xe qua hoặc Chặn xe.');
            return;
        }
        if (!resolutionNote.trim()) {
            setError('Vui lòng nhập ghi chú xử lý.');
            return;
        }
        const note = isVehicle ? `[${VEHICLE_DECISIONS[vehicleDecision]}] ${resolutionNote.trim()}` : resolutionNote;
        setActionLoading(true);
        try {
            const res = await resolveSecurityAlert(resolveModal.alert.id, { resolution_note: note });
            if (res?.success) {
                setSuccessMessage('Đã xử lý cảnh báo thành công.');
                setResolveModal({ open: false, alert: null });
                fetchAlerts();
            } else {
                setError(res?.message || 'Lỗi khi xử lý.');
            }
        } catch (err) {
            setError('Lỗi kết nối.');
        } finally {
            setActionLoading(false);
        }
    };

    const toggleSelect = (id, status) => {
        if (status !== 'new') return; // Chỉ cho phép chọn status 'new'
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const toggleSelectAll = () => {
        const newAlerts = alerts.filter(a => a.status === 'new');
        if (selectedIds.length === newAlerts.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(newAlerts.map(a => a.id));
        }
    };

    const formatDateTime = (isoString) => {
        if (!isoString) return 'N/A';
        const d = new Date(isoString);
        return d.toLocaleString('vi-VN', {
            hour: '2-digit', minute: '2-digit', second: '2-digit',
            day: '2-digit', month: '2-digit', year: 'numeric'
        });
    };

    const formatDate = (isoString) => {
        if (!isoString) return 'N/A';
        const d = new Date(isoString);
        return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    };

    const formatTime = (isoString) => {
        if (!isoString) return 'N/A';
        const d = new Date(isoString);
        return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };

    const SEVERITY_VI = {
        // [FIX] 'critical' là mức mặc định của alert_type='intrusion' (BE DEFAULT_SEVERITY_BY_TYPE) —
        // trước đây KHÔNG có key này, mọi alert critical rơi vào fallback "Bình thường" màu xám dù
        // đây là mức nghiêm trọng nhất. Dùng nền đỏ ĐẶC (không phải đỏ nhạt như 'high'/'urgent') để
        // nổi bật rõ rệt hơn các mức khác trong cùng thang màu, không lẫn vào 2 mức đỏ nhạt kia.
        critical: { label: 'Nghiêm trọng', cls: 'bg-red-600 text-white border-red-700' },
        high:   { label: 'Cao',       cls: 'bg-red-50 text-red-700 border-red-200' },
        urgent: { label: 'Khẩn cấp',  cls: 'bg-red-50 text-red-700 border-red-200' },
        medium: { label: 'Trung bình', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
        low:    { label: 'Thấp',      cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    };

    const getSeverityMeta = (severity) => SEVERITY_VI[severity?.toLowerCase()] || { label: 'Bình thường', cls: 'bg-slate-50 text-slate-700 border-slate-200' };

    const getSeverityStyle = (severity) => getSeverityMeta(severity).cls;

    const getStatusBadge = (status) => {
        switch (status) {
            case 'new': return <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-bold bg-red-100 text-red-700 border border-red-200"><span className="w-1.5 h-1.5 rounded-full bg-red-500 mr-1.5 animate-pulse" />Mới</span>;
            case 'acknowledged': return <span data-ui-text="badge" className="inline-flex items-center px-2 py-1 rounded-md text-xs font-bold bg-yellow-100 text-yellow-700 border border-yellow-200"><Clock className="w-3 h-3 mr-1" />Đã tiếp nhận</span>;
            case 'resolved': return <span data-ui-text="badge" className="inline-flex items-center px-2 py-1 rounded-md text-xs font-bold bg-green-100 text-green-700 border border-green-200"><CheckCircle className="w-3 h-3 mr-1" />Đã xử lý</span>;
            default: return <span data-ui-text="badge" className="text-xs bg-slate-100 px-2 py-1 rounded">{status}</span>;
        }
    };

    return (
        <div className="h-full flex flex-col space-y-4 animate-fade-in-up">
            {/* HEADER */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-platinum-tint">
                <div>
                    <PageHeading as="h1" badge="An ninh" icon={<ShieldAlert className="w-7 h-7 mr-3 text-red-500" />} className="text-2xl font-bold text-midnight-indigo tracking-tight flex items-center">
                        Trung tâm Cảnh báo An ninh
                    </PageHeading>
                    <p data-page-description className="text-slate-blue text-sm mt-1">
                        Giám sát và xử lý các sự kiện an ninh, bất thường trong hệ thống.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <ReportActions>
                        <ReportExportButton label="Xuất báo cáo"
                            onClick={() => setIsExportOpen(true)}
                            legacyClassName="inline-flex h-9 items-center gap-2 px-3 border border-platinum-tint bg-white text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist rounded-xl text-xs font-semibold transition-colors"
                            title="Xuất báo cáo"
                        >
                            <Download className="w-4 h-4" />
                            Xuất báo cáo
                        </ReportExportButton>
                        <RefreshButton
                            onClick={() => fetchAlerts()}
                            disabled={loading}
                            title="Làm mới"
                            aria-label="Làm mới"
                            busy={loading}
                        />
                    </ReportActions>
                    {selectedIds.length > 0 && (
                        <button
                            onClick={handleBulkAcknowledge}
                            disabled={actionLoading}
                            className="inline-flex items-center px-4 py-2 bg-yellow-500 text-white rounded-xl text-sm font-semibold shadow-sm hover:bg-yellow-600 transition-all"
                        >
                            <CheckSquare className="w-4 h-4 mr-2" />
                            Tiếp nhận hàng loạt ({selectedIds.length})
                        </button>
                    )}
                </div>
            </div>

            {/* MESSAGES */}
            {(error || successMessage) && (
                <div role={error ? 'alert' : 'status'} className={`p-4 rounded-xl border flex items-center ${error ? 'bg-red-50 border-red-200 text-red-700' : 'bg-green-50 border-green-200 text-green-700'}`}>
                    {error ? <AlertTriangle className="w-5 h-5 mr-3 shrink-0" /> : <CheckCircle className="w-5 h-5 mr-3 shrink-0" />}
                    <p className="text-sm font-medium">{error || successMessage}</p>
                </div>
            )}

            {/* STATUS CARDS — bấm để lọc, bấm lại để bỏ lọc */}
            <StatisticGrid columns={4} className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatisticCard icon={ShieldAlert} label="Đang mở"
                    value={(counts.new ?? 0) + (counts.acknowledged ?? 0)}
                    helper="Mới + Đã tiếp nhận · cần xử lý"
                    selected={filters.status === 'open'}
                    onClick={() => handleFilterChange('status', filters.status === 'open' ? '' : 'open')} />
                {STATUS_CARDS.map(c => {
                    const Icon = c.icon;
                    const active = filters.status === c.value;
                    return (
                        <StatisticCard key={c.value} icon={Icon} label={c.label}
                            value={counts[c.value] ?? 0} helper={c.hint} tone={statisticTone(c.tone)}
                            selected={active}
                            onClick={() => handleFilterChange('status', active ? '' : c.value)} />
                    );
                })}
            </StatisticGrid>

            {/* FILTERS */}
            <FilterBar data-filter-grid variant="card" className="security-alert-filters bg-white p-4 rounded-2xl shadow-sm border border-platinum-tint grid gap-4">
                <div className="camai-filter-field relative">
                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Trạng thái</label>
                    <FilterMultiSelect counts={statusCounts}
                        value={filters.status}
                        onChange={(e) => handleFilterChange('status', e.target.value)}
                        className="w-full bg-white px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                    >
                        <option value="">Tất cả</option>
                        <option value="open">Đang mở (Mới + Đã tiếp nhận)</option>
                        <option value="new">Mới</option>
                        <option value="acknowledged">Đã tiếp nhận</option>
                        <option value="resolved">Đã xử lý</option>
                    </FilterMultiSelect>
                </div>
                <div className="camai-filter-field relative">
                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Loại cảnh báo</label>
                    <FilterMultiSelect counts={typeCounts}
                        value={filters.alert_type}
                        onChange={(e) => handleFilterChange('alert_type', e.target.value)}
                        className="w-full bg-white px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                    >
                        <option value="">Tất cả</option>
                        <option value="stranger">Người lạ</option>
                        <option value="crowd">Đám đông</option>
                        <option value="intrusion">Xâm nhập</option>
                        <option value="person_watchlist_match">Đối tượng theo dõi</option>
                        <option value="unknown_vehicle">Xe lạ</option>
                        <option value="vehicle_unauthorized">Xe không được phép</option>
                        <option value="vehicle_control_match">Biển số theo dõi</option>
                        <option value="device_error">Lỗi thiết bị</option>
                        <option value="device_maintenance">Camera cần bảo trì</option>
                    </FilterMultiSelect>
                </div>
                <div className="camai-filter-field relative">
                    <label htmlFor="security-alert-severity" className="block text-xs font-bold text-slate-blue uppercase mb-1">Mức độ</label>
                    <FilterMultiSelect id="security-alert-severity" counts={severityCounts} value={filters.severity} onChange={e => handleFilterChange('severity', e.target.value)} className="w-full bg-white px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue">
                        <option value="">Tất cả mức độ</option>
                        <option value="critical">Nghiêm trọng</option>
                        <option value="urgent">Khẩn cấp</option>
                        <option value="high">Cao</option>
                        <option value="medium">Trung bình</option>
                        <option value="low">Thấp</option>
                    </FilterMultiSelect>
                </div>
                <div className="camai-filter-field relative">
                    <label htmlFor="security-alert-location" className="block text-xs font-bold text-slate-blue uppercase mb-1">Vị trí</label>
                    <FilterMultiSelect
                        id="security-alert-location"
                        counts={zoneCounts}
                        value={filters.zone_id}
                        onChange={(e) => handleFilterChange('zone_id', e.target.value)}
                        className="w-full bg-white px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                    >
                        <option value="">Toàn hệ thống</option>
                        {zones.map(z => (
                            <option key={z.id} value={z.id}>{[z.zone_name, z.building, z.floor ? floorLabel(z.floor) : ''].filter(Boolean).join(' · ')}</option>
                        ))}
                    </FilterMultiSelect>
                </div>
                <div className="security-alert-time-filters">
                    <CalendarRangePresets from={filters.from} to={filters.to} onChange={range => { setFilters(previous => ({ ...previous, ...range, page: 1 })); setSelectedIds([]); }} />
                    <div className="security-alert-date-pair">
                        <div className="camai-filter-field">
                            <label htmlFor="security-alert-from">Từ ngày</label>
                            <input id="security-alert-from" type="date" value={filters.from} max={filters.to || undefined} onChange={event => handleFilterChange('from', event.target.value)} />
                        </div>
                        <div className="camai-filter-field">
                            <label htmlFor="security-alert-to">Đến ngày</label>
                            <input id="security-alert-to" type="date" value={filters.to} min={filters.from || undefined} onChange={event => handleFilterChange('to', event.target.value)} />
                        </div>
                    </div>
                    <div className="security-alert-reset relative flex items-end">
                        <button data-filter-action
                            onClick={() => { setFilters({ page: 1, limit: PAGE_SIZE, status: '', alert_type: '', zone_id: '', severity: '', from: '', to: '', q: '' }); }}
                            className="w-full px-4 py-2 bg-cloud-mist/50 text-slate-blue font-semibold rounded-xl text-sm hover:bg-cloud-mist border border-platinum-tint transition-colors"
                        >
                            <Filter className="w-4 h-4 inline mr-2" /> Xóa bộ lọc
                        </button>
                    </div>
                </div>
            </FilterBar>

            {/* ALERTS TABLE */}
            <div className="flex-1 bg-white rounded-2xl shadow-sm border border-platinum-tint overflow-hidden flex flex-col min-h-0">
                <div className="flex-1 overflow-auto">
                    <ResponsiveTable className="security-alert-table w-full text-left border-collapse">
<colgroup>
<col style={{ width: '10%' }} />
<col style={{ width: '13%' }} />
<col style={{ width: '13%' }} />
<col style={{ width: '19%' }} />
<col style={{ width: '10%' }} />
<col style={{ width: '11%' }} />
<col style={{ width: '12%' }} />
<col style={{ width: '12%' }} />
</colgroup>
                        <thead className="bg-cloud-mist/30 sticky top-0 z-10 border-b border-platinum-tint">
                            <tr>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-center">Ngày</th>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-center">Giờ</th>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-center">Hình ảnh</th>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-center">Loại</th>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-center">Mức độ</th>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-center">Vị trí</th>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-center whitespace-nowrap">Trạng thái</th>
                                <th className="p-4 text-xs font-bold text-slate-blue uppercase tracking-wider text-right">Thao tác</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-platinum-tint">
                            {loading && alerts.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="p-8 text-center text-slate-blue"><LoadingState compact label="Đang tải dữ liệu..." /></td>
                                </tr>
                            ) : alerts.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="p-12 text-center text-slate-blue">
                                        <Shield className="w-12 h-12 mx-auto mb-3 opacity-30" />
                                        <p className="text-lg font-medium text-midnight-indigo">Không có cảnh báo nào</p>
                                        <p className="text-sm mt-1">Hệ thống đang an toàn hoặc không có dữ liệu khớp với bộ lọc.</p>
                                    </td>
                                </tr>
                            ) : (
                                alerts.map(alert => (
                                    <tr key={alert.id} ref={alert.id === focusAlertId ? focusRowRef : undefined} className={`transition-colors duration-700 ${alert.id === focusAlertId ? 'bg-blue-50 ring-2 ring-inset ring-action-blue' : flashIds.has(alert.id) ? 'bg-amber-100' : freshBumps[alert.id] ? 'bg-amber-50/60 hover:bg-amber-50' : 'hover:bg-slate-50/50'}`}>
                                        <td className="p-4 text-center whitespace-nowrap">
                                            <p className="text-sm font-bold text-midnight-indigo">
                                                {formatDate(alert.last_seen_at || alert.triggered_at)}
                                            </p>
                                        </td>
                                        <td className="p-4 text-center whitespace-nowrap">
                                            <p className="text-sm font-bold text-midnight-indigo" title="Cập nhật gần nhất">
                                                {formatTime(alert.last_seen_at || alert.triggered_at)}
                                            </p>
                                            <p data-ui-text="primary" className="text-[10px] text-slate-blue mt-1" title="Xảy ra lần đầu"
                                                data-same-time={formatTime(alert.triggered_at || alert.created_at) === formatTime(alert.last_seen_at || alert.triggered_at) ? '' : undefined}>
                                                Lần đầu: {formatTime(alert.triggered_at || alert.created_at)}
                                            </p>
                                        </td>
                                        <td className="p-4 text-center">
                                            <AlertImagesStack
                                                alert={alert}
                                                onClick={() => {
                                                    const images = getAlertImages(alert);
                                                    setSnapshotEventIds(images);
                                                    setSnapshotAlert(alert);
                                                    setSnapshotEventId(alert.source_event_id || images[0] || null);
                                                    setIsSnapshotOpen(true);
                                                }}
                                            />
                                        </td>
                                        {/* Loại */}
                                        <td className="p-4 text-center">
                                            <p className={`text-sm font-bold ${getConversions(alert).length ? 'text-orange-700' : 'text-midnight-indigo'}`}>{getTypeDisplay(alert)}</p>
                                            {getConversions(alert).length > 0 && (
                                                <p data-ui-text="secondary" className="text-[10px] text-slate-blue">(từ {getAlertTypeLabel(alert.alert_type)})</p>
                                            )}
                                            {(() => {
                                                const d = getDeviceErrorDetail(alert);
                                                if (!d) return null;
                                                return (
                                                    <div className="mt-0.5 flex flex-col items-center gap-0.5">
                                                        <span className="text-xs font-semibold text-red-700">{d.kind}</span>
                                                        {d.devices.length === 1 && (
                                                            <span className="text-xs text-slate-blue line-clamp-2">{d.devices[0].name}</span>
                                                        )}
                                                        {d.devices.length > 1 && (
                                                            <button type="button" onClick={() => setDeviceListAlert(alert)}
                                                                className="text-xs font-semibold text-action-blue underline decoration-dotted underline-offset-2 hover:text-glacier-blue">
                                                                {d.devices.length} camera · Xem danh sách
                                                            </button>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                            <div className="flex flex-col items-center gap-1 mt-1">
                                                {alert.alert_type === 'vehicle_control_match' && getAlertPlateNumber(alert) && (
                                                    <span data-ui-text="code"
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-900 text-white font-mono text-[10px] font-bold rounded uppercase tracking-wider shadow-sm border border-slate-950"
                                                        title="Biển số"
                                                    >
                                                        <Car className="w-3 h-3" />
                                                        {getAlertPlateNumber(alert)}
                                                    </span>
                                                )}
                                                {alert.alert_type === 'person_watchlist_match' && alert.payload_json?.displayName && (
                                                    <span data-ui-text="badge"
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-50 text-orange-700 text-[10px] font-bold rounded border border-orange-200"
                                                        title={alert.payload_json?.reason || 'Đối tượng theo dõi'}
                                                    >
                                                        📌 {alert.payload_json.displayName}
                                                    </span>
                                                )}
                                                {String(alert.alert_type).startsWith('visitor_') && alert.payload_json?.visitorName && (
                                                    <span data-ui-text="badge"
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-violet-50 text-violet-700 text-[10px] font-bold rounded border border-violet-200"
                                                        title={[
                                                            alert.payload_json?.detail,
                                                            alert.payload_json?.hostName && `Người được gặp: ${alert.payload_json.hostName}`,
                                                            alert.payload_json?.allowedZoneNames?.length && `Được phép: ${alert.payload_json.allowedZoneNames.join(', ')}`,
                                                        ].filter(Boolean).join('\n')}
                                                    >
                                                        🪪 Khách {alert.payload_json.visitorName}{alert.payload_json?.code ? ` · ${alert.payload_json.code}` : ''}
                                                        {alert.payload_json?.hostName ? ` · gặp ${alert.payload_json.hostName}` : ''}
                                                    </span>
                                                )}
                                                {getConversions(alert).map(c => (
                                                    <span data-ui-text="badge" key={c.personControlId + c.at} className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-50 text-orange-700 text-[10px] font-bold rounded border border-orange-200">
                                                        📌 {c.watchlistName}
                                                    </span>
                                                ))}
                                                {(alert.occurrence_count > 1 || alert.occurrenceCount > 1 || getConversions(alert).length > 0) && (
                                                    <button data-ui-text="action"
                                                        onClick={() => { clearBump(alert.id); getConversions(alert).forEach(c => resolveUserName(c.byUserId)); setOccurrencesModal({ open: true, alert }); }}
                                                        className="security-alert-occurrence-original inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 transition-colors"
                                                        title="Bấm để xem tất cả lượt vi phạm"
                                                    >
                                                        {React.createElement(occurrenceMeta(alert).Icon, { className: 'w-3 h-3', 'aria-hidden': true })}
                                                        {alert.occurrence_count || alert.occurrenceCount} lần
                                                    </button>
                                                )}
                                                {freshBumps[alert.id] > 0 && (
                                                    <span data-ui-text="badge" className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white animate-pulse" title="Lượt mới từ lúc mở trang — bấm 'x lần' để xem">
                                                        +{freshBumps[alert.id]} mới
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* Mức độ */}
                                        <td className="p-4 text-center">
                                            <span data-ui-text="badge" className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold border ${getSeverityStyle(alert.severity)}`}>
                                                {getSeverityMeta(alert.severity).label}
                                            </span>
                                        </td>
                                        <td className="p-4 text-sm text-midnight-indigo text-center">
                                            {zones.find(z => z.id === alert.zone_id)?.zone_name || alert.payload_json?.roomName || 'Hệ thống'}
                                        </td>
                                        <td className="p-4 text-center">
                                            {getStatusBadge(alert.status)}
                                                {(alert.occurrence_count > 1 || alert.occurrenceCount > 1 || getConversions(alert).length > 0) && (
                                                    <button data-ui-text="action"
                                                        onClick={() => { clearBump(alert.id); getConversions(alert).forEach(c => resolveUserName(c.byUserId)); setOccurrencesModal({ open: true, alert }); }}
                                                        className="security-alert-occurrence-mobile inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 transition-colors"
                                                        title="Bấm để xem tất cả lượt vi phạm"
                                                    >
                                                        {React.createElement(occurrenceMeta(alert).Icon, { className: 'w-3 h-3', 'aria-hidden': true })}
                                                        {alert.occurrence_count || alert.occurrenceCount} lần
                                                    </button>
                                                )}


                                        </td>
                                        <td className="p-4 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                {alert.status === 'new' && (
                                                    <button
                                                        onClick={() => handleAcknowledge(alert.id)}
                                                        disabled={actionLoading}
                                                        className="inline-flex items-center px-3 py-1.5 bg-yellow-100 text-yellow-700 hover:bg-yellow-200 font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shadow-sm"
                                                    >
                                                        <CheckSquare className="w-3.5 h-3.5 mr-1.5" />
                                                        Tiếp nhận
                                                    </button>
                                                )}
                                                {alert.status === 'acknowledged' && (
                                                    <button
                                                        onClick={() => openResolveModal(alert)}
                                                        disabled={actionLoading}
                                                        className="inline-flex items-center px-3 py-1.5 bg-action-blue text-white hover:bg-glacier-blue font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shadow-sm"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5 mr-1.5" />
                                                        Xử lý ngay
                                                    </button>
                                                )}
                                                {alert.status === 'resolved' && (
                                                    <div className="flex flex-col items-end">
                                                        {alert.resolved_by ? (
                                                            <button
                                                                onClick={() => openHistoryModal(alert)}
                                                                className="inline-flex items-center px-3 py-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200 font-semibold rounded-lg text-xs border border-slate-200 transition-colors"
                                                            >
                                                                <Eye className="w-3.5 h-3.5 mr-1.5" />
                                                                Đã xử lý
                                                            </button>
                                                        ) : (
                                                            <button
                                                                onClick={() => openHistoryModal(alert)}
                                                                title="Hệ thống tự động đóng cảnh báo này (không có người xử lý)"
                                                                className="inline-flex items-center px-3 py-1.5 bg-slate-50 text-slate-500 hover:bg-slate-100 font-semibold rounded-lg text-xs border border-slate-200 border-dashed transition-colors"
                                                            >
                                                                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                                                                Tự động đóng
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </ResponsiveTable>
                </div>

                {/* PAGINATION */}
                {meta && <PaginationRegion legacyVisible={meta && meta.totalPages > 1}><PaginationFooter
                        currentPage={filters.page}
                        totalPages={meta.totalPages}
                        totalItems={meta.total}
                        pageSize={filters.limit}
                        onPageChange={(p) => handleFilterChange('page', p)}
                        itemLabel={"cảnh báo"}
                        loading={loading}
                        visibleCount={alerts.length}
                     onPageSizeChange={size => { setFilters(previous => ({ ...previous, limit: size, page: 1 })); }} /></PaginationRegion>}
            </div>

            {/* RESOLVE MODAL */}
            {resolveModal.open && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-fade-in-up">
                    <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-platinum-tint flex flex-col">
                        <div className="px-6 py-4 border-b border-platinum-tint bg-cloud-mist/30 flex justify-between items-center">
                            <h3 className="font-bold text-midnight-indigo flex items-center">
                                <ShieldAlert className="w-5 h-5 mr-2 text-action-blue" />
                                Xử lý cảnh báo
                            </h3>
                            <button onClick={() => setResolveModal({ open: false, alert: null })} className="text-slate-blue hover:text-red-500 transition-colors">✕</button>
                        </div>
                        <form onSubmit={handleResolve} className="p-6">
                            <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
                                <p className="text-xs text-slate-blue font-bold uppercase mb-1">Loại sự kiện</p>
                                <p className="text-sm font-bold text-midnight-indigo">
                                    {getTypeDisplay(resolveModal.alert)} · {zones.find(z => z.id === resolveModal.alert?.zone_id)?.zone_name || resolveModal.alert?.payload_json?.roomName || 'Hệ thống'}
                                </p>
                            </div>
                            {(() => {
                                // Tóm tắt các lượt — để người xử lý thấy đủ (VD: 2 người lạ khác nhau trong 1 cảnh báo).
                                const a = resolveModal.alert;
                                const occs = alertSightings(a).items;
                                const count = Math.max(a?.occurrence_count || 0, occs.length);
                                const first = a?.triggered_at || occs[0]?.occurredAt;
                                const last = a?.last_seen_at || occs[occs.length - 1]?.occurredAt;
                                const images = [...new Set(occs.map(o => o.sourceEventId).filter(Boolean))];
                                return (
                                    <div className="mb-4 bg-amber-50/60 p-3 rounded-xl border border-amber-200">
                                        <p className="text-xs text-amber-800 font-bold uppercase mb-1">{count} lượt xuất hiện</p>
                                        <p className="text-xs text-slate-blue mb-2">
                                            {count > 1 ? <>Từ <b>{formatDateTime(first)}</b> → <b>{formatDateTime(last)}</b></> : <>Lúc <b>{formatDateTime(first)}</b></>}
                                        </p>
                                        {/* Ảnh nhỏ nên hiện hết trong 1 vùng cuộn, không phân trang */}
                                        <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                                            {occs.map((o, i) => (
                                                <div key={i} className="flex flex-col items-center w-12">
                                                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                                                        {o.sourceEventId ? (
                                                            <ThumbnailImage
                                                                eventId={o.sourceEventId}
                                                                className="w-full h-full object-cover border-0 cursor-zoom-in"
                                                                onClick={() => {
                                                                    setSnapshotEventIds(images);
                                                                    setSnapshotAlert(a);
                                                                    setSnapshotEventId(o.sourceEventId);
                                                                    setIsSnapshotOpen(true);
                                                                }}
                                                            />
                                                        ) : (
                                                            <ImageIcon className="w-4 h-4 text-slate-300" />
                                                        )}
                                                    </div>
                                                    {o.watchlistName && (
                                                        <span data-ui-text="secondary" className="text-[9px] text-orange-700 truncate w-full text-center" title={o.watchlistName}>📌 {o.watchlistName}</span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })()}
                            {resolveModal.alert?.acknowledged_by && (
                                <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    <p className="text-xs text-slate-blue font-bold uppercase mb-1 flex items-center gap-1.5">
                                        <User className="w-3.5 h-3.5" />
                                        Đã tiếp nhận bởi
                                    </p>
                                    <p className="text-sm font-bold text-midnight-indigo">
                                        {getUserDisplay(resolveModal.alert.acknowledged_by)}
                                        <span data-ui-text="secondary" className="text-xs font-normal text-slate-blue ml-2">
                                            lúc {formatDateTime(resolveModal.alert.acknowledged_at)}
                                        </span>
                                    </p>
                                </div>
                            )}
                            {VEHICLE_ALERT_TYPES.includes(resolveModal.alert?.alert_type) && getAlertPlateNumber(resolveModal.alert) && (
                                <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    <p className="text-xs text-slate-blue font-bold uppercase mb-1 flex items-center gap-1.5">
                                        <Car className="w-3.5 h-3.5" />
                                        Biển số
                                    </p>
                                    <span className="inline-flex px-2.5 py-1 bg-slate-900 text-white font-mono text-sm font-bold rounded uppercase tracking-wider shadow-sm border border-slate-950">
                                        {getAlertPlateNumber(resolveModal.alert)}
                                    </span>
                                </div>
                            )}
                            {VEHICLE_ALERT_TYPES.includes(resolveModal.alert?.alert_type) && (
                                <div className="mb-4">
                                    <label className="block text-sm font-bold text-midnight-indigo mb-2">
                                        Quyết định tại cổng <span className="text-red-500">*</span>
                                    </label>
                                    <div className="grid grid-cols-2 gap-3">
                                        {Object.entries(VEHICLE_DECISIONS).map(([value, label]) => (
                                            <button
                                                key={value}
                                                type="button"
                                                onClick={() => setVehicleDecision(value)}
                                                className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors ${vehicleDecision === value
                                                    ? (value === 'allow' ? 'bg-green-600 text-white border-green-600' : 'bg-red-600 text-white border-red-600')
                                                    : 'bg-white text-slate-600 border-platinum-tint hover:bg-slate-50'}`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <div className="mb-4">
                                <label className="block text-sm font-bold text-midnight-indigo mb-2">
                                    Ghi chú kết quả xử lý <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    required
                                    rows="4"
                                    value={resolutionNote}
                                    onChange={e => setResolutionNote(e.target.value)}
                                    placeholder={(resolveModal.alert?.occurrence_count || 1) > 1
                                        ? 'Ghi rõ hành động cho TẤT CẢ các lượt (VD: Đã mời 2 người lạ — nam áo nâu, nữ tóc vàng — ra khỏi Sảnh A...)'
                                        : 'Ghi rõ hành động đã thực hiện (VD: Đã mời người lạ ra khỏi phòng...)'}
                                    className="w-full px-4 py-3 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue focus:ring-1 focus:ring-action-blue resize-none"
                                />
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-platinum-tint">
                                <button type="button" onClick={() => setResolveModal({ open: false, alert: null })} className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-platinum-tint rounded-xl hover:bg-slate-50 transition-colors">Hủy bỏ</button>
                                <button type="submit" disabled={actionLoading} className="px-5 py-2.5 text-sm font-semibold text-white bg-action-blue rounded-xl hover:bg-glacier-blue transition-colors flex items-center disabled:opacity-70">
                                    {actionLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                                    Đóng cảnh báo
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* FE-AC: HISTORY MODAL — lịch sử tiếp nhận/đóng của alert đã resolved */}
            {historyModal.open && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-fade-in-up">
                    <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-platinum-tint flex flex-col">
                        <div className="px-6 py-4 border-b border-platinum-tint bg-cloud-mist/30 flex justify-between items-center">
                            <h3 className="font-bold text-midnight-indigo flex items-center">
                                <Eye className="w-5 h-5 mr-2 text-action-blue" />
                                Lịch sử xử lý cảnh báo
                            </h3>
                            <button onClick={() => setHistoryModal({ open: false, alert: null })} className="text-slate-blue hover:text-red-500 transition-colors">✕</button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                <p className="text-xs text-slate-blue font-bold uppercase mb-1">Loại sự kiện</p>
                                <p className="text-sm font-bold text-midnight-indigo">{getAlertTypeLabel(historyModal.alert?.alert_type)}</p>
                            </div>

                            {historyModal.alert?.acknowledged_by ? (
                                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    <p className="text-xs text-slate-blue font-bold uppercase mb-1 flex items-center gap-1.5">
                                        <User className="w-3.5 h-3.5" />
                                        Đã tiếp nhận bởi
                                    </p>
                                    <p className="text-sm font-bold text-midnight-indigo">
                                        {getUserDisplay(historyModal.alert.acknowledged_by)}
                                        <span data-ui-text="secondary" className="text-xs font-normal text-slate-blue ml-2">
                                            lúc {formatDateTime(historyModal.alert.acknowledged_at)}
                                        </span>
                                    </p>
                                </div>
                            ) : (
                                <p className="text-xs text-slate-blue italic">Không có bước tiếp nhận (đóng trực tiếp).</p>
                            )}

                            {historyModal.alert?.resolved_by ? (
                                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    <p className="text-xs text-slate-blue font-bold uppercase mb-1 flex items-center gap-1.5">
                                        <CheckCircle className="w-3.5 h-3.5" />
                                        Đã xử lý bởi
                                    </p>
                                    <p className="text-sm font-bold text-midnight-indigo">
                                        {getUserDisplay(historyModal.alert.resolved_by)}
                                        <span data-ui-text="secondary" className="text-xs font-normal text-slate-blue ml-2">
                                            lúc {formatDateTime(historyModal.alert.resolved_at)}
                                        </span>
                                    </p>
                                </div>
                            ) : (
                                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                                    <p className="text-xs text-amber-700 font-bold uppercase mb-1 flex items-center gap-1.5">
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        Tự động đóng bởi hệ thống
                                    </p>
                                    <p className="text-sm text-amber-700">
                                        lúc {formatDateTime(historyModal.alert?.resolved_at)}
                                    </p>
                                </div>
                            )}

                            {historyModal.alert?.resolution_note && (
                                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    <p className="text-xs text-slate-blue font-bold uppercase mb-1">Ghi chú xử lý</p>
                                    <p className="text-sm text-midnight-indigo whitespace-pre-wrap">{historyModal.alert.resolution_note}</p>
                                </div>
                            )}
                        </div>
                        <div className="px-6 py-4 border-t border-platinum-tint bg-cloud-mist/30 text-right">
                            <button
                                onClick={() => setHistoryModal({ open: false, alert: null })}
                                className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-platinum-tint rounded-xl hover:bg-slate-50 transition-colors"
                            >Đóng</button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* FE-AC: OCCURRENCES DETAIL MODAL */}
            {occurrencesModal.open && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-fade-in-up">
                    <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full border border-platinum-tint flex flex-col max-h-[80vh]">
                        <div className="px-6 py-4 border-b border-platinum-tint bg-cloud-mist/30 flex justify-between items-center shrink-0">
                            <div>
                                <h3 className="font-bold text-midnight-indigo flex items-center gap-2">
                                    {React.createElement(occurrenceMeta(occurrencesModal.alert).Icon, { className: 'w-5 h-5 text-amber-600', 'aria-hidden': true })}
                                    {occurrenceMeta(occurrencesModal.alert).title}
                                </h3>
                                <p className="text-xs text-slate-blue mt-0.5">
                                    {getTypeDisplay(occurrencesModal.alert)}{getConversions(occurrencesModal.alert).length > 0 && ` (từ ${getAlertTypeLabel(occurrencesModal.alert?.alert_type)})`} — {zones.find(z => z.id === occurrencesModal.alert?.zone_id)?.zone_name || 'Hệ thống'}
                                    {' · '}Tổng: {Math.max(occurrencesModal.alert?.occurrence_count || 0, shownSightings.items.length)} lượt
                                </p>
                            </div>
                            <button
                                onClick={() => setOccurrencesModal({ open: false, alert: null })}
                                className="text-slate-blue hover:text-red-500 transition-colors text-xl leading-none"
                            >✕</button>
                        </div>
                        <PaginatedCollection items={shownSightings.items} resetKey={occurrencesModal.alert?.id} itemLabel="lượt ghi nhận">
{(camaiPageItems, camaiStartIndex) => (
<div className="overflow-y-auto flex-1 p-4 space-y-3 bg-slate-50/30">
                            {getConversions(occurrencesModal.alert).length > 0 && (
                                <div className="p-4 bg-white rounded-2xl border border-orange-200">
                                    <p className="text-xs font-bold text-orange-700 uppercase mb-2">Lịch sử trạng thái</p>
                                    <PaginatedCollection items={getConversions(occurrencesModal.alert)} itemLabel="lượt ghi nhận">
{(camaiPageItems, camaiStartIndex) => (
<ol className="space-y-2 text-xs">
                                        <li className="flex gap-3">
                                            <span className="font-bold text-midnight-indigo w-32 shrink-0">{formatDateTime(occurrencesModal.alert?.triggered_at || occurrencesModal.alert?.created_at)}</span>
                                            <span>Tạo cảnh báo: <b>{getAlertTypeLabel(occurrencesModal.alert?.alert_type)}</b></span>
                                        </li>
                                        {camaiPageItems.map((camaiRecord, camaiIndex) => (c => (
                                            <li key={c.personControlId + c.at} className="flex gap-3">
                                                <span className="font-bold text-midnight-indigo w-32 shrink-0">{formatDateTime(c.at)}</span>
                                                <span>
                                                    {getUserDisplay(c.byUserId)} chuyển sang <b className="text-orange-700">Đối tượng theo dõi</b>: "{c.watchlistName}" · mức {PRIORITY_LABEL[c.watchlistPriority] || c.watchlistPriority} · {c.eventIds?.length || 0} lượt
                                                </span>
                                            </li>
                                        ))(camaiRecord, camaiStartIndex + camaiIndex, (getConversions(occurrencesModal.alert))))}
                                    </ol>
)}
</PaginatedCollection>
                                </div>
                            )}
                            {shownSightings.missing > 0 && !(occurrencesAlertId && vehicleSightings.loading) && (
                                <p className="text-xs text-slate-blue">{`Còn ${shownSightings.missing} lượt chỉ được đếm, không còn lưu ảnh và giờ.`}</p>
                            )}
                            {camaiPageItems.length === 0 ? (
                                <p className="text-center text-slate-blue py-8 text-sm">Không có dữ liệu occurrence.</p>
                            ) : (
                                camaiPageItems.map((camaiRecord, camaiIndex) => ((occ, idx) => (
                                    <div key={idx} className="flex items-start gap-4 p-4 bg-white hover:bg-slate-50 hover:shadow-md hover:border-action-blue/20 rounded-2xl border border-platinum-tint transition-all duration-200">
                                        <div className="w-20 h-20 bg-slate-50 rounded-xl border border-slate-100 flex-shrink-0 flex items-center justify-center overflow-hidden shadow-sm">
                                            {occ.sourceEventId ? (
                                                <ThumbnailImage
                                                    eventId={occ.sourceEventId}
                                                    className="w-full h-full object-cover rounded-lg aspect-square border-0"
                                                    onClick={() => {
                                                        const occurrences = shownSightings.items;
                                                        // [FIX] dedupe — mirror getAlertImages(), tránh lightbox next/prev
                                                        // lặp lại đúng 1 ảnh do BE ghi trùng entry cho người lạ (userId=null).
                                                        const occImages = [...new Set(occurrences.map(o => o.sourceEventId).filter(Boolean))];
                                                        setSnapshotEventIds(occImages);
                                                        setSnapshotAlert(occurrencesModal.alert);
                                                        setSnapshotEventId(occ.sourceEventId);
                                                        setIsSnapshotOpen(true);
                                                    }}
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-slate-50 rounded-xl flex flex-col items-center justify-center border border-slate-100/50">
                                                    <ImageIcon className="w-5 h-5 text-slate-300" />
                                                    <span data-ui-text="label" className="text-[8px] text-slate-400 font-bold uppercase mt-1 tracking-wider">Không ảnh</span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0 space-y-1.5">
                                            <div className="flex items-center gap-1.5 text-xs font-bold text-midnight-indigo">
                                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                                <span>{formatDateTime(occ.occurredAt)}</span>
                                            </div>

                                            {occurrencesModal.alert?.alert_type === 'intrusion' && (
                                                <div>
                                                    <span data-ui-text="badge" className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${occ.userId ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                                                        {occ.userId ? '👤 Người quen' : '❓ Người lạ'}
                                                    </span>
                                                </div>
                                            )}

                                            {occ.fullName && (
                                                <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                                                    <User className="w-3.5 h-3.5 text-slate-400" />
                                                    <span>{occ.fullName}</span>
                                                </div>
                                            )}

                                            {occ.plateNumber && (
                                                <div className="flex items-center gap-2 mt-1">
                                                    <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                    <span data-ui-text="code" className="inline-flex px-2 py-0.5 bg-slate-900 text-white font-mono text-[10px] font-bold rounded uppercase tracking-wider shadow-sm border border-slate-950">
                                                        {occ.plateNumber}
                                                    </span>
                                                    {occ.vehicleType && (
                                                        <span data-ui-text="secondary" className="text-[10px] text-slate-400">
                                                            ({occ.vehicleType === 'CAR' ? 'Ô tô' : occ.vehicleType === 'MOTORBIKE' ? 'Xe máy' : occ.vehicleType})
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            {getConversions(occurrencesModal.alert).length > 0 && !occ.watchlistName && (
                                                <span data-ui-text="badge" className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">❓ Người lạ</span>
                                            )}
                                            {(occ.watchlistName || occ.name) && (
                                                <div className="flex items-center gap-1">
                                                    <span data-ui-text="badge" className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                        📌 {occ.watchlistName || occ.name}
                                                    </span>
                                                </div>
                                            )}

                                            {occ.occupancyCount !== undefined && occ.occupancyCount !== null && (
                                                <div className="flex items-center gap-1.5 mt-1">
                                                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                    <span data-ui-text="primary" className={`text-[11px] font-bold ${occ.threshold != null && occ.occupancyCount > occ.threshold ? 'text-red-600' : 'text-slate-700'}`}>
                                                        {occ.occupancyCount}{occ.threshold != null ? `/${occ.threshold}` : ''} người
                                                    </span>
                                                </div>
                                            )}

                                            {occ.confidence !== undefined && occ.confidence !== null && (
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span data-ui-text="secondary" className="text-[10px] text-slate-400">Độ tin cậy:</span>
                                                    <span data-ui-text="primary" className={`text-[10px] font-bold ${occ.confidence >= 0.8 ? 'text-green-600' : 'text-amber-600'}`}>
                                                        {Math.round(occ.confidence * 100)}%
                                                    </span>
                                                    <div className="w-12 bg-slate-200 h-1 rounded-full overflow-hidden shrink-0">
                                                        <div
                                                            className={`h-full ${occ.confidence >= 0.8 ? 'bg-green-500' : 'bg-amber-500'}`}
                                                            style={{ width: `${Math.min(Math.max(occ.confidence * 100, 0), 100)}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            {(occ.reason || occ.description || occ.errorDetail || occ.error_detail) && (
                                                <div data-ui-text="secondary" className="flex items-start gap-1.5 text-[11px] text-slate-600 mt-1 bg-slate-50 p-2 rounded-lg border border-slate-200/50">
                                                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                                    <span className="leading-tight">{occ.reason || occ.description || occ.errorDetail || occ.error_detail}</span>
                                                </div>
                                            )}
                                        </div>
                                        <span className="text-xs text-slate-300 font-bold font-mono shrink-0 select-none">#{idx + 1}</span>
                                    </div>
                                ))(camaiRecord, camaiStartIndex + camaiIndex, shownSightings.items))
                            )}
                        </div>
)}
</PaginatedCollection>
                        <div className="px-6 py-4 border-t border-platinum-tint bg-cloud-mist/30 text-right shrink-0">
                            <button
                                onClick={() => setOccurrencesModal({ open: false, alert: null })}
                                className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-platinum-tint rounded-xl hover:bg-slate-50 transition-colors"
                            >Đóng</button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <SimpleModal
                isOpen={!!deviceListAlert}
                size="sm"
                title={deviceListAlert ? `${getDeviceErrorDetail(deviceListAlert)?.kind} · ${getDeviceErrorDetail(deviceListAlert)?.devices.length} camera` : ''}
                onClose={() => setDeviceListAlert(null)}
            >
                <ul className="divide-y divide-platinum-tint">
                    {(getDeviceErrorDetail(deviceListAlert)?.devices || []).map((d, i) => (
                        <li key={`${d.code}-${i}`} className="py-2 flex items-center gap-2">
                            <WifiOff className="w-4 h-4 text-red-500 shrink-0" aria-hidden="true" />
                            <span className="text-sm font-semibold text-midnight-indigo">{d.name}</span>
                        </li>
                    ))}
                </ul>
            </SimpleModal>
            <EventSnapshotModal
                isOpen={isSnapshotOpen}
                onClose={() => setIsSnapshotOpen(false)}
                eventId={snapshotEventId}
                eventIds={snapshotEventIds}
                showPlate
                details={snapshotAlert ? [
                    { label: 'Loại cảnh báo', value: getTypeDisplay(snapshotAlert) },
                    { label: 'Mức độ', value: getSeverityMeta(snapshotAlert.severity).label },
                    { label: 'Vị trí', value: zones.find(z => z.id === snapshotAlert.zone_id)?.zone_name || snapshotAlert.payload_json?.roomName || 'Hệ thống' },
                    { label: 'Camera', value: snapshotAlert.payload_json?.cameraDisplayName || snapshotAlert.payload_json?.cameraName || snapshotAlert.payload_json?.deviceName },
                    { label: 'Lần đầu', value: formatDateTime(snapshotAlert.triggered_at || snapshotAlert.created_at) },
                    { label: 'Lần cuối', value: formatDateTime(snapshotAlert.last_seen_at || snapshotAlert.triggered_at) },
                    ...(getAlertPlateNumber(snapshotAlert) ? [{ label: 'Biển số xe', value: getAlertPlateNumber(snapshotAlert), plate: true }] : []),
                ] : null}
                actions={snapshotAlert ? (() => {
                    const cameraName = snapshotAlert.payload_json?.cameraName || snapshotAlert.payload_json?.deviceName || null;
                    return (
                        <button type="button" title={cameraName ? 'Xem lại video' : 'Không rõ camera'} disabled={!cameraName}
                            onClick={() => {
                                const first = snapshotAlert.triggered_at || snapshotAlert.created_at;
                                const last = snapshotAlert.last_seen_at || first;
                                // updated_at đổi khi xử lý cảnh báo → khoảng quá 5 phút thì chỉ xem quanh lần đầu.
                                const tooLong = new Date(last) - new Date(first) > 5 * 60 * 1000;
                                setPlaybackItem({ cameraName, firstSeenAt: first, lastSeenAt: tooLong ? first : last });
                            }}
                            className="p-2 rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed border-orange-200 bg-orange-50 text-orange-600 hover:bg-orange-100">
                            <Play className="w-4 h-4" />
                        </button>
                    );
                })() : null}
            />
            <EventPlaybackModal item={playbackItem} onClose={() => setPlaybackItem(null)} />

            <ExportReportModal
                isOpen={isExportOpen}
                onClose={() => setIsExportOpen(false)}
                allowStandard={!isGuardArea}
                endpoint="/reports/security-alert/exports"
                range={{ from: filters.from, to: filters.to }}
                filters={{ status: filters.status, alertType: filters.alert_type, zoneId: filters.zone_id, severity: filters.severity }}
                filterSummary={[filters.status ? `Trạng thái: ${filterValues(filters.status).map(value => ({ open: 'Đang mở', new: 'Mới', acknowledged: 'Đã tiếp nhận', resolved: 'Đã xử lý' }[value] || value)).join(', ')}` : 'Tất cả trạng thái', filters.alert_type ? `Loại cảnh báo: ${getAlertTypeLabel(filters.alert_type)}` : 'Tất cả loại cảnh báo', filters.severity ? `Mức độ: ${filterValues(filters.severity).map(value => getSeverityMeta(value).label).join(', ')}` : 'Tất cả mức độ', filters.zone_id ? `Vị trí: ${filterValues(filters.zone_id).map(value => zones.find(zone => zone.id === value)?.zone_name || 'Đã chọn').join(', ')}` : 'Toàn hệ thống']}
                formats={['xlsx', 'pdf']}
                title="Xuất báo cáo sự kiện an ninh"
            />
        </div>
    );
};

export default SecurityAlerts;
