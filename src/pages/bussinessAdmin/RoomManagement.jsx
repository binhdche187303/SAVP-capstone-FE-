import LoadingState from '../../components/common/LoadingState';
import { totalOf, useFacetCounts } from '../../hooks/useFilterCounts';
import { filterValue, filterValues } from '../../utils/filterSelection';
import { meetingDateTimeRange } from '../../utils/meetingDays';
import { hasPermission } from '../../utils/permissionUtils';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import './RoomManagement.css';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import { AlertCircle, ArrowLeft, Calendar, CheckCircle, Clock, DoorOpen, Edit2, Eye, Home, MapPin, Mic, Monitor, Plus, Trash2, Users, Video, Wrench, X, Loader2 } from 'lucide-react';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
    getRooms,
    getRoomFilterOptions,
    createRoom,
    updateRoom,
    deleteRoom,
    getRoomDeletionImpact,
    getMeetings,
    getRoomDetail,
    updateRoomAdministrativeStatus
} from '../../service/businessAdminServices';
import useRefreshState from '../../hooks/useRefreshState';

const ROOM_TYPE_LABELS = {
    meeting_room: 'Phòng họp',
    board_room: 'Phòng họp',
    training_room: 'Phòng đào tạo',
};

const FILTERABLE_ROOM_TYPES = ['meeting_room', 'training_room'];

const expandRoomTypeFilter = (selection) => {
    const values = filterValues(selection);
    if (!values.length) return '';
    return filterValue(values.flatMap(type => (type === 'meeting_room' ? ['meeting_room', 'board_room'] : [type])));
};

const normalizeEditableRoomType = (type) => (
    type === 'training_room' ? 'training_room' : 'meeting_room'
);

const ADMIN_STATUS_LABELS = {
    available: 'Sẵn sàng',
    occupied: 'Đang họp',
    reserved: 'Đã đặt trước',
    maintenance: 'Bảo trì',
    inactive: 'Không hoạt động'
};

const getNoShowBadge = (status) => {
    switch (status) {
        case 'risk':
            return { label: 'Nguy cơ No-show', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
        case 'confirmed':
            return { label: 'Xác nhận No-show', cls: 'bg-red-50 text-red-700 border-red-200' };
        case 'warning_sent':
            return { label: 'Đã gửi cảnh báo', cls: 'bg-orange-50 text-orange-700 border-orange-200' };
        case 'released':
            return { label: 'Đã giải phóng', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
        case 'dismissed':
            return { label: 'Đã bỏ qua', cls: 'bg-gray-50 text-gray-600 border-gray-200' };
        case 'resolved':
            return { label: 'Đã xử lý', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
        default:
            return { label: 'Bình thường', cls: 'bg-slate-50 text-slate-500 border-slate-200' };
    }
};

const MEETING_STATUS_CONFIG = {
    scheduled: { label: 'Đã lên lịch', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    in_progress: { label: 'Đang diễn ra', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    completed: { label: 'Hoàn thành', cls: 'bg-gray-100 text-gray-600 border-gray-200' },
    cancelled: { label: 'Đã hủy', cls: 'bg-red-50 text-red-700 border-red-200' },
    pending: { label: 'Chờ xác nhận', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
};

const STATUS_CONFIG = {
    available: { label: 'Đang trống', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    occupied: { label: 'Đang họp', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    reserved: { label: 'Đã đặt trước', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
    maintenance: { label: 'Bảo trì', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    inactive: { label: 'Ngừng hoạt động', cls: 'bg-gray-100 text-gray-600 border-gray-200' }
};

const getStatus = (room) => room.currentStatus || room.roomStatus || 'available';

const AmenityBadge = ({ active, icon: Icon, label }) => (
    <span data-ui-text="secondary" className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${active ? 'bg-blue-50 text-action-blue border-blue-200' : 'bg-gray-50 text-steel-gray border-gray-200 opacity-40'
        }`}>
        <Icon className="w-2.5 h-2.5" />
        {label}
    </span>
);

const EMPTY_FORM = {
    roomCode: '',
    roomName: '',
    capacity: '',
    roomType: 'meeting_room',
    siteName: '',
    areaName: '',
    description: '',
    hasCamera: false,
    hasMicrophone: false,
    hasDisplay: false,
    allowRecording: false
};

// Khớp quy tắc backend; không bắt buộc tiền tố RM-.
const ROOM_CODE_REGEX = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

const sanitizeRoomCode = (raw) => {
    return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
};

const RoomManagement = ({ readOnly = false }) => {
    const [LIMIT, setPageLimit] = useState(10);
    const [roomsList, setRoomsList] = useState([]);
    const [loading, setLoading] = useState(true);
    const { initialLoading, refreshing } = useRefreshState(loading);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [confirm, setConfirm] = useState(null);
    const [deleteImpactModal, setDeleteImpactModal] = useState(null);
    const [checkingDeleteImpactId, setCheckingDeleteImpactId] = useState(null);

    const [search, setSearch] = useState('');
    const [roomTypeFilter, setRoomTypeFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [locationFilter, setLocationFilter] = useState('');
    const [filterCatalog, setFilterCatalog] = useState([]);
    const requestId = useRef(0);
    const fetchFilterOptions = useCallback(async () => {
        try {
            const response = await getRoomFilterOptions();
            if (response?.success) setFilterCatalog(response.data || []);
        } catch { /* Room list remains available if lookup loading fails. */ }
    }, []);
    useEffect(() => { fetchFilterOptions(); }, [fetchFilterOptions]);
    const locationOptions = useMemo(() => {
        const options = new Map();
        for (const room of filterCatalog) {
            if (room.siteName) options.set(JSON.stringify({ siteName: room.siteName }), room.siteName);
            if (room.areaName) {
                const filter = { ...(room.siteName && { siteName: room.siteName }), areaName: room.areaName };
                options.set(JSON.stringify(filter), [room.siteName, room.areaName].filter(Boolean).join(' · '));
            }
        }
        return [...options].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'vi', { numeric: true }));
    }, [filterCatalog]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalItems, setTotalItems] = useState(0);


    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState('create');
    const [selectedRoom, setSelectedRoom] = useState(null);
    const [formData, setFormData] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    // Chi tiết phòng
    const [detailRoom, setDetailRoom] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [savingAdminStatus, setSavingAdminStatus] = useState(false);
    // Lịch họp và trạng thái hành chính cần quyền riêng; người khác xem phần đã có trong danh sách.
    const canReadDetail = hasPermission('room.detail.read');
    const detailStatus = !detailRoom ? null
        : detailRoom.isActive === undefined ? STATUS_CONFIG[getStatus(detailRoom)]
            : detailRoom.isActive ? { label: 'Đang hoạt động', cls: STATUS_CONFIG.available.cls } : { label: 'Tạm dừng', cls: 'bg-red-50 text-red-700 border-red-200' };

    const openRoomDetail = async (room) => {
        const roomId = room.id || room.roomId;
        setDetailRoom(room);
        if (!canReadDetail) return;
        setLoadingDetail(true);
        setError(null);
        try {
            const res = await getRoomDetail(roomId);
            if (res?.success && res.data) {
                setDetailRoom(res.data);
            }
        } catch (err) {
            console.error("Lỗi tải thông tin chi tiết phòng:", err);
        } finally {
            setLoadingDetail(false);
        }
    };

    // Dat/go trang thai chu dong (bao tri / ngung hoat dong) cho phong dang xem chi tiet.
    const handleSetAdministrativeStatus = async (status) => {
        if (!detailRoom) return;
        const roomId = detailRoom.id || detailRoom.roomId;
        setSavingAdminStatus(true);
        setError(null);
        try {
            const res = await updateRoomAdministrativeStatus(roomId, { status });
            if (res?.success) {
                setDetailRoom(prev => ({ ...prev, administrativeStatus: res.data?.administrativeStatus ?? status }));
                setSuccessMessage('Đã cập nhật trạng thái phòng họp!');
                fetchRoomsList();
                fetchFilterOptions();
            } else {
                setError(res?.error?.message || 'Không thể cập nhật trạng thái phòng.');
            }
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Không thể cập nhật trạng thái phòng.');
        } finally {
            setSavingAdminStatus(false);
        }
    };

    const fetchRoomsList = useCallback(async () => {
        const currentRequest = ++requestId.current;
        setLoading(true);
        setError(null);
        try {
            const expandedRoomType = expandRoomTypeFilter(roomTypeFilter);
            const params = {
                page,
                limit: LIMIT,
                ...(search.trim() && { q: search.trim() }),
                ...(expandedRoomType && { roomType: expandedRoomType }),
                ...(statusFilter && { status: statusFilter }),
                ...(locationFilter && { locations: filterValues(locationFilter) })
            };
            const res = await getRooms(params);
            if (currentRequest !== requestId.current) return;
            if (res?.success) {
                setRoomsList(res.data || []);
                setTotalPages(res.meta?.totalPages || 1);
                setTotalItems(res.meta?.total || (res.data?.length || 0));
            } else {
                throw new Error(res?.error?.message || 'Không thể tải danh sách phòng.');
            }
        } catch (err) {
            if (currentRequest === requestId.current) { setError(err?.message || 'Không thể tải danh sách phòng.'); setRoomsList([]); }
        } finally {
            if (currentRequest === requestId.current) setLoading(false);
        }
    }, [page, search, roomTypeFilter, statusFilter, locationFilter, LIMIT]);

    useEffect(() => { fetchRoomsList(); return () => { requestId.current += 1; }; }, [fetchRoomsList]);

    // Số đếm cạnh lựa chọn của từng ô lọc (mỗi ô đếm theo các bộ lọc khác).
    const roomFilters = useMemo(() => ({ q: search.trim(), roomType: roomTypeFilter, status: statusFilter, location: locationFilter }), [search, roomTypeFilter, statusFilter, locationFilter]);
    const roomTotal = useCallback((f) => {
        const expandedRoomType = expandRoomTypeFilter(f.roomType);
        return getRooms({
            page: 1,
            limit: 1,
            ...(f.q && { q: f.q }),
            ...(expandedRoomType && { roomType: expandedRoomType }),
            ...(f.status && { status: f.status }),
            ...(filterValues(f.location).length && { locations: filterValues(f.location) }),
        }).then(totalOf);
    }, []);
    const roomTypeCounts = useFacetCounts(roomFilters, 'roomType', FILTERABLE_ROOM_TYPES, roomTotal);
    const roomStatusCounts = useFacetCounts(roomFilters, 'status', ['available', 'occupied', 'reserved', 'maintenance', 'inactive'], roomTotal);
    const roomLocationCounts = useFacetCounts(roomFilters, 'location', locationOptions.map(o => o.value), roomTotal);

    useEffect(() => {
        if (successMessage) {
            const t = setTimeout(() => setSuccessMessage(null), 3000);
            return () => clearTimeout(t);
        }
    }, [successMessage]);



    const handleOpenModal = (mode, room = null) => {
        setModalMode(mode);
        setError(null);
        if (mode === 'edit' && room) {
            setSelectedRoom(room);
            setFormData({
                roomCode: room.roomCode || '',
                roomName: room.roomName || '',
                capacity: room.capacity ?? '',
                roomType: normalizeEditableRoomType(room.roomType),
                siteName: room.siteName || '',
                areaName: room.areaName || '',
                description: room.description || '',
                hasCamera: room.hasCamera ?? false,
                hasMicrophone: room.hasMicrophone ?? false,
                hasDisplay: room.hasDisplay ?? false,
                allowRecording: room.allowRecording ?? false
            });
        } else {
            setSelectedRoom(null);
            setFormData(EMPTY_FORM);
        }
        setIsModalOpen(true);
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        if (modalMode === 'create' && (!ROOM_CODE_REGEX.test(formData.roomCode.trim()) || formData.roomCode.trim().length < 3 || formData.roomCode.trim().length > 80)) {
            setError('Mã phòng phải từ 3 đến 80 ký tự, gồm chữ A-Z, số và dấu gạch ngang (-). Ví dụ: A102, P-ONLINE.');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const payload = {
                ...(modalMode === 'create' && { roomCode: formData.roomCode.trim() }),
                roomName: formData.roomName.trim(),
                capacity: parseInt(formData.capacity, 10),
                roomType: formData.roomType,
                ...(formData.siteName.trim() && { siteName: formData.siteName.trim() }),
                ...(formData.areaName.trim() && { areaName: formData.areaName.trim() }),
                ...(formData.description.trim() && { locationDescription: formData.description.trim() }),
                hasCamera: formData.hasCamera,
                hasMicrophone: formData.hasMicrophone,
                hasDisplay: formData.hasDisplay,
                allowRecording: formData.allowRecording
            };
            const res = modalMode === 'create'
                ? await createRoom(payload)
                : await updateRoom(selectedRoom.id || selectedRoom.roomId, payload);

            if (res?.success) {
                setSuccessMessage(modalMode === 'create' ? 'Thêm phòng họp thành công!' : 'Cập nhật phòng họp thành công!');
                setIsModalOpen(false);
                fetchRoomsList();
                fetchFilterOptions();
            } else {
                setError(res?.error?.message || res?.message || 'Có lỗi xảy ra.');
            }
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Có lỗi xảy ra khi lưu phòng họp.');
        } finally {
            setSaving(false);
        }
    };

    // Xóa phòng: PHẢI kiểm tra tác động trước (GET .../deletion-impact) — nếu
    // còn cuộc họp tương lai đã duyệt (status=scheduled), chặn xóa hoàn toàn
    // và hiện danh sách cuộc họp đang chặn (không có ngoại lệ force-delete).
    const handleDelete = async (room) => {
        const roomId = room.id || room.roomId;
        setError(null);
        setCheckingDeleteImpactId(roomId);
        try {
            const res = await getRoomDeletionImpact(roomId);
            if (!res?.success) {
                setError(res?.error?.message || 'Không thể kiểm tra tác động xóa phòng.');
                return;
            }
            const impact = res.data || {};
            if (!impact.canDelete) {
                setDeleteImpactModal({
                    room,
                    blockingMeetings: impact.blockingMeetings || [],
                    blockedByInProgressMeeting: impact.blockedByInProgressMeeting,
                });
                return;
            }
            const pendingNote = impact.pendingMeetingCount > 0
                ? ` Lưu ý: ${impact.pendingMeetingCount} cuộc họp chưa duyệt tại phòng này sẽ bị gỡ địa điểm và người liên quan sẽ được thông báo.`
                : '';
            setConfirm({
                message: `Bạn có chắc chắn muốn xóa phòng "${room.roomName}"? Thao tác không thể hoàn tác.${pendingNote}`,
                onConfirm: async () => {
                    try {
                        const res = await deleteRoom(roomId);
                        if (res?.success) {
                            setSuccessMessage('Đã xóa phòng họp thành công!');
                            fetchRoomsList();
                fetchFilterOptions();
                        } else {
                            setError(res?.error?.message || 'Không thể xóa phòng họp.');
                        }
                    } catch (err) {
                        setError(err?.error?.message || err?.message || 'Không thể xóa phòng họp.');
                    }
                }
            });
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Không thể kiểm tra tác động xóa phòng.');
        } finally {
            setCheckingDeleteImpactId(null);
        }
    };

    const setField = (key, value) => setFormData(prev => ({ ...prev, [key]: value }));

    return (
        <div className="space-y-6 animate-fade-in-up">
            <ConfirmDialog
                isOpen={!!confirm}
                message={confirm?.message}
                confirmLabel="Xóa phòng họp"
                onConfirm={() => { confirm?.onConfirm(); setConfirm(null); }}
                onCancel={() => setConfirm(null)}
            />

            {/* Chặn xóa phòng khi còn cuộc họp tương lai đã duyệt (EX2) */}
            {deleteImpactModal && createPortal(
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl border border-platinum-tint max-w-md w-full p-6 space-y-4 animate-fade-in-up">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-red-100 text-red-600">
                                <AlertCircle className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-midnight-indigo text-base">Không thể xóa phòng "{deleteImpactModal.room?.roomName}"</h3>
                                <p className="text-sm text-slate-blue mt-1 leading-relaxed">
                                    Phòng này còn {deleteImpactModal.blockingMeetings.length} cuộc họp đã được duyệt trong tương lai. Vui lòng đổi phòng hoặc hủy các cuộc họp dưới đây trước khi xóa.
                                </p>
                            </div>
                        </div>
                        <PaginatedCollection items={deleteImpactModal?.blockingMeetings} itemLabel="cuộc họp">
{(camaiPageItems, camaiStartIndex) => (
<div className="max-h-56 overflow-y-auto rounded-xl border border-platinum-tint divide-y divide-platinum-tint">
                            {camaiPageItems.map((camaiRecord, camaiIndex) => ((m) => (
                                <div key={m.id} className="p-3 text-xs">
                                    <p className="font-bold text-midnight-indigo">{m.title}</p>
                                    <p className="text-slate-blue mt-0.5">{meetingDateTimeRange(m.startTime, m.endTime)}</p>
                                </div>
                            ))(camaiRecord, camaiStartIndex + camaiIndex, (deleteImpactModal.blockingMeetings)))}
                        </div>
)}
</PaginatedCollection>
                        <div className="flex justify-end">
                            <button
                                onClick={() => setDeleteImpactModal(null)}
                                className="px-4 py-2 rounded-xl border border-platinum-tint text-sm font-semibold text-slate-blue hover:bg-cloud-mist transition-colors"
                            >
                                Đóng
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                    <span data-ui-text="badge" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-action-blue mb-2">
                        <DoorOpen className="w-3.5 h-3.5" />
                        Phòng
                    </span>
                    <h1 className="text-2xl font-bold text-midnight-indigo tracking-tight">Quản lý phòng</h1>
                    <p className="text-slate-blue text-sm mt-1">
                        Quản lý danh sách phòng, vị trí, sức chứa, trang thiết bị và trạng thái sử dụng.
                    </p>
                </div>
                <RefreshButton
                    onClick={() => Promise.all([fetchRoomsList(), fetchFilterOptions()])}
                    busy={loading}
                    before={!readOnly && (
                        <motion.button
                            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                            onClick={() => handleOpenModal('create')}
                            className="inline-flex items-center justify-center whitespace-nowrap px-4 py-2.5 bg-action-blue text-white hover:bg-glacier-blue rounded-xl text-sm font-semibold shadow-sm transition-all"
                        >
                            <Plus className="w-4 h-4 mr-2" /> Thêm phòng
                        </motion.button>
                    )}
                />
            </div>

            {/* Alerts */}
            {successMessage && (
                <div className="p-3.5 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 flex-shrink-0" /><span>{successMessage}</span>
                </div>
            )}
            {error && (
                <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" /><span>{error}</span>
                </div>
            )}

                <>
                    {/* Filters */}
                    <FilterBar variant="card" data-filter-grid className="room-management-filters grid gap-4">
                        <FilterField label="Tìm kiếm"><input
                            type="text"
                            placeholder="Tên, mã phòng, tòa nhà..." title="Tìm kiếm theo tên phòng, mã phòng, toà nhà"
                            value={search}
                            onChange={e => { setSearch(e.target.value); setPage(1); }}
                            className="px-4 py-2 flex-1 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                        /></FilterField>
                        <FilterField label="Loại phòng"><FilterMultiSelect counts={roomTypeCounts} value={roomTypeFilter} onChange={e => { setRoomTypeFilter(e.target.value); setPage(1); }}>
                            <option value="">Tất cả loại phòng</option>
                            {FILTERABLE_ROOM_TYPES.map(type => <option key={type} value={type}>{ROOM_TYPE_LABELS[type]}</option>)}
                        </FilterMultiSelect></FilterField>
                        <FilterField label="Vị trí"><FilterMultiSelect counts={roomLocationCounts} value={locationFilter} onChange={e => { setLocationFilter(e.target.value); setPage(1); }}>
                            <option value="">Tất cả vị trí</option>
                            {locationOptions.map(location => <option key={location.value} value={location.value}>{location.label}</option>)}
                        </FilterMultiSelect></FilterField>
                        <FilterField label="Trạng thái"><FilterMultiSelect counts={roomStatusCounts}
                            value={statusFilter}
                            onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
                            className="px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue text-slate-blue font-medium min-w-[160px]"
                        >
                            <option value="">Tất cả trạng thái</option>
                            <option value="available">Đang trống</option>
                            <option value="occupied">Đang họp</option>
                            <option value="reserved">Đã đặt trước</option>
                            <option value="maintenance">Bảo trì</option>
                            <option value="inactive">Ngừng hoạt động</option>
                        </FilterMultiSelect></FilterField>
                    </FilterBar>

                    {/* Table */}
                    <div className={`bg-white rounded-2xl border border-platinum-tint shadow-sm-1 overflow-hidden${refreshing ? ' camai-refreshing' : ''}`}>
                        {initialLoading ? (
                            <div className="flex flex-col items-center justify-center p-12 min-h-[240px]"><LoadingState compact label="Đang tải danh sách phòng..." /></div>
                        ) : roomsList.length === 0 ? (
                            <div className="flex flex-col items-center justify-center p-12 min-h-[240px] text-center">
                                <Home className="w-10 h-10 text-platinum-tint mb-2" />
                                <p className="text-sm font-bold text-midnight-indigo">Không tìm thấy phòng nào</p>
                                <p className="text-xs text-slate-blue mt-1">Thử thay đổi bộ lọc hoặc thêm phòng mới.</p>
                            </div>
                        ) : (
                            <div className="w-full">
                                <ResponsiveTable className="w-full text-left border-collapse">
<colgroup>
<col style={{ width: '23%' }} />
<col style={{ width: '12%' }} />
<col style={{ width: '19%' }} />
<col style={{ width: '10%' }} />
<col style={{ width: '10%' }} />
<col style={{ width: '13%' }} />
<col style={{ width: '13%' }} />
</colgroup>
                                    <thead>
                                        <tr className="border-b border-platinum-tint bg-cloud-mist/50">
                                            <th className="py-3 px-3 text-[11px] font-bold text-slate-blue uppercase tracking-wide whitespace-nowrap">Tên phòng</th>
                                            <th className="py-3 px-3 text-[11px] font-bold text-slate-blue uppercase tracking-wide whitespace-nowrap">Loại phòng</th>
                                            <th className="py-3 px-3 text-[11px] font-bold text-slate-blue uppercase tracking-wide whitespace-nowrap">Vị trí</th>
                                            <th className="py-3 px-3 text-[11px] font-bold text-slate-blue uppercase tracking-wide whitespace-nowrap">Sức chứa</th>
                                            <th className="py-3 px-3 text-[11px] font-bold text-slate-blue uppercase tracking-wide whitespace-nowrap">Thiết bị</th>
                                            <th className="py-3 px-3 text-[11px] font-bold text-slate-blue uppercase tracking-wide whitespace-nowrap">Trạng thái</th>
                                            <th className="py-3 px-3 text-[11px] font-bold text-slate-blue uppercase tracking-wide text-right whitespace-nowrap">Hành động</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {roomsList.map((room, idx) => {
                                            const status = getStatus(room);
                                            const sc = STATUS_CONFIG[status] || STATUS_CONFIG.available;
                                            return (
                                                <tr key={room.id || room.roomId || idx} className="border-b border-platinum-tint/40 hover:bg-cloud-mist/30 transition-colors">
                                                    {/* Tên phòng */}
                                                    <td className="py-3 px-3">
                                                        <div className="flex items-center gap-2">
                                                            <div className="p-1 bg-blue-50 rounded-lg shrink-0">
                                                                <Home className="w-3.5 h-3.5 text-action-blue" />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p data-ui-text="primary" className="text-xs font-bold text-midnight-indigo leading-tight break-words">{room.roomName}</p>
                                                                <div className="flex items-center gap-1 mt-0.5 whitespace-nowrap">
                                                                    {room.roomCode && (
                                                                        <span data-ui-text="code" className="text-[9px] font-mono font-bold text-slate-blue bg-cloud-mist px-1.5 py-0.5 rounded border border-platinum-tint shrink-0">
                                                                            {room.roomCode}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-3 text-xs text-slate-blue">
                                                        {ROOM_TYPE_LABELS[room.roomType] || room.roomType || '—'}
                                                    </td>
                                                    {/* Vị trí */}
                                                    <td className="py-3 px-3">
                                                        {(room.siteName || room.areaName) ? (
                                                            <div className="flex items-center flex-wrap gap-1.5 text-xs text-midnight-indigo">
                                                                <MapPin className="w-3.5 h-3.5 text-steel-gray shrink-0" />
                                                                <span className="font-semibold">{room.siteName || 'Chưa cung cấp'}</span>
                                                                {room.areaName && <span data-ui-text="secondary" className="text-steel-gray text-[11px]">({room.areaName})</span>}
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-steel-gray/50">—</span>
                                                        )}
                                                    </td>
                                                    {/* Sức chứa */}
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <span data-ui-text="primary" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-blue whitespace-nowrap">
                                                            <Users className="w-3.5 h-3.5 shrink-0" />
                                                            {room.capacity} người
                                                        </span>
                                                    </td>
                                                    {/* Trang thiết bị */}
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <div className="flex items-center gap-2 whitespace-nowrap">
                                                            <Video className={`w-3.5 h-3.5 shrink-0 ${room.hasCamera ? 'text-action-blue' : 'text-slate-300'}`} title={room.hasCamera ? "Có Camera" : "Không có Camera"} />
                                                            <Mic className={`w-3.5 h-3.5 shrink-0 ${room.hasMicrophone ? 'text-action-blue' : 'text-slate-300'}`} title={room.hasMicrophone ? "Có Microphone" : "Không có Microphone"} />
                                                            <Monitor className={`w-3.5 h-3.5 shrink-0 ${room.hasDisplay ? 'text-action-blue' : 'text-slate-300'}`} title={room.hasDisplay ? "Có Màn hình" : "Không có Màn hình"} />
                                                        </div>
                                                    </td>
                                                    {/* Trạng thái */}
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <span data-ui-text="badge" className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${sc.cls}`}>
                                                            {sc.label}
                                                        </span>
                                                    </td>
                                                    {/* Hành động */}
                                                    <td className="py-3 px-3 text-right whitespace-nowrap">
                                                        <div className="flex items-center justify-end gap-0.5 whitespace-nowrap">
                                                            <button
                                                                onClick={() => openRoomDetail(room)}
                                                                className="p-1 rounded-lg text-slate-blue hover:text-action-blue hover:bg-blue-50 transition-colors"
                                                                title="Xem chi tiết"
                                                            >
                                                                <Eye className="w-4 h-4" />
                                                            </button>
                                                            {!readOnly && (
                                                                <>
                                                                    <button
                                                                        onClick={() => handleOpenModal('edit', room)}
                                                                        className="p-1 rounded-lg text-slate-blue hover:text-action-blue hover:bg-blue-50 transition-colors"
                                                                        title="Chỉnh sửa"
                                                                    >
                                                                        <Edit2 className="w-4 h-4" />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleDelete(room)}
                                                                        disabled={checkingDeleteImpactId === (room.id || room.roomId)}
                                                                        className="p-1 rounded-lg text-slate-blue hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-40"
                                                                        title="Xóa phòng"
                                                                    >
                                                                        {checkingDeleteImpactId === (room.id || room.roomId)
                                                                            ? <Loader2 className="w-4 h-4 text-red-600 animate-spin" />
                                                                            : <Trash2 className="w-4 h-4" />}
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </ResponsiveTable>
                            </div>
                        )}

                        {/* Pagination */}
                        {<PaginationRegion legacyVisible={!loading && totalPages > 1}><PaginationFooter
                                currentPage={page}
                                totalPages={totalPages}
                                totalItems={totalItems}
                                pageSize={LIMIT}
                                onPageChange={setPage}
                                itemLabel={"phòng"}
                                loading={loading}
                             onPageSizeChange={size => { setPageLimit(size); setPage(1); }} /></PaginationRegion>}
                    </div>
                </>

            {/* Add/Edit Modal */}
            {isModalOpen && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4">
                    <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 max-w-lg w-full overflow-hidden animate-fade-in-up max-h-[90vh] flex flex-col">
                        <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between bg-cloud-mist/50 shrink-0">
                            <h3 className="font-bold text-midnight-indigo">
                                {modalMode === 'create' ? 'Thêm phòng họp mới' : `Cập nhật: ${selectedRoom?.roomName}`}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-slate-blue hover:text-midnight-indigo text-xl font-bold leading-none">&times;</button>
                        </div>

                        <form onSubmit={handleFormSubmit} className="p-6 space-y-4 overflow-y-auto">
                            {error && (
                                <div role="alert" data-ui-text="badge" className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4 shrink-0" />{error}
                                </div>
                            )}

                            {/* Mã phòng */}
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mã phòng họp <span className="text-red-500">*</span></label>
                                <input
                                    type="text" required minLength={3} maxLength={80}
                                    disabled={modalMode === 'edit'}
                                    value={formData.roomCode}
                                    onChange={e => setField('roomCode', sanitizeRoomCode(e.target.value))}
                                    placeholder="Ví dụ: A102, P-ONLINE"
                                    className={`w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm font-mono focus:outline-none focus:border-action-blue ${modalMode === 'edit' ? 'bg-cloud-mist/60 text-slate-blue cursor-not-allowed' : ''
                                        }`}
                                />
                                <p data-ui-text="secondary" className="text-[10px] text-slate-blue/70 mt-1">
                                    {modalMode === 'edit'
                                        ? 'Mã phòng không thể thay đổi sau khi tạo.'
                                        : 'Từ 3 đến 80 ký tự, gồm chữ A-Z, số và dấu gạch ngang (-). Không bắt buộc tiền tố RM-.'}
                                </p>
                            </div>

                            {/* Tên & loại phòng */}
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tên phòng họp <span className="text-red-500">*</span></label>
                                <input
                                    type="text" required
                                    value={formData.roomName}
                                    onChange={e => setField('roomName', e.target.value)}
                                    placeholder="Ví dụ: Phòng Apollo 101"
                                    className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Sức chứa <span className="text-red-500">*</span></label>
                                    <input
                                        type="number" required min="1"
                                        value={formData.capacity}
                                        onChange={e => setField('capacity', e.target.value)}
                                        placeholder="Số người"
                                        className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Loại phòng</label>
                                    <select
                                        value={formData.roomType}
                                        onChange={e => setField('roomType', e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue font-medium"
                                    >
                                        <option value="meeting_room">Phòng họp</option>
                                        <option value="training_room">Phòng đào tạo</option>
                                    </select>
                                </div>
                            </div>

                            {/* Vị trí */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Toà nhà / Cơ sở</label>
                                    <input
                                        type="text"
                                        value={formData.siteName}
                                        onChange={e => setField('siteName', e.target.value)}
                                        placeholder="Ví dụ: Toà A"
                                        className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Khu vực / Tầng</label>
                                    <input
                                        type="text"
                                        value={formData.areaName}
                                        onChange={e => setField('areaName', e.target.value)}
                                        placeholder="Ví dụ: Tầng 3"
                                        className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                                    />
                                </div>
                            </div>

                            {/* Trang thiết bị */}
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-2">Trang thiết bị</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { key: 'hasCamera', Icon: Video, label: 'Camera ghi hình' },
                                        { key: 'hasMicrophone', Icon: Mic, label: 'Microphone' },
                                        { key: 'hasDisplay', Icon: Monitor, label: 'Màn hình chiếu' },
                                        { key: 'allowRecording', Icon: Video, label: 'Cho phép ghi hình' }
                                    ].map(({ key, Icon, label }) => (
                                        <label
                                            key={key}
                                            className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${formData[key] ? 'border-action-blue bg-blue-50' : 'border-platinum-tint bg-white hover:bg-cloud-mist'
                                                }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={formData[key]}
                                                onChange={e => setField(key, e.target.checked)}
                                                className="w-3.5 h-3.5 accent-action-blue"
                                            />
                                            <Icon className={`w-3.5 h-3.5 ${formData[key] ? 'text-action-blue' : 'text-steel-gray'}`} />
                                            <span data-ui-text="label" className={`text-xs font-semibold ${formData[key] ? 'text-action-blue' : 'text-slate-blue'}`}>{label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* Mô tả */}
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mô tả</label>
                                <textarea
                                    value={formData.description}
                                    onChange={e => setField('description', e.target.value)}
                                    rows="2"
                                    placeholder="Thông tin thêm về phòng họp..."
                                    className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue resize-none"
                                />
                            </div>

                            <div className="flex justify-end gap-3 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2 border border-platinum-tint rounded-xl text-xs font-bold text-slate-blue bg-white hover:bg-cloud-mist"
                                >
                                    Hủy bỏ
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="px-4 py-2 bg-action-blue text-white rounded-xl text-xs font-bold hover:bg-glacier-blue disabled:opacity-60 transition-colors"
                                >
                                    {saving ? 'Đang lưu...' : modalMode === 'create' ? 'Tạo mới' : 'Lưu thay đổi'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* Room Detail Modal with backdrop blur */}
            {detailRoom && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4 animate-fade-in">
                    <div className="bg-white rounded-2xl border border-platinum-tint shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden animate-fade-in-up flex flex-col relative min-h-[300px]">
                        {/* Header */}
                        <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between bg-cloud-mist/50 shrink-0">
                            <div className="flex items-center gap-3">
                                <h3 className="font-bold text-midnight-indigo text-lg flex items-center gap-2">
                                    <DoorOpen className="w-5 h-5 text-action-blue" />
                                    {detailRoom.roomName}
                                </h3>
                                <span data-ui-text="badge" className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${detailStatus?.cls || ''}`}>
                                    {detailStatus?.label}
                                </span>
                            </div>
                            {/* <button onClick={() => setDetailRoom(null)} className="text-slate-blue hover:text-midnight-indigo">
                                <X className="w-5 h-5" />
                            </button> */}
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto flex-1 space-y-5 relative min-h-[200px]">
                            {loadingDetail && (
                                <div className="absolute inset-0 bg-white/70 backdrop-blur-xs flex items-center justify-center z-10 animate-fade-in">
                                    <LoadingState compact />
                                </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {/* Info Panel */}
                                <div className="bg-slate-50/50 rounded-2xl border border-platinum-tint p-5 space-y-3.5">
                                    <h4 className="text-xs font-extrabold text-midnight-indigo uppercase tracking-wider border-b border-platinum-tint pb-2">Thông tin phòng</h4>
                                    {[
                                        { label: 'Tên phòng', value: detailRoom.roomName },
                                        { label: 'Mã phòng họp', value: detailRoom.roomCode || 'Chưa cung cấp' },
                                        { label: 'Loại phòng', value: ROOM_TYPE_LABELS[detailRoom.roomType] || detailRoom.roomType },
                                        { label: 'Sức chứa tối đa', value: detailRoom.capacity ? `${detailRoom.capacity} người` : '—' },
                                        { label: 'Tòa nhà / Cơ sở', value: detailRoom.siteName || 'Chưa cung cấp' },
                                        { label: 'Tầng / Khu vực', value: detailRoom.areaName || 'Chưa cung cấp' },
                                        { label: 'Vị trí chi tiết', value: detailRoom.locationDescription || 'Chưa cung cấp' },
                                        canReadDetail && { label: 'Trạng thái hành chính', value: ADMIN_STATUS_LABELS[detailRoom.administrativeStatus] || detailRoom.administrativeStatus || '—' }
                                    ].filter(Boolean).map(({ label, value }) => (
                                        <div key={label} className="flex justify-between text-xs">
                                            <span className="font-bold text-slate-blue uppercase">{label}</span>
                                            <span className="font-semibold text-midnight-indigo">{value}</span>
                                        </div>
                                    ))}
                                </div>

                                {/* Equipment Panel */}
                                <div className="bg-slate-50/50 rounded-2xl border border-platinum-tint p-5 space-y-4">
                                    <h4 className="text-xs font-extrabold text-midnight-indigo uppercase tracking-wider border-b border-platinum-tint pb-2">Trang thiết bị khả dụng</h4>
                                    <div className="grid grid-cols-1 gap-3">
                                        {[
                                            { key: 'hasCamera', Icon: Video, label: 'Cảm biến Camera ghi hình' },
                                            { key: 'hasMicrophone', Icon: Mic, label: 'Hệ thống Microphone họp trực tuyến' },
                                            { key: 'hasDisplay', Icon: Monitor, label: 'Màn hình chiếu/TV hiển thị' },
                                            { key: 'allowRecording', Icon: Video, label: 'Cho phép ghi hình cuộc họp' },
                                        ].map(({ key, Icon, label }) => {
                                            const active = detailRoom[key];
                                            return (
                                                <div key={key} className={`flex items-center gap-3 p-3 rounded-xl border text-xs transition-colors ${active ? 'border-action-blue bg-blue-50/50' : 'border-platinum-tint bg-white opacity-60'}`}>
                                                    <Icon className={`w-4 h-4 ${active ? 'text-action-blue' : 'text-steel-gray opacity-50'}`} />
                                                    <div>
                                                        <p className="font-bold text-midnight-indigo leading-tight">{label}</p>
                                                        <p data-ui-text="secondary" className="text-[10px] text-slate-blue mt-0.5">{active ? 'Tích hợp sẵn' : 'Không hỗ trợ'}</p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* Upcoming Meetings Panel */}
                            {canReadDetail && <div className="bg-slate-50/50 rounded-2xl border border-platinum-tint p-5 space-y-3.5">
                                <h4 className="text-xs font-extrabold text-midnight-indigo uppercase tracking-wider border-b border-platinum-tint pb-2 flex items-center gap-2">
                                    <Calendar className="w-3.5 h-3.5 text-action-blue" />
                                    Lịch họp sắp tới
                                </h4>

                                {detailRoom.occupancyStatus?.currentBooking && (
                                    <div className="flex items-start justify-between gap-3 p-3 rounded-xl border border-emerald-200 bg-emerald-50/60">
                                        <div className="min-w-0">
                                            <p data-ui-text="label" className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide mb-0.5">Đang diễn ra</p>
                                            <p data-ui-text="primary" className="font-bold text-midnight-indigo text-xs truncate">{detailRoom.occupancyStatus.currentBooking.title || 'Cuộc họp'}</p>
                                            <p data-ui-text="secondary" className="text-[11px] text-slate-blue mt-0.5">
                                                {detailRoom.occupancyStatus.currentBooking.hostName && <>Chủ trì: {detailRoom.occupancyStatus.currentBooking.hostName} · </>}
                                                {meetingDateTimeRange(detailRoom.occupancyStatus.currentBooking.reservedStartTime, detailRoom.occupancyStatus.currentBooking.reservedEndTime)}
                                            </p>
                                        </div>
                                        <span data-ui-text="badge" className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${MEETING_STATUS_CONFIG.in_progress.cls}`}>
                                            {MEETING_STATUS_CONFIG.in_progress.label}
                                        </span>
                                    </div>
                                )}

                                {detailRoom.upcomingBookings && detailRoom.upcomingBookings.length > 0 ? (
                                    <PaginatedCollection items={detailRoom?.upcomingBookings} itemLabel="cuộc họp">
{(camaiPageItems, camaiStartIndex) => (
<div className="space-y-2">
                                        {camaiPageItems.map((camaiRecord, camaiIndex) => ((booking) => (
                                            <div key={booking.bookingId || booking.meetingId} className="flex items-start justify-between gap-3 p-3 rounded-xl border border-platinum-tint bg-white">
                                                <div className="min-w-0">
                                                    <p data-ui-text="primary" className="font-bold text-midnight-indigo text-xs truncate">{booking.title || 'Cuộc họp'}</p>
                                                    <p data-ui-text="secondary" className="text-[11px] text-slate-blue mt-0.5">
                                                        {booking.hostName && <>Chủ trì: {booking.hostName} · </>}
                                                        {meetingDateTimeRange(booking.reservedStartTime, booking.reservedEndTime)}
                                                    </p>
                                                </div>
                                                <span data-ui-text="badge" className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${MEETING_STATUS_CONFIG.scheduled.cls}`}>
                                                    {MEETING_STATUS_CONFIG.scheduled.label}
                                                </span>
                                            </div>
                                        ))(camaiRecord, camaiStartIndex + camaiIndex, (detailRoom.upcomingBookings)))}
                                    </div>
)}
</PaginatedCollection>
                                ) : (
                                    !detailRoom.occupancyStatus?.currentBooking && (
                                        <p className="text-xs text-slate-blue text-center py-4">Chưa có lịch họp nào sắp tới cho phòng này.</p>
                                    )
                                )}
                            </div>}
                        </div>

                        {/* Footer */}
                        <div className="px-6 py-4 border-t border-platinum-tint bg-cloud-mist/30 flex items-center justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-2">
                                {readOnly ? null : detailRoom.administrativeStatus && detailRoom.administrativeStatus !== 'available' ? (
                                    <button
                                        onClick={() => handleSetAdministrativeStatus('available')}
                                        disabled={savingAdminStatus}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-platinum-tint rounded-xl text-xs font-bold text-slate-blue bg-white hover:bg-cloud-mist disabled:opacity-50 transition-colors"
                                    >
                                        <Wrench className="w-3.5 h-3.5" /> Gỡ trạng thái đặc biệt
                                    </button>
                                ) : (
                                    <>
                                        <button
                                            onClick={() => handleSetAdministrativeStatus('maintenance')}
                                            disabled={savingAdminStatus}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-amber-200 rounded-xl text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                                        >
                                            <Wrench className="w-3.5 h-3.5" /> Đặt bảo trì
                                        </button>
                                        <button
                                            onClick={() => handleSetAdministrativeStatus('inactive')}
                                            disabled={savingAdminStatus}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-gray-600 bg-gray-50 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                                        >
                                            Ngừng hoạt động
                                        </button>
                                    </>
                                )}
                            </div>
                            <button
                                onClick={() => setDetailRoom(null)}
                                className="px-4 py-2 bg-action-blue hover:bg-glacier-blue text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
                            >
                                Đóng
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default RoomManagement;
