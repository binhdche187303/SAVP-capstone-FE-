import { totalOf, useFacetCounts } from '../../hooks/useFilterCounts';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import FilterBar from '../../components/common/FilterBar';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import ReportActions from '../../components/common/ReportActions';
import { AlertTriangle, Car, CheckCircle, Edit3, Eye, Filter, Plus, ShieldAlert, Trash2, X, Loader2, RefreshCw, PauseCircle, PlayCircle } from 'lucide-react';
import React, { useState, useEffect, useCallback } from 'react';

import { createPortal } from 'react-dom';

import {
    getVehicleControlList,
    createVehicleControl,
    updateVehicleControl,
    deleteVehicleControl,
    resyncVehicleControl
} from '../../service/sysAdminServices';
import { HGV_SYNC, HGV_RESYNCABLE, resyncTitle } from '../../utils/hgvisionSync';
import { motion, AnimatePresence } from 'framer-motion';
import useRefreshState from '../../hooks/useRefreshState';
import useRowSelection from '../../hooks/useRowSelection';
import runBulk from '../../utils/runBulk';
import { BulkActionBar, BulkButton, BulkConfirmModal, RowCheckbox, SelectAllCheckbox, bulkResultMessage } from '../../components/common/BulkSelection';

// Loại phương tiện (tùy chọn) — khớp CONTROL_LIST_VEHICLE_TYPES ở BE. Chỉ để mô tả/lọc,
// KHÔNG dùng để kiểm tra định dạng biển số.
const VEHICLE_TYPE_OPTIONS = [
    { value: 'car', label: 'Ô tô' },
    { value: 'motorbike', label: 'Xe máy' },
    { value: 'truck', label: 'Xe tải' },
    { value: 'bus', label: 'Xe buýt' },
    { value: 'other', label: 'Khác' },
];
const getVehicleTypeLabel = (value) =>
    VEHICLE_TYPE_OPTIONS.find((o) => o.value === value)?.label || 'Không xác định';

// Bản sao quy tắc BE (capstone-be/src/modules/anpr/utils/plate-format.ts) để báo lỗi sớm:
// ký tự cho phép trên giá trị gốc; sau chuẩn hóa dài 5–10, ≥1 chữ cái, ≥4 chữ số.
const PLATE_ALLOWED_CHARS = /^[A-Za-z0-9 .-]+$/;
const validatePlate = (raw) => {
    const value = raw.trim();
    if (!value) return 'Biển số xe không được để trống';
    if (value.length > 20) return 'Biển số xe không được vượt quá 20 ký tự';
    if (!PLATE_ALLOWED_CHARS.test(value)) {
        return 'Biển số chỉ được chứa chữ, số, dấu cách, dấu gạch ngang (-) hoặc dấu chấm (.)';
    }
    const plate = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const digits = plate.replace(/[^0-9]/g, '').length;
    if (plate.length < 5 || plate.length > 10 || !/[A-Z]/.test(plate) || digits < 4) {
        return 'Biển số không đúng định dạng (ví dụ: 30F-256.58)';
    }
    return '';
};

// BE ValidationPipe trả message dạng mảng — lấy thông báo đầu tiên.
const getErrorMessage = (res, fallback) => {
    const msg = res?.message;
    return (Array.isArray(msg) ? msg[0] : msg) || fallback;
};

const VehicleControlList = () => {
    const [vehicles, setVehicles] = useState([]);
    const [loading, setLoading] = useState(true);
    const { initialLoading, refreshing } = useRefreshState(loading);
    const [actionLoading, setActionLoading] = useState(false);
    // Chọn nhiều biển số để vô hiệu / kích hoạt / xóa cùng lúc.
    const [bulk, setBulk] = useState(null);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [bulkProgress, setBulkProgress] = useState(0);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);

    // Filters
    const [filters, setFilters] = useState({
        page: 1,
        limit: 10,
        plate: '',
        list_type: '',
        vehicle_type: '',
        active: ''
    });
    const [meta, setMeta] = useState(null);

    // Modal state
    const [modal, setModal] = useState({ open: false, type: 'create', data: null });
    const [deleteModal, setDeleteModal] = useState({ open: false, id: null, plate: '' });

    // Form state
    const [formData, setFormData] = useState({
        plate_raw: '',
        list_type: 'blocklist',
        vehicle_type: '',
        reason: '',
        active: true
    });
    const [formErrors, setFormErrors] = useState({});

    const fetchVehicles = useCallback(async (currentFilters = filters) => {
        setLoading(true);
        setError(null);
        try {
            // Remove empty strings from filters to prevent validation errors on backend
            const cleanFilters = Object.entries(currentFilters).reduce((acc, [key, value]) => {
                if (value !== '') {
                    acc[key] = value;
                }
                return acc;
            }, {});
            
            const res = await getVehicleControlList(cleanFilters);
            if (res?.success) {
                setVehicles(res.data || []);
                setMeta(res.meta);
            } else {
                setError(res?.message || 'Không thể tải danh sách phương tiện.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi tải dữ liệu.');
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        fetchVehicles(filters);
    }, [filters, fetchVehicles]);

    const selection = useRowSelection(vehicles, { resetKey: filters });

    useEffect(() => {
        if (successMessage || error) {
            const timer = setTimeout(() => {
                setSuccessMessage(null);
                setError(null);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [successMessage, error]);

    // Số đếm cạnh lựa chọn của từng ô lọc (mỗi ô đếm theo các bộ lọc khác).
    const countTotal = useCallback(
        (f) => getVehicleControlList(Object.fromEntries(Object.entries({ ...f, page: 1, limit: 1 }).filter(([, v]) => v !== '' && v != null))).then(totalOf),
        [],
    );
    const list_typeCounts = useFacetCounts(filters, 'list_type', ['blocklist', 'watchlist'], countTotal);
    const vehicle_typeCounts = useFacetCounts(filters, 'vehicle_type', VEHICLE_TYPE_OPTIONS.map((o) => o.value), countTotal);
    const activeCounts = useFacetCounts(filters, 'active', ['true', 'false'], countTotal);

    const handleFilterChange = (key, value) => {
        // [FIX] Object literal { ...prev, [key]: value, page: 1 } — khi key='page' (đổi
        // trang), 'page: 1' viết SAU '[key]: value' trong CÙNG object literal nên đè mất
        // giá trị page vừa set (JS: key trùng trong 1 literal, giá trị SAU CÙNG thắng) →
        // bấm "Sau"/số trang nào cũng bị kéo về trang 1. Chỉ ép page=1 khi đổi filter KHÁC
        // page — đổi chính page thì giữ nguyên giá trị mới. Mirror fix đã áp dụng ở
        // SecurityAlerts.jsx.
        setFilters(prev => ({ ...prev, [key]: value, ...(key !== 'page' ? { page: 1 } : {}) }));
    };

    const openCreateModal = () => {
        setFormData({
            plate_raw: '',
            list_type: 'blocklist',
            vehicle_type: '',
            reason: '',
            active: true
        });
        setFormErrors({});
        setModal({ open: true, type: 'create', data: null });
    };

    const openEditModal = (item) => {
        setFormData({
            plate_raw: item.plate_raw || item.plate_number || '', // Fallback to plate_number if raw is missing
            list_type: item.list_type || 'blocklist',
            vehicle_type: item.vehicle_type || '',
            reason: item.reason || '',
            active: item.active !== false
        });
        setFormErrors({});
        setModal({ open: true, type: 'edit', data: item });
    };

    const validateForm = () => {
        const errors = {};
        // Biển số chỉ nhập khi tạo (không sửa được) — bản ghi cũ sai định dạng vẫn sửa được lý do/trạng thái.
        if (modal.type === 'create') {
            const plateError = validatePlate(formData.plate_raw);
            if (plateError) errors.plate_raw = plateError;
        }

        if (formData.reason && formData.reason.length > 255) {
            errors.reason = 'Lý do không được vượt quá 255 ký tự';
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!validateForm()) return;

        setActionLoading(true);
        try {
            const payload = { ...formData, plate_raw: formData.plate_raw.trim() };
            if (!payload.vehicle_type) delete payload.vehicle_type;

            let res;
            if (modal.type === 'create') {
                res = await createVehicleControl(payload);
            } else {
                res = await updateVehicleControl(modal.data.id, {
                    reason: payload.reason,
                    active: payload.active,
                    vehicle_type: formData.vehicle_type || null
                }); // BE PATCH chỉ cho sửa reason, active, vehicle_type
            }

            if (res?.success) {
                setSuccessMessage(modal.type === 'create' ? 'Thêm biển số thành công!' : 'Cập nhật biển số thành công!');
                setModal({ open: false, type: 'create', data: null });
                fetchVehicles();
            } else {
                setError(getErrorMessage(res, 'Có lỗi xảy ra khi lưu.'));
            }
        } catch (err) {
            setError(getErrorMessage(err, 'Lỗi hệ thống.'));
        } finally {
            setActionLoading(false);
        }
    };

    const handleResync = async (vehicle) => {
        setActionLoading(true);
        try {
            const res = await resyncVehicleControl(vehicle.id);
            const status = res?.data?.hgvision_sync_status;
            if (res?.success && status === 'synced') {
                setSuccessMessage(`Đã đồng bộ biển ${vehicle.plate_number} sang HGVision.`);
            } else if (res?.success) {
                setError(res?.data?.hgvision_sync_error || HGV_SYNC[status]?.text || 'Chưa đồng bộ được sang HGVision.');
            } else {
                setError(getErrorMessage(res, 'Không đồng bộ được sang HGVision.'));
            }
            fetchVehicles();
        } catch (err) {
            setError(getErrorMessage(err, 'Lỗi kết nối khi đồng bộ.'));
        } finally {
            setActionLoading(false);
        }
    };

    const bulkTargets = (kind) => selection.selectedRows.filter(v => kind === 'disable' ? v.active : kind === 'enable' ? !v.active : true);
    const runBulkAction = async () => {
        const { kind, items } = bulk;
        setBulkBusy(true);
        setBulkProgress(0);
        const result = await runBulk(items, v => kind === 'delete'
            ? deleteVehicleControl(v.id)
            : updateVehicleControl(v.id, { active: kind === 'enable' }), { onProgress: setBulkProgress });
        const verb = kind === 'delete' ? 'xóa' : kind === 'enable' ? 'kích hoạt' : 'vô hiệu';
        const msg = bulkResultMessage(verb, items.length, result, v => v.plate_number);
        if (msg.type === 'success') setSuccessMessage(msg.text); else setError(msg.text);
        setBulkBusy(false);
        setBulk(null);
        selection.keepOnly(result.failed.map(f => f.item.id));
        fetchVehicles();
    };

    const handleDelete = async () => {
        setActionLoading(true);
        try {
            const res = await deleteVehicleControl(deleteModal.id);
            if (res?.success) {
                setSuccessMessage('Đã xóa biển số thành công!');
                setDeleteModal({ open: false, id: null, plate: '' });
                fetchVehicles();
            } else {
                setError(res?.message || 'Không thể xóa biển số.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi xóa.');
        } finally {
            setActionLoading(false);
            setDeleteModal({ open: false, id: null, plate: '' });
        }
    };

    const getListTypeDisplay = (type) => {
        switch (type) {
            case 'blocklist': return { label: 'Danh sách đen', color: 'bg-red-100 text-red-700 border-red-200' };
            case 'watchlist': return { label: 'Theo dõi', color: 'bg-orange-100 text-orange-700 border-orange-200' };
            default: return { label: 'Khác', color: 'bg-gray-100 text-gray-700 border-gray-200' };
        }
    };

    const formatDate = (isoString) => {
        if (!isoString) return 'N/A';
        return new Date(isoString).toLocaleString('vi-VN', {
            hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
        });
    };

    return (
        <div data-page-surface="wide" className="space-y-6 max-w-7xl mx-auto pb-10">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <span data-ui-text="badge" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-action-blue mb-2">
                        <Car className="w-3.5 h-3.5" />
                        Phương tiện
                    </span>
                    <h1 className="text-2xl font-extrabold text-midnight-indigo tracking-tight">Biển số Theo dõi</h1>
                    <p className="text-slate-blue text-sm mt-1">Quản lý danh sách chặn và phương tiện cần giám sát tự động (ANPR).</p>
                </div>

                <ReportActions className="max-sm:!self-start">
                    <button
                        onClick={openCreateModal}
                        className="inline-flex h-9 items-center justify-center px-4 bg-action-blue text-white rounded-xl text-xs font-bold shadow-sm hover:bg-blue-700 transition-colors duration-200"
                    >
                        <Plus className="w-4 h-4 mr-1.5" />
                        Thêm biển số
                    </button>
                    <RefreshButton
                        onClick={() => fetchVehicles()}
                        title="Làm mới dữ liệu"
                        busy={loading}
                    />
                </ReportActions>
            </div>

            {/* Messages */}
            <AnimatePresence>
                {successMessage && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="p-4 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                        <span className="font-semibold">{successMessage}</span>
                    </motion.div>
                )}
                {error && (
                    <motion.div role="alert" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                        <span className="font-semibold">{error}</span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Filters */}
            <FilterBar variant="card" className="bg-white p-4 rounded-2xl border border-platinum-tint shadow-sm-1">
                <div className="flex items-center gap-2 mb-4 text-sm font-bold text-midnight-indigo">
                    <Filter className="w-4 h-4 text-slate-blue" />
                    Bộ lọc tìm kiếm
                </div>
                <div data-filter-grid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="camai-filter-field space-y-1.5">
                        <label className="text-xs font-bold text-slate-blue uppercase tracking-wider">Tìm biển số</label>
                        <input aria-label="Tìm biển số"
                            type="text"
                            placeholder="Nhập biển số..."
                            value={filters.plate}
                            onChange={(e) => handleFilterChange('plate', e.target.value)}
                            className="w-full p-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all"
                        />
                    </div>
                    <div className="camai-filter-field space-y-1.5">
                        <label className="text-xs font-bold text-slate-blue uppercase tracking-wider">Phân loại</label>
                        <FilterMultiSelect aria-label="Phân loại" singleSelect counts={list_typeCounts}
                            value={filters.list_type}
                            onChange={(e) => handleFilterChange('list_type', e.target.value)}
                            className="w-full p-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all"
                        >
                            <option value="">Tất cả phân loại</option>
                            <option value="blocklist">Danh sách đen</option>
                            <option value="watchlist">Danh sách theo dõi</option>
                        </FilterMultiSelect>
                    </div>

                    <div className="camai-filter-field space-y-1.5">
                        <label className="text-xs font-bold text-slate-blue uppercase tracking-wider">Loại xe</label>
                        <FilterMultiSelect aria-label="Loại xe" counts={vehicle_typeCounts}
                            value={filters.vehicle_type}
                            onChange={(e) => handleFilterChange('vehicle_type', e.target.value)}
                            className="w-full p-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all"
                        >
                            <option value="">Tất cả loại xe</option>
                            {VEHICLE_TYPE_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                        </FilterMultiSelect>
                    </div>

                    <div className="camai-filter-field space-y-1.5">
                        <label className="text-xs font-bold text-slate-blue uppercase tracking-wider">Trạng thái</label>
                        <FilterMultiSelect aria-label="Trạng thái" singleSelect counts={activeCounts}
                            value={filters.active}
                            onChange={(e) => handleFilterChange('active', e.target.value)}
                            className="w-full p-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all"
                        >
                            <option value="">Tất cả trạng thái</option>
                            <option value="true">Đang hoạt động</option>
                            <option value="false">Vô hiệu hóa</option>
                        </FilterMultiSelect>
                    </div>
                </div>
            </FilterBar>

            {/* Table */}
            <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm-1 overflow-hidden">
                <BulkActionBar selection={selection} noun="biển số">
                    {bulkTargets('disable').length > 0 && <BulkButton icon={PauseCircle} onClick={() => setBulk({ kind: 'disable', items: bulkTargets('disable') })}>Vô hiệu ({bulkTargets('disable').length})</BulkButton>}
                    {bulkTargets('enable').length > 0 && <BulkButton icon={PlayCircle} onClick={() => setBulk({ kind: 'enable', items: bulkTargets('enable') })}>Kích hoạt ({bulkTargets('enable').length})</BulkButton>}
                    <BulkButton icon={Trash2} danger onClick={() => setBulk({ kind: 'delete', items: selection.selectedRows })}>Xóa ({selection.selectedCount})</BulkButton>
                </BulkActionBar>
                <div className="overflow-x-auto">
                    <ResponsiveTable className="w-full text-left text-sm">
<colgroup>
<col style={{ width: '44px' }} />
<col style={{ width: '14%' }} />
<col style={{ width: '15%' }} />
<col style={{ width: '12%' }} />
<col style={{ width: '12%' }} />
<col style={{ width: '21%' }} />
<col style={{ width: '13%' }} />
<col style={{ width: '13%' }} />
</colgroup>
                        <thead className="bg-cloud-mist/50 border-b border-platinum-tint">
                            <tr>
                                <th className="pl-4 pr-0 py-4"><SelectAllCheckbox selection={selection} label="Chọn tất cả biển số trên trang" /></th>
                                <th className="px-6 py-4 font-extrabold text-xs text-slate-blue uppercase tracking-wider text-center">Biển số (Gốc)</th>
                                <th className="px-6 py-4 font-extrabold text-xs text-slate-blue uppercase tracking-wider text-center">Biển số (Chuẩn hóa)</th>
                                <th className="px-6 py-4 font-extrabold text-xs text-slate-blue uppercase tracking-wider text-center">Phân loại</th>
                                <th className="px-6 py-4 font-extrabold text-xs text-slate-blue uppercase tracking-wider text-center">Loại xe</th>
                                <th className="px-6 py-4 font-extrabold text-xs text-slate-blue uppercase tracking-wider text-left">Lý do</th>
                                <th className="px-6 py-4 font-extrabold text-xs text-slate-blue uppercase tracking-wider text-center">Trạng thái</th>
                                <th className="px-6 py-4 font-extrabold text-xs text-slate-blue uppercase tracking-wider text-right">Hành động</th>
                            </tr>
                        </thead>
                        <tbody className={`divide-y divide-platinum-tint${refreshing ? ' camai-refreshing' : ''}`}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, idx) => (
                                    <tr key={idx} className="animate-pulse">
                                        <td className="pl-4 pr-0 py-4" />
                                        <td className="px-6 py-4 text-center flex justify-center"><div className="h-4 bg-gray-200 rounded w-24"></div></td>
                                        <td className="px-6 py-4 text-center flex justify-center"><div className="h-4 bg-gray-200 rounded w-24"></div></td>
                                        <td className="px-6 py-4 text-center flex justify-center"><div className="h-4 bg-gray-200 rounded w-20"></div></td>
                                        <td className="px-6 py-4 text-center flex justify-center"><div className="h-4 bg-gray-200 rounded w-16"></div></td>
                                        <td className="px-6 py-4 text-left"><div className="h-4 bg-gray-200 rounded w-48"></div></td>
                                        <td className="px-6 py-4 text-center flex justify-center"><div className="h-4 bg-gray-200 rounded w-20"></div></td>
                                        <td className="px-6 py-4 text-right"><div className="h-4 bg-gray-200 rounded w-16 ml-auto"></div></td>
                                    </tr>
                                ))
                            ) : vehicles.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="px-6 py-12 text-center">
                                        <div className="flex flex-col items-center justify-center">
                                            <div className="w-12 h-12 bg-cloud-mist rounded-full flex items-center justify-center mb-3">
                                                <Car className="w-6 h-6 text-slate-blue" />
                                            </div>
                                            <p className="text-sm font-bold text-midnight-indigo">Không có dữ liệu</p>
                                            <p className="text-xs text-slate-blue mt-1">Chưa có biển số nào hoặc không tìm thấy kết quả phù hợp.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                vehicles.map((vehicle) => {
                                    const listType = getListTypeDisplay(vehicle.list_type);
                                    return (
                                        <tr key={vehicle.id} className={`transition-colors ${selection.isSelected(vehicle) ? 'bg-blue-50/60' : 'hover:bg-cloud-mist/30'}`}>
                                            <td className="pl-4 pr-0 py-4" data-label="Chọn"><RowCheckbox selection={selection} row={vehicle} label={`Chọn biển số ${vehicle.plate_number}`} /></td>
                                            <td className="px-6 py-4 font-mono font-medium text-slate-blue text-center">
                                                {vehicle.plate_raw || '-'}
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <div className="font-extrabold font-mono tracking-wider text-midnight-indigo text-base">{vehicle.plate_number}</div>
                                                <div data-ui-text="primary" className="text-[11px] text-slate-blue mt-0.5">Cập nhật: {formatDate(vehicle.updated_at)}</div>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <span data-ui-text="badge" className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${listType.color}`}>
                                                    {listType.label}
                                                </span>
                                            </td>
                                            <td className={`px-6 py-4 text-center text-xs ${vehicle.vehicle_type ? 'font-semibold text-midnight-indigo' : 'text-slate-400'}`}>
                                                {getVehicleTypeLabel(vehicle.vehicle_type)}
                                            </td>
                                            <td className="px-6 py-4 text-xs text-slate-blue max-w-xs truncate text-left" title={vehicle.reason}>
                                                {vehicle.reason || '-'}
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <div className="flex justify-center">
                                                    {vehicle.active ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-extrabold text-emerald-700 bg-emerald-50 border-emerald-200">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                            Hoạt động
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-extrabold text-red-700 bg-red-50 border-red-200">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                                            Vô hiệu
                                                        </span>
                                                    )}
                                                </div>
                                                {HGV_SYNC[vehicle.hgvision_sync_status] && (
                                                    <div
                                                        className={`mt-1 text-[11px] font-semibold ${HGV_SYNC[vehicle.hgvision_sync_status].cls}`}
                                                        title={vehicle.hgvision_sync_error || ''}
                                                    >
                                                        {HGV_SYNC[vehicle.hgvision_sync_status].text}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    {HGV_RESYNCABLE.includes(vehicle.hgvision_sync_status) && (
                                                        <button onClick={() => handleResync(vehicle)} disabled={actionLoading} className="p-1.5 text-slate-blue hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors disabled:opacity-50" title={resyncTitle(vehicle.hgvision_sync_status)}>
                                                            <RefreshCw className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    <button onClick={() => openEditModal(vehicle)} className="p-1.5 text-slate-blue hover:text-action-blue hover:bg-blue-50 rounded-lg transition-colors" title="Sửa">
                                                        <Edit3 className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => setDeleteModal({ open: true, id: vehicle.id, plate: vehicle.plate_number })} className="p-1.5 text-slate-blue hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Xóa">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </ResponsiveTable>
                </div>

                {/* Pagination */}
                {meta && <PaginationRegion legacyVisible={meta && meta.total > 0}><PaginationFooter
                        currentPage={meta.page}
                        totalPages={meta.totalPages}
                        totalItems={meta.total}
                        pageSize={filters.limit}
                        onPageChange={(p) => handleFilterChange('page', p)}
                        itemLabel={"bản ghi"}
                        loading={loading}
                     onPageSizeChange={size => { setFilters(previous => ({ ...previous, limit: size, page: 1 })); }} /></PaginationRegion>}
            </div>

            {/* Modal Add/Edit */}
            {modal.open && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-fade-in-up">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden border border-platinum-tint flex flex-col max-h-[90vh]"
                    >
                        <div className="px-6 py-4 border-b border-platinum-tint bg-cloud-mist/30 flex justify-between items-center shrink-0">
                            <h3 className="font-bold text-midnight-indigo flex items-center text-lg">
                                {modal.type === 'create' ? 'Thêm Biển số Mới' : 'Cập nhật Biển số'}
                            </h3>
                            <button onClick={() => setModal({ open: false, type: 'create', data: null })} className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto">
                            <form id="vehicle-form" onSubmit={handleSave} className="space-y-5">
                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1.5">Biển số xe (Thô) <span className="text-red-500">*</span></label>
                                    <input aria-label="Biển số xe (Thô)"
                                        type="text"
                                        placeholder="Nhập biển số xe (VD: 29A-12345)..."
                                        value={formData.plate_raw}
                                        maxLength={20}
                                        onChange={(e) => setFormData({ ...formData, plate_raw: e.target.value })}
                                        disabled={modal.type === 'edit'} // BE spec doesn't allow editing plate_raw in PATCH
                                        className={`w-full px-4 py-2.5 bg-slate-50 border font-mono rounded-xl text-sm focus:outline-none transition-colors disabled:opacity-60 disabled:bg-gray-100 ${formErrors.plate_raw ? '!border-red-500' : 'border-platinum-tint focus:border-action-blue focus:bg-white'}`}
                                    />
                                    {formErrors.plate_raw && <p data-ui-text="secondary" className="text-xs text-red-500 font-medium mt-1.5">{formErrors.plate_raw}</p>}
                                    {modal.type === 'edit' && <p data-ui-text="secondary" className="text-[11px] text-slate-400 mt-1">Không thể thay đổi biển số xe sau khi tạo.</p>}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1.5">Phân loại <span className="text-red-500">*</span></label>
                                    <select aria-label="Phân loại"
                                        value={formData.list_type}
                                        onChange={(e) => setFormData({ ...formData, list_type: e.target.value })}
                                        disabled={modal.type === 'edit'} // BE spec PATCH only updates reason & active
                                        className="w-full px-4 py-2.5 bg-slate-50 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue focus:bg-white transition-colors disabled:opacity-60 disabled:bg-gray-100"
                                    >
                                        <option value="blocklist">Danh sách đen</option>
                                        <option value="watchlist">Danh sách theo dõi</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1.5">Loại phương tiện</label>
                                    <select aria-label="Loại phương tiện"
                                        value={formData.vehicle_type}
                                        onChange={(e) => setFormData({ ...formData, vehicle_type: e.target.value })}
                                        className="w-full px-4 py-2.5 bg-slate-50 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue focus:bg-white transition-colors"
                                    >
                                        <option value="">Không xác định</option>
                                        {VEHICLE_TYPE_OPTIONS.map((o) => (
                                            <option key={o.value} value={o.value}>{o.label}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-blue uppercase mb-1.5">Lý do / Ghi chú</label>
                                    <textarea
                                        rows={3}
                                        placeholder="Nhập lý do theo dõi..."
                                        value={formData.reason}
                                        onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                                        className={`w-full px-4 py-2.5 bg-slate-50 border rounded-xl text-sm focus:outline-none focus:bg-white transition-colors resize-none ${formErrors.reason ? '!border-red-500' : 'border-platinum-tint focus:border-action-blue'}`}
                                    />
                                    {formErrors.reason && <p data-ui-text="secondary" className="text-xs text-red-500 font-medium mt-1.5">{formErrors.reason}</p>}
                                </div>

                                <div className="flex items-center gap-3 p-4 bg-cloud-mist/50 border border-platinum-tint rounded-xl">
                                    <div className="flex-1">
                                        <h4 className="text-sm font-bold text-midnight-indigo">Trạng thái hoạt động</h4>
                                        <p className="text-xs text-slate-blue mt-0.5">Kích hoạt theo dõi ngay lập tức</p>
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={formData.active}
                                        onClick={() => setFormData({ ...formData, active: !formData.active })}
                                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-300 ${formData.active ? 'bg-action-blue' : 'bg-slate-300'}`}
                                    >
                                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-300 ${formData.active ? 'translate-x-6' : 'translate-x-1'}`} />
                                    </button>
                                </div>
                            </form>
                        </div>

                        <div className="px-6 py-4 border-t border-platinum-tint bg-cloud-mist/30 flex justify-end gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={() => setModal({ open: false, type: 'create', data: null })}
                                className="px-5 py-2.5 text-sm font-bold text-slate-500 hover:text-midnight-indigo bg-white border border-platinum-tint hover:bg-slate-50 rounded-xl transition-all"
                            >
                                Hủy bỏ
                            </button>
                            <button
                                type="submit"
                                form="vehicle-form"
                                disabled={actionLoading}
                                className="px-5 py-2.5 text-sm font-bold text-white bg-action-blue hover:bg-blue-700 rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-w-[120px]"
                            >
                                {actionLoading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : 'Lưu lại'}
                            </button>
                        </div>
                    </motion.div>
                </div>,
                document.body
            )}

            <BulkConfirmModal open={!!bulk} busy={bulkBusy} progress={bulkProgress} danger={bulk?.kind === 'delete'}
                title={bulk ? `${bulk.kind === 'delete' ? 'Xóa' : bulk.kind === 'enable' ? 'Kích hoạt' : 'Vô hiệu'} ${bulk.items.length} biển số` : ''}
                note={bulk?.kind === 'delete' ? 'Các biển số sau sẽ bị xóa khỏi danh sách kiểm soát (không hoàn tác được):' : 'Áp dụng cho các biển số sau:'}
                items={bulk?.items || []} itemLabel={v => v.plate_number}
                onConfirm={runBulkAction} onClose={() => setBulk(null)} />

            {/* Modal Confirm Delete */}
            {deleteModal.open && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-fade-in-up">
                    <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-platinum-tint">
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                <AlertTriangle className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-bold text-midnight-indigo mb-2">Xác nhận xóa biển số</h3>
                            <p className="text-sm text-slate-blue mb-6">
                                Bạn có chắc chắn muốn xóa biển số <strong className="text-midnight-indigo font-mono">{deleteModal.plate}</strong> không? Hành động này không thể hoàn tác.
                            </p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setDeleteModal({ open: false, id: null, plate: '' })}
                                    className="flex-1 px-5 py-2.5 text-sm font-bold text-slate-500 hover:text-midnight-indigo bg-slate-50 hover:bg-slate-100 rounded-xl transition-all"
                                >
                                    Hủy bỏ
                                </button>
                                <button
                                    onClick={handleDelete}
                                    disabled={actionLoading}
                                    className="flex-1 px-5 py-2.5 text-sm font-bold text-white bg-red-500 hover:bg-red-600 rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {actionLoading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : 'Xóa ngay'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default VehicleControlList;
