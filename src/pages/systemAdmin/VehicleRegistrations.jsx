import LoadingState from '../../components/common/LoadingState';
import { totalOf, useFacetCounts } from '../../hooks/useFilterCounts';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import './VehicleRegistrations.css';
import StatisticGrid from '../../components/common/StatisticGrid';
import StatisticCard, { statisticTone } from '../../components/common/StatisticCard';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import DateInput from '../../components/common/DateInput';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import { AlertTriangle, Briefcase, Car, Check, CheckCircle2, Filter, Mail, Phone, Search, User, Users, X, XCircle, ChevronDown, RefreshCw, ScanSearch, Plus, Pencil, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import { FaBicycle, FaCar, FaMotorcycle } from 'react-icons/fa';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';

import {
    getAdminVehicleRegistrations,
    getPendingVehicleApprovals,
    bulkReviewVehicles,
    reviewVehicleRegistration,
    reviewVehicleChange,
    updateVehicleEditWindow,
    emergencyVehicleChange,
    emergencyVehicleDelete,
    getUserById,
    resyncVehicleRegistration,
    resyncAllVehicleRegistrations,
    reconcileHgvisionPlates,
} from '../../service/sysAdminServices';
import { HGV_SYNC, HGV_RESYNCABLE, resyncTitle } from '../../utils/hgvisionSync';
import { getVehicleEditWindow } from '../../service/anprService';
import { hasPermission } from '../../utils/permissionUtils';
import toast from '../../utils/toast';


import SimpleModal from '../../components/common/SimpleModal';
import VehicleRegistrationForm from '../../components/anpr/VehicleRegistrationForm';
import UserAvatar from '../../components/common/UserAvatar';

// ─── helpers ───────────────────────────────────────────────────────────────

const VEHICLE_META = {
    car:       { label: 'Ô tô',   Icon: FaCar,        colorCls: 'text-blue-700 bg-blue-50 border-blue-200',          plateCls: 'bg-white border-blue-600 text-blue-900' },
    motorbike: { label: 'Xe máy', Icon: FaMotorcycle, colorCls: 'text-amber-700 bg-amber-50 border-amber-200',       plateCls: 'bg-yellow-50 border-yellow-500 text-yellow-900' },
    bicycle:   { label: 'Xe đạp', Icon: FaBicycle,    colorCls: 'text-emerald-700 bg-emerald-50 border-emerald-200', plateCls: 'bg-white border-slate-400 text-slate-800' },
};

const STATUS_META = {
    active:   { label: 'Hoạt động', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200', dot: 'bg-emerald-500' },
    disabled: { label: 'Vô hiệu',   cls: 'text-red-700 bg-red-50 border-red-200',             dot: 'bg-red-500' },
    inactive: { label: 'Không hoạt động', cls: 'text-slate-700 bg-slate-50 border-slate-200', dot: 'bg-slate-400' },
    pending:  { label: 'Chờ duyệt', cls: 'text-amber-700 bg-amber-50 border-amber-200', dot: 'bg-amber-500' },
    rejected: { label: 'Từ chối', cls: 'text-red-700 bg-red-50 border-red-200', dot: 'bg-red-500' },
};

// DB lưu chữ thường (car/motorbike); 'motorcycle' là tên khác của xe máy.
const getVehicleMeta  = (type)   => VEHICLE_META[String(type || '').toLowerCase() === 'motorcycle' ? 'motorbike' : String(type || '').toLowerCase()] || { label: 'Khác', Icon: FaCar, colorCls: 'text-slate-700 bg-slate-50 border-slate-200', plateCls: 'bg-white border-slate-400 text-slate-800' };
const getStatusMeta   = (status) => STATUS_META[(status || '').toLowerCase()] || { label: status, cls: 'text-slate-600 bg-slate-50 border-slate-200', dot: 'bg-slate-400' };

const normaliseOwner = (owner) => {
    if (!owner) return null;
    return {
        ...owner,
        fullName:     owner.fullName     || owner.full_name     || owner.user?.fullName     || owner.user?.full_name || '',
        email:        owner.email        || owner.user?.email   || '',
        phoneNumber:  owner.phoneNumber  || owner.phone_number  || owner.phone || owner.user?.phoneNumber || '',
        department:   owner.department?.departmentName || owner.department || owner.departmentName || owner.department_name || owner.user?.department || '',
        employeeCode: owner.employeeCode || owner.employee_code || owner.user?.employeeCode || '',
        // Ảnh đại diện lấy thẳng từ API danh sách xe (trước đây tra trong 1.000 user tải sẵn → thiếu ảnh).
        avatarUrl:    owner.avatarUrl    || owner.avatar_url    || owner.user?.avatarUrl || null,
    };
};

const formatDateTime = (iso) => {
    if (!iso) return { date: '—', time: '' };
    const d = new Date(iso);
    return {
        date: d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        time: d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };
};
const toLocalInput = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const formatYmdVi = (ymd) => {
    if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
};
const formatChangeDetails = (r) => {
    if (r.kind === 'register') return r.note ? `Ghi chú: ${r.note}` : '';
    if (r.action !== 'update') return '';
    const parts = [];
    if (r.proposed_plate_raw && r.proposed_plate_raw !== r.current_plate_raw) {
        parts.push(`Biển số: ${r.current_plate_raw || '—'} → ${r.proposed_plate_raw}`);
    }
    if (r.proposed_vehicle_type) {
        const curLabel = r.current_vehicle_type ? getVehicleMeta(r.current_vehicle_type).label : null;
        const nextLabel = getVehicleMeta(r.proposed_vehicle_type).label;
        parts.push(curLabel && curLabel !== nextLabel ? `Loại xe: ${curLabel} → ${nextLabel}` : `Loại xe → ${nextLabel}`);
    }
    if (r.proposed_note !== null && r.proposed_note !== undefined) {
        parts.push(`Ghi chú: ${r.current_note || '(trống)'} → ${r.proposed_note || '(trống)'}`);
    }
    return parts.join(' · ');
};

// ─── stat card ─────────────────────────────────────────────────────────────

const StatCard = ({ icon, label, value, colorCls, loading, onClick, selected, hint, title }) => (
    <StatisticCard icon={icon} label={label} value={value} tone={statisticTone(colorCls)} loading={loading}
        onClick={onClick} selected={selected} helper={hint} title={title} />
);

// ─── main component ─────────────────────────────────────────────────────────

const VehicleRegistrations = () => {
    const [registrations, setRegistrations] = useState([]);
    const [loading, setLoading]             = useState(true);
    const [error, setError]                 = useState(null);
    const [meta, setMeta]                   = useState(null);

    const [filters, setFilters] = useState({ page: 1, limit: 10, search: '', status: '', vehicleType: '' });
    const [searchInput, setSearchInput] = useState('');
    // Ô Tìm kiếm đã tìm theo tên/email chủ xe → thẻ "Số chủ xe" chỉ đưa con trỏ vào ô này
    // (không mở thêm ô lọc riêng, bộ lọc giữ cố định 3 ô).
    const searchInputRef = useRef(null);

    // Debounce ô tìm kiếm để tránh bắn hàng chục request mỗi lần gõ phím.
    useEffect(() => {
        if (searchInput === filters.search) return undefined;
        const timer = setTimeout(() => {
            setFilters(prev => (prev.search === searchInput ? prev : { ...prev, search: searchInput, page: 1 }));
        }, 250);
        return () => clearTimeout(timer);
    }, [searchInput, filters.search]);

    // owner modal
    const [selectedOwner,      setSelectedOwner]      = useState(null);
    const [ownerDetail,        setOwnerDetail]        = useState(null);
    const [ownerDetailLoading, setOwnerDetailLoading] = useState(false);
    const [isOwnerModalOpen,   setIsOwnerModalOpen]   = useState(false);

    const [syncingId, setSyncingId] = useState(null);
    const [bulkSyncing, setBulkSyncing] = useState(false);
    const [reconciling, setReconciling] = useState(false);
    // Cùng quyền với BE (anpr.vehicle.admin_register) — không có quyền thì ẩn nút.
    const [isRegisterOpen, setIsRegisterOpen] = useState(false);
    const canSync = hasPermission('anpr.vehicle.admin_register');

    const canDelete = hasPermission('anpr.vehicle.admin_delete');
    const showActions = canSync || canDelete;
    const [action, setAction] = useState(null);
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState('');
    const [actionReason, setActionReason] = useState('');
    const [approvals, setApprovals] = useState({ registrations: [], changes: [] });
    const [editWindow, setEditWindow] = useState({ enabled: false, starts_at: '', ends_at: '' });
    const [windowSaving, setWindowSaving] = useState(false);
    const [approvalBusy, setApprovalBusy] = useState(false);
    const [bulkReviewItems, setBulkReviewItems] = useState(null);
    const [approvalLoadError, setApprovalLoadError] = useState('');
    const [rejectItem, setRejectItem] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    // Chọn nhiều xe (trên trang đang xem) để tạm dừng / kích hoạt lại / xóa cùng lúc.
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const [bulkAction, setBulkAction] = useState(null);
    const [bulkReason, setBulkReason] = useState('');
    const [bulkBusy, setBulkBusy] = useState(false);
    const [bulkProgress, setBulkProgress] = useState(0);

    const reloadApprovals = useCallback(async () => {
        try {
            const res = await getPendingVehicleApprovals();
            setApprovals(res?.data || { registrations: [], changes: [] });
            setApprovalLoadError('');
        } catch (err) { setApprovalLoadError('Không tải được yêu cầu xe. Vui lòng thử lại.'); }
    }, []);
    useEffect(() => {
        if (!canSync) return;
        reloadApprovals();
        getVehicleEditWindow().then(res => {
            const w = res?.data;
            if (w) setEditWindow({ enabled: !!w.enabled, starts_at: toLocalInput(w.starts_at).slice(0, 10), ends_at: toLocalInput(w.ends_at).slice(0, 10) });
        }).catch(() => setApprovalLoadError('Không tải được cấu hình thời gian sửa xe.'));
    }, [canSync, reloadApprovals]);

    const approveSingle = async (item) => {
        if (approvalBusy) return;
        setApprovalBusy(true);
        try {
            const payload = { decision: 'approved' };
            if (item.kind === 'register') await reviewVehicleRegistration(item.id, payload);
            else await reviewVehicleChange(item.id, payload);
            toast.success('Đã duyệt yêu cầu thành công.');
            setBulkReviewItems(prev => {
                if (!prev) return null;
                const next = prev.filter(r => !(r.kind === item.kind && r.id === item.id));
                return next.length ? next : null;
            });
            await Promise.all([reloadApprovals(), fetchRegistrations(filters, true)]);
        } catch (err) {
            if (!err?.error) toast.error(err?.message || 'Không duyệt được yêu cầu.');
        } finally {
            setApprovalBusy(false);
        }
    };

    const submitReject = async () => {
        const comment = rejectReason.trim();
        if (!comment) { toast.error('Cần ghi lý do từ chối'); return; }
        setApprovalBusy(true);
        try {
            const payload = { decision: 'rejected', comment };
            if (rejectItem.kind === 'register') await reviewVehicleRegistration(rejectItem.id, payload);
            else await reviewVehicleChange(rejectItem.id, payload);
            toast.success('Đã từ chối và gửi lý do cho người đăng ký');
            const rejectedTarget = rejectItem;
            setRejectItem(null);
            setRejectReason('');
            setBulkReviewItems(prev => {
                if (!prev) return null;
                const next = prev.filter(r => !(r.kind === rejectedTarget.kind && r.id === rejectedTarget.id));
                return next.length ? next : null;
            });
            await Promise.all([reloadApprovals(), fetchRegistrations(filters, true)]);
        } catch {
            // request.js đã hiển thị lỗi
        } finally {
            setApprovalBusy(false);
        }
    };

    const reviewAll = async () => {
        const ids = (bulkReviewItems || []).map(r => r.id);
        if (!ids.length) return;
        setApprovalBusy(true);
        try {
            const results = [];
            for (let i = 0; i < ids.length; i += 100) {
                const res = await bulkReviewVehicles({ ids: ids.slice(i, i + 100), decision: 'approved' });
                results.push(...(res?.data || []));
            }
            const failed = results.filter(r => !r.success);
            if (failed.length) {
                const detail = failed.slice(0, 2).map(f => f.message).filter(Boolean).join('; ');
                toast.error(`${failed.length} yêu cầu chưa duyệt được${detail ? `: ${detail}` : '.'}`);
            } else {
                toast.success('Đã duyệt tất cả yêu cầu.');
            }
            setBulkReviewItems(null);
            await Promise.all([reloadApprovals(), fetchRegistrations(filters, true)]);
        } catch (err) { if (!err?.error) toast.error(err?.message || 'Không duyệt được hàng loạt.'); }
        finally { setApprovalBusy(false); }
    };

    const saveWindow = async () => {
        if (windowSaving) return;
        const enabled = Boolean(editWindow.starts_at && editWindow.ends_at);
        if (Boolean(editWindow.starts_at) !== Boolean(editWindow.ends_at) || (enabled && new Date(editWindow.starts_at) > new Date(editWindow.ends_at))) {
            toast.error('Chọn khoảng thời gian bắt đầu và kết thúc hợp lệ.');
            return;
        }
        setWindowSaving(true);
        try {
            const res = await updateVehicleEditWindow({
                enabled,
                starts_at: editWindow.starts_at ? new Date(`${editWindow.starts_at}T00:00:00`).toISOString() : undefined,
                ends_at: editWindow.ends_at ? new Date(`${editWindow.ends_at}T23:59:59.999`).toISOString() : undefined,
            });
            const w = res?.data;
            setEditWindow({
                enabled: w ? !!w.enabled : enabled,
                starts_at: w?.starts_at ? toLocalInput(w.starts_at).slice(0, 10) : (enabled ? editWindow.starts_at : ''),
                ends_at: w?.ends_at ? toLocalInput(w.ends_at).slice(0, 10) : (enabled ? editWindow.ends_at : ''),
            });
            toast.success(enabled ? 'Đã mở lịch sửa và gửi thông báo.' : 'Đã tắt lịch sửa.');
        } catch (err) {
            if (!err?.error) toast.error(err?.message || 'Không lưu được thời gian sửa.');
        } finally {
            setWindowSaving(false);
        }
    };

    const disableWindow = async () => {
        if (windowSaving) return;
        setWindowSaving(true);
        try {
            await updateVehicleEditWindow({ enabled: false });
            setEditWindow({ enabled: false, starts_at: '', ends_at: '' });
            toast.success('Đã tắt lịch sửa thông tin xe.');
        } catch (err) {
            if (!err?.error) toast.error(err?.message || 'Không tắt được lịch sửa.');
        } finally {
            setWindowSaving(false);
        }
    };

    function openAction(kind, registration) {
        const status = registration.status === 'active' ? 'disabled' : 'active';
        setAction({ kind, registration, status });
        setDraft({
            plate_raw: registration.plate_raw || registration.plate_number || '',
            vehicle_type: String(registration.vehicle_type || '').toLowerCase() === 'motorcycle'
                ? 'motorbike' : String(registration.vehicle_type || '').toLowerCase(),
            note: registration.note || '',
        });
        setActionError('');
        setActionReason('');
    }

    // ── data fetch ──────────────────────────────────────────────────────────

    const fetchRegistrations = useCallback(async (currentFilters = filters, silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        try {
            const res = await getAdminVehicleRegistrations(currentFilters);
            if (res?.success) {
                const lastPage = Math.max(1, Number(res.meta?.totalPages) || 1);
                if (res.meta?.totalPages != null && currentFilters.page > lastPage) {
                    setFilters(previous => previous === currentFilters
                        ? { ...previous, page: lastPage }
                        : previous);
                    return;
                }
                setRegistrations(res.data || []);
                setMeta(res.meta);
            } else {
                setError(res?.message || 'Không thể tải lịch sử đăng ký xe.');
            }
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi tải dữ liệu.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, [filters]);

    useEffect(() => { fetchRegistrations(filters); }, [filters, fetchRegistrations]);

    // Đổi bộ lọc/trang ⇒ bỏ chọn; tải lại (polling) ⇒ chỉ giữ các xe còn trên trang.
    useEffect(() => { setSelectedIds(new Set()); }, [filters]);
    useEffect(() => {
        setSelectedIds(prev => {
            if (!prev.size) return prev;
            const present = new Set(registrations.map(r => r.id));
            const next = new Set([...prev].filter(id => present.has(id)));
            return next.size === prev.size ? prev : next;
        });
    }, [registrations]);

    const isSelectable = (reg) => !['pending', 'rejected'].includes((reg.status || '').toLowerCase());
    const selectableRegs = registrations.filter(isSelectable);
    const selectedRegs = registrations.filter(r => selectedIds.has(r.id));
    const allSelected = selectableRegs.length > 0 && selectableRegs.every(r => selectedIds.has(r.id));
    const toggleSelect = (id) => setSelectedIds(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    const toggleSelectAll = () => setSelectedIds(allSelected ? new Set() : new Set(selectableRegs.map(r => r.id)));
    const showSelect = showActions && selectableRegs.length > 0;

    // Xe áp dụng được cho từng thao tác hàng loạt.
    const bulkTargets = (kind, regs = selectedRegs) => regs.filter(r => kind === 'pause'
        ? (r.status || '').toLowerCase() === 'active'
        : kind === 'resume' ? (r.status || '').toLowerCase() !== 'active' : true);

    const openBulk = (kind) => {
        setBulkReason('');
        setBulkProgress(0);
        setBulkAction({ kind, items: bulkTargets(kind) });
    };

    async function submitBulk(event) {
        event.preventDefault();
        if (bulkBusy || !bulkAction) return;
        const reason = bulkReason.trim();
        if (!reason) return;
        const { kind, items } = bulkAction;
        setBulkBusy(true);
        setBulkProgress(0);
        const failed = [];
        let done = 0;
        const queue = [...items];
        const worker = async () => {
            while (queue.length) {
                const reg = queue.shift();
                try {
                    const result = kind === 'delete'
                        ? await emergencyVehicleDelete(reg.id, { action: 'delete', reason })
                        : await emergencyVehicleChange(reg.id, { action: 'status', reason, new_status: kind === 'pause' ? 'disabled' : 'active' });
                    if (result?.success === false) throw new Error(result.message);
                } catch (err) {
                    failed.push({ reg, message: err?.message });
                }
                done += 1;
                setBulkProgress(done);
            }
        };
        await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker));
        const verb = kind === 'delete' ? 'xóa' : kind === 'pause' ? 'tạm dừng' : 'kích hoạt lại';
        const ok = items.length - failed.length;
        if (failed.length) {
            const detail = failed.slice(0, 2).map(f => `${f.reg.plate_raw || f.reg.plate_number}: ${f.message || 'lỗi'}`).join('; ');
            toast.warning(`Đã ${verb} ${ok}/${items.length} xe. ${failed.length} xe lỗi — ${detail}`);
        } else {
            toast.success(`Đã ${verb} ${ok} xe.`);
        }
        setBulkBusy(false);
        setBulkAction(null);
        setSelectedIds(new Set(failed.map(f => f.reg.id)));
        await Promise.all([
            fetchRegistrations(filters, true),
            ...(canSync ? [reloadApprovals()] : []),
        ]);
    }

    async function submitAction(event) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setActionError('');
        const { kind, registration, status } = action;
        try {
            const data = {
                action: kind === 'edit' ? 'update' : kind === 'delete' ? 'delete' : 'status',
                reason: actionReason,
                ...(kind === 'edit' ? { ...draft, plate_raw: draft.plate_raw.trim() } : {}),
                ...(kind === 'status' ? { new_status: status } : {}),
            };
            const result = kind === 'delete'
                ? await emergencyVehicleDelete(registration.id, data)
                : await emergencyVehicleChange(registration.id, data);
            if (result?.success === false) throw new Error(result.message);
            toast.success(
                kind === 'delete'
                    ? 'Đã xóa phương tiện.'
                    : kind === 'status'
                        ? (status === 'active' ? 'Đã kích hoạt lại phương tiện.' : 'Đã tạm dừng phương tiện.')
                        : 'Đã cập nhật thông tin phương tiện.',
            );
            setAction(null);
            await Promise.all([
                fetchRegistrations(filters, true),
                ...(canSync ? [reloadApprovals()] : []),
            ]);
        } catch (err) {
            setActionError(err?.message || 'Không thể cập nhật đăng ký phương tiện.');
        } finally {
            setSaving(false);
        }
    }

    const actionTitle = action?.kind === 'edit' ? 'Sửa đăng ký phương tiện'
        : action?.kind === 'delete' ? 'Xóa đăng ký phương tiện'
            : action?.status === 'active' ? 'Kích hoạt lại phương tiện' : 'Tạm dừng phương tiện';


    // Đẩy hàng loạt xe chưa đồng bộ (đăng ký trước khi có tính năng / lỗi / lúc cờ ghi tắt).
    const handleResyncAll = async () => {
        setBulkSyncing(true);
        try {
            const res = await resyncAllVehicleRegistrations();
            const d = res?.data;
            if (!res?.success) {
                setError(res?.message || 'Không đồng bộ được sang hệ thống nhận diện.');
            } else if (!d?.enabled) {
                toast.info('Hệ thống chưa dùng hệ thống nhận diện (CAMERA_PROVIDER khác hgvision).');
            } else if (d.total === 0) {
                toast.success('Mọi xe đăng ký đều đã đồng bộ hệ thống nhận diện.');
            } else {
                const parts = [`Đã đồng bộ ${d.synced}/${d.total} xe sang hệ thống nhận diện`];
                if (d.failed) parts.push(`${d.failed} lỗi`);
                if (d.pending) parts.push(`${d.pending} chưa ghi (cờ ghi đang tắt)`);
                if (d.remaining) parts.push(`còn ${d.remaining} xe — bấm lại để đẩy tiếp`);
                (d.failed || d.pending ? toast.warning : toast.success)(parts.join(', ') + '.');
            }
            fetchRegistrations(filters, true);
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi đồng bộ.');
        } finally {
            setBulkSyncing(false);
        }
    };

    // Đối soát ngay SAVP ↔ hệ thống nhận diện (job tự chạy định kỳ; nút này để khỏi chờ).
    const handleReconcile = async () => {
        setReconciling(true);
        try {
            const res = await reconcileHgvisionPlates();
            const d = res?.data;
            if (!res?.success) {
                setError(res?.message || 'Không đối soát được với hệ thống nhận diện.');
            } else if (!d?.enabled) {
                toast.info('Hệ thống chưa dùng hệ thống nhận diện (CAMERA_PROVIDER khác hgvision).');
            } else if (d.busy) {
                toast.info('Đang đối soát, vui lòng chờ chút rồi thử lại.');
            } else if (d.aborted) {
                toast.warning(d.aborted);
            } else {
                const parts = [];
                if (d.restored) parts.push(`khôi phục ${d.restored} biển bị xoá`);
                if (d.removed) parts.push(`xoá ${d.removed} biển thừa`);
                if (d.pushed) parts.push(`đẩy lại ${d.pushed} xe`);
                if (d.mismatched) parts.push(`${d.mismatched} biển lệch với hệ thống nhận diện`);
                if (d.missing) parts.push(`${d.missing} biển bị xoá chưa khôi phục (cờ ghi đang tắt)`);
                if (d.failed) parts.push(`${d.failed} lỗi`);
                if (!parts.length) toast.success(`Đã đối soát ${d.checked} biển — khớp với hệ thống nhận diện.`);
                else (d.mismatched || d.missing || d.failed ? toast.warning : toast.success)(`Đối soát xong: ${parts.join(', ')}.`);
            }
            fetchRegistrations(filters, true);
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi đối soát.');
        } finally {
            setReconciling(false);
        }
    };

    const handleResync = async (reg) => {
        setSyncingId(reg.id);
        try {
            const res = await resyncVehicleRegistration(reg.id);
            const status = res?.data?.hgvision_sync_status;
            if (!res?.success) {
                setError(res?.message || 'Không đồng bộ được sang hệ thống nhận diện.');
            } else if (status !== 'synced') {
                setError(res?.data?.hgvision_sync_error || HGV_SYNC[status]?.text || 'Chưa đồng bộ được sang hệ thống nhận diện.');
            }
            fetchRegistrations(filters, true);
        } catch (err) {
            setError(err?.message || 'Lỗi kết nối khi đồng bộ.');
        } finally {
            setSyncingId(null);
        }
    };

    // silent polling every 60s
    useEffect(() => {
        const id = setInterval(() => {
            fetchRegistrations(filters, true);
            if (canSync) reloadApprovals();
        }, 60000);
        return () => clearInterval(id);
    }, [fetchRegistrations, filters, canSync, reloadApprovals]);

    // ── derived stats ───────────────────────────────────────────────────────

    // BE trả meta.summary đếm trên TOÀN BỘ kết quả lọc (không chỉ trang đang xem; bỏ qua lọc trạng
    // thái để 2 thẻ trạng thái luôn đủ số). BE cũ chưa có summary → tạm đếm trên trang hiện tại.
    // Chỉ lần tải ĐẦU (chưa có dữ liệu) mới hiện khung chờ. Các lần sau (bấm thẻ, lọc, đổi trang)
    // giữ nguyên số liệu & các dòng cũ, chỉ làm mờ bảng → trang không co giãn / nhảy cuộn.
    const initialLoading = loading && !meta;
    const refreshing     = loading && !!meta;
    const summary       = meta?.summary;
    const totalCount    = summary?.total ?? meta?.total ?? registrations.length;
    const activeCount   = summary?.active ?? registrations.filter(r => (r.status || '').toLowerCase() === 'active').length;
    const disabledCount = summary?.disabled ?? registrations.filter(r => (r.status || '').toLowerCase() === 'disabled').length;
    const uniqueOwners  = summary?.owners ?? new Set(registrations.map(r => r.owner?.userId || r.owner?.user_id || r.owner?.id).filter(Boolean)).size;
    const pageOnlyHint  = summary ? undefined : 'Trong trang hiện tại';

    // ── owner modal ─────────────────────────────────────────────────────────

    const handleOwnerClick = async (owner) => {
        const base = normaliseOwner(owner);
        if (!base) return;
        setSelectedOwner(base);
        setOwnerDetail(null);
        setIsOwnerModalOpen(true);
        const userId = owner.userId || owner.user_id || owner.id;
        if (userId) {
            setOwnerDetailLoading(true);
            try {
                const res = await getUserById(userId);
                if (res?.success && res.data) setOwnerDetail(res.data);
            } catch (_) {}
            finally { setOwnerDetailLoading(false); }
        }
    };

    const closeOwnerModal = () => { setIsOwnerModalOpen(false); setSelectedOwner(null); setOwnerDetail(null); };

    // [FIX] Object literal { ...prev, [key]: value, page: 1 } — khi key='page' (đổi
    // trang), 'page: 1' viết SAU '[key]: value' trong CÙNG object literal nên đè mất
    // giá trị page vừa set (JS: key trùng trong 1 literal, giá trị SAU CÙNG thắng) →
    // bấm "Sau"/số trang nào cũng bị kéo về trang 1. Chỉ ép page=1 khi đổi filter KHÁC
    // page — đổi chính page thì giữ nguyên giá trị mới. Mirror fix đã áp dụng ở
    // SecurityAlerts.jsx.
    // Số đếm cạnh lựa chọn của từng ô lọc (mỗi ô đếm theo các bộ lọc khác).
    const countTotal = useCallback(
        (f) => getAdminVehicleRegistrations(Object.fromEntries(Object.entries({ ...f, page: 1, limit: 1 }).filter(([, v]) => v !== '' && v != null))).then(totalOf),
        [],
    );
    const statusCounts = useFacetCounts(filters, 'status', ['active', 'disabled', 'inactive', 'pending', 'rejected'], countTotal);
    const vehicleTypeCounts = useFacetCounts(filters, 'vehicleType', ['car', 'motorbike'], countTotal);

    const handleFilterChange = (key, value) => setFilters(prev => ({ ...prev, [key]: value, ...(key !== 'page' ? { page: 1 } : {}) }));

    // ── render ──────────────────────────────────────────────────────────────

    return (
        <div data-page-surface="wide" className="vehicle-registrations-page space-y-6 max-w-7xl mx-auto pb-10">

            {/* ── Header ── */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 mb-2">
                        <span data-ui-text="badge" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700">
                            <Car className="w-3.5 h-3.5" /> Kiểm soát Phương tiện
                        </span>
                    </div>
                    <h1 className="text-2xl font-extrabold text-midnight-indigo tracking-tight">Lịch sử Đăng ký Xe</h1>
                    <p className="text-slate-blue text-sm mt-1">Toàn bộ phương tiện đã đăng ký — tra cứu theo chủ xe, biển số hoặc loại xe.</p>
                </div>
                {/* Gộp các nút thao tác vào cùng hàng với nút làm mới (prop `before`); dòng "Lần cuối làm mới" nằm dưới cả nhóm. */}
                <RefreshButton
                    onClick={() => { fetchRegistrations(); if (canSync) reloadApprovals(); }}
                    title="Làm mới dữ liệu"
                    busy={loading}
                    before={canSync ? (
                        <>
                            <button type="button" onClick={() => setIsRegisterOpen(true)}
                                className="inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-2 px-3 sm:px-4 rounded-xl bg-action-blue text-white text-sm font-bold hover:bg-glacier-blue transition-colors">
                                <Plus className="w-4 h-4" /> Đăng ký phương tiện
                            </button>
                            <button
                                type="button"
                                onClick={handleResyncAll}
                                disabled={bulkSyncing}
                                className="inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-2 px-3 sm:px-4 rounded-xl border border-platinum-tint bg-white text-sm font-bold text-midnight-indigo hover:bg-cloud-mist/40 transition-colors disabled:opacity-50"
                                title="Đẩy các xe chưa đồng bộ sang hệ thống nhận diện (Bình thường, chủ xe theo tài khoản)"
                            >
                                <RefreshCw className={`w-4 h-4 ${bulkSyncing ? 'animate-spin' : ''}`} />
                                Đồng bộ nhận diện
                            </button>
                            <button
                                type="button"
                                onClick={handleReconcile}
                                disabled={reconciling}
                                className="inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-2 px-3 sm:px-4 rounded-xl border border-platinum-tint bg-white text-sm font-bold text-midnight-indigo hover:bg-cloud-mist/40 transition-colors disabled:opacity-50"
                                title="So danh sách biển với hệ thống nhận diện: khôi phục biển bị xoá, báo biển lệch, xoá biển thừa (tự chạy mỗi 15 phút)"
                            >
                                <ScanSearch className={`w-4 h-4 ${reconciling ? 'animate-pulse' : ''}`} />
                                Đối soát ngay
                            </button>
                        </>
                    ) : undefined}
                />
            </div>

            {/* ── Stat cards ── */}
            <StatisticGrid columns={4} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={Car} label="Tổng phương tiện" value={totalCount}
                    colorCls="bg-indigo-50 text-indigo-600" loading={initialLoading}
                    selected={!filters.status && !filters.search && !filters.vehicleType}
                    onClick={() => { setSearchInput(''); setFilters(prev => ({ ...prev, page: 1, search: '', status: '', vehicleType: '' })); }} />
                <StatCard icon={CheckCircle2} label="Đang hoạt động" value={activeCount}
                    colorCls="bg-emerald-50 text-emerald-600" loading={initialLoading}
                    selected={filters.status === 'active'} hint={pageOnlyHint}
                    onClick={() => handleFilterChange('status', filters.status === 'active' ? '' : 'active')} />
                <StatCard icon={XCircle} label="Vô hiệu" value={disabledCount}
                    colorCls="bg-red-50 text-red-500" loading={initialLoading}
                    selected={filters.status === 'disabled'} hint={pageOnlyHint}
                    onClick={() => handleFilterChange('status', filters.status === 'disabled' ? '' : 'disabled')} />
                <StatCard icon={Users} label="Số chủ xe" value={uniqueOwners}
                    colorCls="bg-blue-50 text-action-blue" loading={initialLoading}
                    hint={pageOnlyHint} title="Tìm xe theo tên hoặc email chủ xe"
                    onClick={() => searchInputRef.current?.focus()} />
            </StatisticGrid>
            <div role="group" aria-label="Khác" className="flex flex-wrap items-center gap-2 rounded-2xl border border-platinum-tint bg-white px-4 py-3 text-xs shadow-sm">
                <span className="font-bold uppercase text-slate-blue">Khác:</span>
                <button type="button" aria-pressed={filters.status === 'pending'} onClick={() => handleFilterChange('status', filters.status === 'pending' ? '' : 'pending')} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-semibold text-amber-800 ${filters.status === 'pending' ? 'border-action-blue ring-1 ring-action-blue' : 'border-amber-200'}`}><span className="h-2 w-2 rounded-full bg-amber-500" />Chờ duyệt <span className="rounded-full bg-amber-50 px-1.5">{statusCounts?.pending ?? 0}</span></button>
                <button type="button" aria-pressed={filters.status === 'rejected'} onClick={() => handleFilterChange('status', filters.status === 'rejected' ? '' : 'rejected')} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-semibold text-red-700 ${filters.status === 'rejected' ? 'border-action-blue ring-1 ring-action-blue' : 'border-red-200'}`}><span className="h-2 w-2 rounded-full bg-red-500" />Từ chối <span className="rounded-full bg-red-50 px-1.5">{statusCounts?.rejected ?? 0}</span></button>
                {((statusCounts?.inactive ?? 0) > 0 || filters.status === 'inactive') && (
                    <button type="button" aria-pressed={filters.status === 'inactive'} onClick={() => handleFilterChange('status', filters.status === 'inactive' ? '' : 'inactive')} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-semibold text-slate-700 ${filters.status === 'inactive' ? 'border-action-blue ring-1 ring-action-blue' : 'border-slate-200'}`}><span className="h-2 w-2 rounded-full bg-slate-400" />Không hoạt động <span className="rounded-full bg-slate-50 px-1.5">{statusCounts?.inactive ?? 0}</span></button>
                )}
            </div>

            {/* ── Error ── */}
            <AnimatePresence>
                {error && (
                    <motion.div role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
                        <span className="font-semibold">{error}</span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Filters ── */}
            <FilterBar variant="card" className="bg-white p-5 rounded-2xl border border-platinum-tint shadow-sm">
                <div className="flex items-center gap-2 mb-4 text-sm font-extrabold text-midnight-indigo">
                    <Filter className="w-4 h-4 text-slate-blue" /> Bộ lọc
                </div>
                <div data-filter-grid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* search */}
                    <FilterField label="Tìm kiếm" className="lg:col-span-2"><div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-blue pointer-events-none" />
                        <input
                            ref={searchInputRef}
                            type="text"
                            placeholder="Tên / Email / Biển số..."
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            className="w-full pl-9 pr-3 py-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all"
                        />
                    </div></FilterField>

                    {/* status filter */}
                    <FilterField label="Trạng thái"><div className="relative">
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-blue pointer-events-none" />
                        <FilterMultiSelect singleSelect counts={statusCounts}
                            value={filters.status}
                            onChange={(e) => handleFilterChange('status', e.target.value)}
                            className="w-full appearance-none pl-3 pr-9 py-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all cursor-pointer"
                        >
                            <option value="">Tất cả trạng thái</option>
                            <option value="active">Hoạt động</option>
                            <option value="disabled">Vô hiệu</option>
                            <option value="inactive">Không hoạt động</option>
                            <option value="pending">Chờ duyệt</option>
                            <option value="rejected">Từ chối</option>
                        </FilterMultiSelect>
                    </div></FilterField>

                    {/* vehicle type filter */}
                    <FilterField label="Loại phương tiện"><div className="relative">
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-blue pointer-events-none" />
                        <FilterMultiSelect counts={vehicleTypeCounts}
                            value={filters.vehicleType}
                            onChange={(e) => handleFilterChange('vehicleType', e.target.value)}
                            className="w-full appearance-none pl-3 pr-9 py-2.5 bg-cloud-mist border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:ring-2 focus:ring-action-blue/20 focus:border-action-blue outline-none transition-all cursor-pointer"
                        >
                            <option value="">Tất cả loại xe</option>
                            <option value="car">Ô tô</option>
                            <option value="motorbike">Xe máy</option>
                        </FilterMultiSelect>
                    </div></FilterField>
                </div>
            </FilterBar>

            {canSync && <details className={`vehicle-approval-compact group rounded-2xl border bg-white shadow-sm ${(approvals.registrations.length + approvals.changes.length) > 0 ? 'border-amber-300' : 'border-platinum-tint'}`}>
                <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-bold text-midnight-indigo [&::-webkit-details-marker]:hidden">
                    <span data-ui-text="badge" className="rounded-full bg-blue-50 px-3 py-1 text-action-blue">Duyệt đăng ký và thay đổi xe</span>
                    <span data-ui-text="badge" className="rounded-full bg-amber-50 px-2.5 py-1 text-xs text-amber-700">{approvals.registrations.length + approvals.changes.length} chờ duyệt</span>
                    <ChevronDown className="ml-auto h-4 w-4 text-slate-blue transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-5 border-t border-platinum-tint px-5 py-5">
                    {approvalLoadError && <p role="alert" className="text-sm text-red-700">{approvalLoadError}</p>}
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-midnight-indigo">Lịch sửa thông tin xe</p>
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${editWindow.enabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                            {editWindow.enabled
                                ? `Đang mở${editWindow.starts_at && editWindow.ends_at ? `: ${formatYmdVi(editWindow.starts_at)} – ${formatYmdVi(editWindow.ends_at)}` : ''}`
                                : 'Đang tắt'}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-end gap-4">
                        <label className="vehicle-approval-date-field text-xs font-bold uppercase text-action-blue">Từ ngày <DateInput type="date" className="mt-1.5 w-full rounded-xl border border-platinum-tint bg-cloud-mist px-3 py-2.5 text-sm font-medium normal-case text-midnight-indigo" value={editWindow.starts_at} onChange={e => setEditWindow({ ...editWindow, starts_at: e.target.value })} /></label>
                        <label className="vehicle-approval-date-field text-xs font-bold uppercase text-action-blue">Đến ngày <DateInput type="date" className="mt-1.5 w-full rounded-xl border border-platinum-tint bg-cloud-mist px-3 py-2.5 text-sm font-medium normal-case text-midnight-indigo" value={editWindow.ends_at} onChange={e => setEditWindow({ ...editWindow, ends_at: e.target.value })} /></label>
                        <button type="button" disabled={windowSaving} className="min-h-11 rounded-xl bg-action-blue px-4 text-sm font-bold text-white transition-colors hover:bg-glacier-blue disabled:opacity-50" onClick={saveWindow}>{windowSaving ? 'Đang lưu…' : 'Lưu và thông báo'}</button>
                        {editWindow.enabled && (
                            <button type="button" disabled={windowSaving} className="min-h-11 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-bold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50" onClick={disableWindow}>Tắt lịch sửa</button>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-platinum-tint pt-4 text-sm">
                        <span className="font-semibold text-slate-blue">{approvals.registrations.length} đăng ký, {approvals.changes.length} thay đổi đang chờ</span>
                        <button
                            type="button"
                            disabled={approvalBusy || (!approvals.registrations.length && !approvals.changes.length)}
                            onClick={() => setBulkReviewItems([...approvals.registrations.map(r => ({ ...r, kind: 'register' })), ...approvals.changes.map(r => ({ ...r, kind: 'change' }))])}
                            className="rounded-xl bg-action-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-glacier-blue disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {(approvals.registrations.length + approvals.changes.length) > 0
                                ? `Xem & duyệt (${approvals.registrations.length + approvals.changes.length})`
                                : 'Xem & duyệt'}
                        </button>
                    </div>
                </div>
            </details>}

            {/* ── Table ── */}
            <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm overflow-hidden">
                {selectedRegs.length > 0 && (
                    <div role="toolbar" aria-label="Thao tác với xe đã chọn" className="flex flex-wrap items-center gap-2 border-b border-blue-100 bg-blue-50/70 px-4 py-2.5 text-sm">
                        <span className="font-bold text-midnight-indigo">Đã chọn {selectedRegs.length} xe</span>
                        <span className="text-slate-300">|</span>
                        {canSync && bulkTargets('pause').length > 0 && (
                            <button type="button" onClick={() => openBulk('pause')} className="inline-flex items-center gap-1.5 rounded-lg border border-platinum-tint bg-white px-3 py-1.5 font-semibold text-midnight-indigo hover:bg-cloud-mist">
                                <PauseCircle size={15} /> Tạm dừng ({bulkTargets('pause').length})
                            </button>
                        )}
                        {canSync && bulkTargets('resume').length > 0 && (
                            <button type="button" onClick={() => openBulk('resume')} className="inline-flex items-center gap-1.5 rounded-lg border border-platinum-tint bg-white px-3 py-1.5 font-semibold text-midnight-indigo hover:bg-cloud-mist">
                                <PlayCircle size={15} /> Kích hoạt lại ({bulkTargets('resume').length})
                            </button>
                        )}
                        {canDelete && (
                            <button type="button" onClick={() => openBulk('delete')} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50">
                                <Trash2 size={15} /> Xóa ({selectedRegs.length})
                            </button>
                        )}
                        <button type="button" onClick={() => setSelectedIds(new Set())} className="ml-auto text-xs font-semibold text-slate-blue hover:text-midnight-indigo">Bỏ chọn</button>
                    </div>
                )}
                <div className="overflow-x-auto">
                    <ResponsiveTable className="vehicle-registrations-table w-full text-left text-sm">
                        <colgroup>
                            {showSelect && <col style={{ width: '44px' }} />}
                            <col style={{ width: '11%' }} />
                            <col style={{ width: '7%' }} />
                            <col style={{ width: showActions ? '23%' : '29%' }} />
                            <col style={{ width: '15%' }} />
                            <col style={{ width: '11%' }} />
                            <col style={{ width: showActions ? '9%' : '13%' }} />
                            <col style={{ width: '14%' }} />
                        {showActions && <col style={{ width: '10%' }} />}
                        </colgroup>
                        <thead className="bg-cloud-mist/60 border-b border-platinum-tint">
                            <tr>
                                {showSelect && (
                                    <th className="w-11 pl-4 pr-0 py-4">
                                        <input type="checkbox" aria-label="Chọn tất cả xe trên trang" checked={allSelected}
                                            ref={el => { if (el) el.indeterminate = !allSelected && selectedRegs.length > 0; }}
                                            onChange={toggleSelectAll} className="h-4 w-4 cursor-pointer accent-action-blue" />
                                    </th>
                                )}
                                <th className="px-6 py-4 text-xs font-extrabold text-slate-blue uppercase tracking-wider">Ngày</th>
                                <th className="px-6 py-4 text-xs font-extrabold text-slate-blue uppercase tracking-wider">Giờ</th>
                                <th className="px-6 py-4 text-xs font-extrabold text-slate-blue uppercase tracking-wider">Chủ xe</th>
                                <th className="px-6 py-4 text-xs font-extrabold text-slate-blue uppercase tracking-wider text-center">Biển số</th>
                                <th className="px-6 py-4 text-xs font-extrabold text-slate-blue uppercase tracking-wider text-center">Loại xe</th>
                                <th className="px-6 py-4 text-xs font-extrabold text-slate-blue uppercase tracking-wider">Ghi chú</th>
                                <th className="px-6 py-4 text-xs font-extrabold text-slate-blue uppercase tracking-wider text-center">Trạng thái</th>
                                {showActions && <th className="px-3 py-4 text-xs font-extrabold uppercase text-center">Thao tác</th>}
                            </tr>
                        </thead>
                        <tbody className={`divide-y divide-platinum-tint transition-opacity ${refreshing ? 'camai-refreshing' : ''}`} aria-busy={loading || undefined}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        {showSelect && <td className="pl-4 pr-0 py-4" />}
                                        <td className="px-6 py-4"><div className="h-3.5 bg-gray-200 rounded w-24" /></td>
                                        <td className="px-6 py-4"><div className="h-3.5 bg-gray-200 rounded w-14" /></td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 bg-gray-200 rounded-full flex-shrink-0" />
                                                <div className="space-y-1.5">
                                                    <div className="h-3.5 bg-gray-200 rounded w-28" />
                                                    <div className="h-2.5 bg-gray-100 rounded w-36" />
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center"><div className="h-8 bg-gray-200 rounded-lg w-28 mx-auto" /></td>
                                        <td className="px-6 py-4 text-center"><div className="h-6 bg-gray-200 rounded-full w-20 mx-auto" /></td>
                                        <td className="px-6 py-4"><div className="h-3.5 bg-gray-200 rounded w-40" /></td>
                                        <td className="px-6 py-4 text-center"><div className="h-6 bg-gray-200 rounded-full w-20 mx-auto" /></td>
                                        {showActions && <td className="px-3 py-4" />}
                                    </tr>
                                ))
                            ) : registrations.length === 0 ? (
                                <tr>
                                    <td colSpan={(showActions ? 8 : 7) + (showSelect ? 1 : 0)} className="px-6 py-16 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-14 h-14 rounded-2xl bg-cloud-mist flex items-center justify-center">
                                                <Car className="w-7 h-7 text-slate-blue" />
                                            </div>
                                            <p className="font-bold text-midnight-indigo">Không có kết quả</p>
                                            <p className="text-xs text-slate-blue">Chưa có đăng ký xe nào khớp với điều kiện lọc.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                <AnimatePresence initial={false}>
                                    {registrations.map((reg, idx) => {
                                        const owner        = reg.owner;
                                        const ownerName    = owner?.fullName || owner?.full_name || 'Không rõ';
                                        const ownerEmail   = owner?.email || 'Chưa cung cấp';
                                        const resolvedUser = normaliseOwner(owner);
                                        const vm           = getVehicleMeta(reg.vehicle_type);
                                        const sm           = getStatusMeta(reg.status);
                                        const { date, time } = formatDateTime(reg.created_at);

                                        return (
                                            <motion.tr
                                                key={reg.id}
                                                initial={{ opacity: 0, y: 6 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{ delay: idx * 0.03, duration: 0.2 }}
                                                className={`transition-colors ${selectedIds.has(reg.id) ? 'bg-blue-50/60' : 'hover:bg-cloud-mist/30'}`}
                                            >
                                                {showSelect && (
                                                    <td className="pl-4 pr-0 py-4" data-label="Chọn">
                                                        {isSelectable(reg) && (
                                                            <input type="checkbox" aria-label={`Chọn xe ${reg.plate_raw || reg.plate_number || ''}`}
                                                                checked={selectedIds.has(reg.id)} onChange={() => toggleSelect(reg.id)}
                                                                className="h-4 w-4 cursor-pointer accent-action-blue" />
                                                        )}
                                                    </td>
                                                )}
                                                {/* Ngày ĐK */}
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-midnight-indigo">{date}</td>

                                                {/* Giờ ĐK */}
                                                <td className="px-6 py-4 whitespace-nowrap text-[11px] text-slate-blue">{time}</td>

                                                {/* Chủ xe */}
                                                <td className="px-6 py-4">
                                                    {(reg.owner_type === 'school' || reg.ownerType === 'school') ? (
                                                        <div className="flex items-center gap-3 text-left">
                                                            <img
                                                                src={`${process.env.PUBLIC_URL || ''}/assets/uel-loading-logo.png`}
                                                                alt="Logo Trường Đại học Kinh tế – Luật"
                                                                className="w-9 h-9 rounded-full shrink-0 object-contain bg-white shadow-sm border border-platinum-tint"
                                                            />
                                                            <p className="font-semibold text-action-blue">{reg.owner_name || 'Trường Đại học Kinh tế – Luật'}</p>
                                                        </div>
                                                    ) : owner ? (
                                                        <button
                                                            className="flex items-center gap-3 text-left group hover:bg-slate-50 p-1.5 -m-1.5 rounded-xl transition-colors w-fit"
                                                            onClick={() => handleOwnerClick(owner)}
                                                            title="Xem chi tiết chủ xe"
                                                        >
                                                            <UserAvatar
                                                                user={resolvedUser}
                                                                name={ownerName}
                                                                className="w-9 h-9 rounded-full shrink-0 text-xs font-bold shadow-sm border border-platinum-tint group-hover:border-action-blue transition-all"
                                                            />
                                                            <div>
                                                                <p className="font-bold text-action-blue group-hover:text-blue-700 transition-colors leading-tight">{ownerName}</p>
                                                                <p data-ui-text="secondary" className="text-[11px] text-slate-blue">{ownerEmail}</p>
                                                            </div>
                                                        </button>
                                                    ) : (
                                                        <div className="flex items-center gap-3 p-1.5">
                                                            <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 border border-gray-200">
                                                                <User className="w-4 h-4 text-gray-400" />
                                                            </div>
                                                            <div>
                                                                <p className="font-semibold text-slate-400">Không rõ</p>
                                                                <p data-ui-text="secondary" className="text-[11px] text-slate-300">—</p>
                                                            </div>
                                                        </div>
                                                    )}
                                                </td>

                                                {/* Biển số */}
                                                <td className="px-6 py-4 text-center">
                                                    <span className={`inline-block px-3 py-1.5 rounded-lg border-2 font-mono font-extrabold tracking-widest text-sm ${vm.plateCls}`}>
                                                        {reg.plate_number || '—'}
                                                    </span>
                                                </td>

                                                {/* Loại xe */}
                                                <td className="px-6 py-4 text-center">
                                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${vm.colorCls}`}>
                                                        <vm.Icon className="w-3.5 h-3.5" />
                                                        {vm.label}
                                                    </span>
                                                </td>

                                                {/* Ghi chú */}
                                                <td className="px-6 py-4 text-xs text-slate-blue max-w-[200px] truncate" title={reg.note}>
                                                    {reg.note || <span className="text-slate-300">—</span>}
                                                </td>

                                                {/* Trạng thái */}
                                                <td className="px-6 py-4 text-center">
                                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-extrabold ${sm.cls}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${sm.dot}`} />
                                                        {sm.label}
                                                    </span>
                                                    {HGV_SYNC[reg.hgvision_sync_status] && (
                                                        <div
                                                            className={`mt-1 flex items-center justify-center gap-1 text-[11px] font-semibold ${HGV_SYNC[reg.hgvision_sync_status].cls}`}
                                                            title={reg.hgvision_sync_error || ''}
                                                        >
                                                            {HGV_SYNC[reg.hgvision_sync_status].text}
                                                            {canSync && HGV_RESYNCABLE.includes(reg.hgvision_sync_status) && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleResync(reg)}
                                                                    disabled={syncingId === reg.id}
                                                                    className="p-1 text-slate-blue hover:text-amber-600 hover:bg-amber-50 rounded transition-colors disabled:opacity-50"
                                                                    title={resyncTitle(reg.hgvision_sync_status)}
                                                                >
                                                                    <RefreshCw className={`w-3.5 h-3.5 ${syncingId === reg.id ? 'animate-spin' : ''}`} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                {showActions && (
                                                    <td className="px-3 py-4" data-label="Thao tác">
                                                        <div className="flex flex-wrap justify-end gap-1">
                                                            {(reg.status || '').toLowerCase() === 'pending' ? (
                                                                canSync ? (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            disabled={approvalBusy}
                                                                            className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
                                                                            aria-label="Duyệt đăng ký"
                                                                            title="Duyệt đăng ký"
                                                                            onClick={() => approveSingle({ kind: 'register', id: reg.id, full_name: ownerName, plate_raw: reg.plate_raw || reg.plate_number })}
                                                                        >
                                                                            <Check size={16} />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={approvalBusy}
                                                                            className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-40"
                                                                            aria-label="Từ chối đăng ký"
                                                                            title="Từ chối đăng ký"
                                                                            onClick={() => {
                                                                                setRejectReason('');
                                                                                setRejectItem({ kind: 'register', id: reg.id, full_name: ownerName, plate_raw: reg.plate_raw || reg.plate_number });
                                                                            }}
                                                                        >
                                                                            <X size={16} />
                                                                        </button>
                                                                    </>
                                                                ) : <span className="text-slate-300">—</span>
                                                            ) : (reg.status || '').toLowerCase() === 'rejected' ? (
                                                                <span className="text-slate-300">—</span>
                                                            ) : (
                                                                <>
                                                                    {canSync && <>
                                                                        <button type="button" className="rounded-lg p-2 hover:bg-cloud-mist" aria-label="Sửa" title="Sửa" onClick={() => openAction('edit', reg)}>
                                                                            <Pencil size={16} />
                                                                        </button>
                                                                        <button type="button" className="rounded-lg p-2 hover:bg-cloud-mist" aria-label={reg.status === 'active' ? 'Tạm dừng' : 'Kích hoạt lại'} title={reg.status === 'active' ? 'Tạm dừng' : 'Kích hoạt lại'} onClick={() => openAction('status', reg)}>
                                                                            {reg.status === 'active' ? <PauseCircle size={16} /> : <PlayCircle size={16} />}
                                                                        </button>
                                                                    </>}
                                                                    {canDelete && (
                                                                        <button type="button" className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Xóa" title="Xóa" onClick={() => openAction('delete', reg)}>
                                                                            <Trash2 size={16} />
                                                                        </button>
                                                                    )}
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </motion.tr>
                                        );
                                    })}
                                </AnimatePresence>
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

            {isRegisterOpen && <SimpleModal isOpen title="Đăng ký phương tiện" onClose={() => setIsRegisterOpen(false)} size="md">
                <VehicleRegistrationForm onCancel={() => setIsRegisterOpen(false)} onSuccess={() => {
                    setIsRegisterOpen(false);
                    fetchRegistrations();
                    reloadApprovals();
                }} />
            </SimpleModal>}

            {bulkReviewItems && <SimpleModal
                isOpen
                size="md"
                title="Xác nhận duyệt hàng loạt"
                onClose={() => { if (!approvalBusy) setBulkReviewItems(null); }}
                footer={<>
                    <button type="button" className="rounded-xl border border-platinum-tint px-4 py-2" disabled={approvalBusy} onClick={() => setBulkReviewItems(null)}>Hủy</button>
                    <button type="button" className="rounded-xl bg-green-700 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={approvalBusy} onClick={reviewAll}>{approvalBusy ? 'Đang duyệt…' : `Xác nhận duyệt ${bulkReviewItems.length} yêu cầu`}</button>
                </>}
            >
                <div className="space-y-3 text-sm text-midnight-indigo">
                    <p>Bạn sắp duyệt <strong>{bulkReviewItems.length} yêu cầu</strong>: {bulkReviewItems.filter(r => r.kind === 'register').length} đăng ký mới, {bulkReviewItems.filter(r => r.kind === 'change' && r.action === 'update').length} sửa và {bulkReviewItems.filter(r => r.kind === 'change' && r.action === 'delete').length} xóa.</p>
                    <p className="text-slate-blue">Sau khi xác nhận, các thay đổi được áp dụng ngay cho từng xe được duyệt.</p>
                    <ul className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-platinum-tint p-3">
                        {bulkReviewItems.map(r => {
                            const detail = formatChangeDetails(r);
                            return (
                                <li key={`${r.kind}-${r.id}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-platinum-tint pb-2 last:border-0 last:pb-0">
                                    <span className="min-w-0">
                                        <strong>{r.full_name || r.user_id || 'Xe nhà trường'}</strong> · {r.kind === 'register' ? 'Đăng ký' : r.action === 'delete' ? 'Xóa' : 'Sửa'} · <span className="font-mono">{r.plate_raw || r.current_plate_raw}</span>
                                        {detail && <span className="block text-xs text-action-blue">{detail}</span>}
                                        {r.reason && <span className="block text-xs text-slate-blue">Lý do: {r.reason}</span>}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button type="button" disabled={approvalBusy} onClick={() => approveSingle(r)} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">Duyệt</button>
                                        <button type="button" disabled={approvalBusy} onClick={() => { setRejectReason(''); setRejectItem(r); }} className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Từ chối</button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </SimpleModal>}

            {rejectItem && <SimpleModal
                isOpen
                size="sm"
                title="Từ chối yêu cầu"
                onClose={() => { if (!approvalBusy) setRejectItem(null); }}
                footer={<>
                    <button type="button" className="rounded-xl border border-platinum-tint px-4 py-2" disabled={approvalBusy} onClick={() => setRejectItem(null)}>Hủy</button>
                    <button type="button" className="rounded-xl bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={approvalBusy || !rejectReason.trim()} onClick={submitReject}>{approvalBusy ? 'Đang gửi…' : 'Xác nhận từ chối'}</button>
                </>}
            >
                <div className="space-y-3 text-sm text-midnight-indigo">
                    <p><strong>{rejectItem.full_name || rejectItem.user_id || 'Xe nhà trường'}</strong> · {rejectItem.kind === 'register' ? 'Đăng ký' : rejectItem.action === 'delete' ? 'Xóa' : 'Sửa'} · {rejectItem.plate_raw || rejectItem.current_plate_raw}</p>
                    <label className="block text-xs font-bold uppercase text-action-blue">Lý do từ chối (bắt buộc, gửi cho người đăng ký)
                        <textarea aria-label="Lý do từ chối" maxLength={500} rows={3} value={rejectReason} onChange={e => setRejectReason(e.target.value)} className="mt-1.5 w-full rounded-xl border border-platinum-tint bg-cloud-mist px-3 py-2 text-sm font-medium normal-case text-midnight-indigo" />
                    </label>
                </div>
            </SimpleModal>}

            {bulkAction && (
                <SimpleModal
                    isOpen
                    size="sm"
                    title={bulkAction.kind === 'delete' ? `Xóa ${bulkAction.items.length} phương tiện` : bulkAction.kind === 'pause' ? `Tạm dừng ${bulkAction.items.length} phương tiện` : `Kích hoạt lại ${bulkAction.items.length} phương tiện`}
                    onClose={() => { if (!bulkBusy) setBulkAction(null); }}
                    footer={
                        <>
                            <button type="button" className="rounded-xl border border-platinum-tint px-4 py-2" disabled={bulkBusy} onClick={() => setBulkAction(null)}>Hủy</button>
                            <button type="submit" form="vehicle-bulk-action" disabled={bulkBusy || !bulkReason.trim()} className={`rounded-xl px-4 py-2 font-semibold text-white disabled:opacity-50 ${bulkAction.kind === 'delete' ? 'bg-red-700' : 'bg-midnight-indigo'}`}>
                                {bulkBusy ? `Đang xử lý ${bulkProgress}/${bulkAction.items.length}…` : 'Xác nhận'}
                            </button>
                        </>
                    }
                >
                    <form id="vehicle-bulk-action" onSubmit={submitBulk} className="space-y-3 text-sm">
                        <p>Áp dụng cho các biển số sau{bulkAction.kind === 'delete' ? ' (không hoàn tác được)' : ''}:</p>
                        <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-platinum-tint p-2">
                            {bulkAction.items.map(r => (
                                <li key={r.id} className="rounded-md bg-cloud-mist px-2 py-0.5 font-mono text-xs font-semibold text-midnight-indigo">{r.plate_raw || r.plate_number}</li>
                            ))}
                        </ul>
                        <label className="block font-semibold">Lý do (dùng chung cho tất cả) *<textarea required maxLength={500} value={bulkReason} onChange={e => setBulkReason(e.target.value)} className="mt-1 w-full rounded-xl border border-platinum-tint p-2" /></label>
                    </form>
                </SimpleModal>
            )}

            {action && (
                <SimpleModal
                    isOpen
                    size="sm"
                    title={actionTitle}
                    onClose={() => { if (!saving) setAction(null); }}
                    footer={
                        <>
                            <button type="button" className="rounded-xl border border-platinum-tint px-4 py-2" disabled={saving} onClick={() => setAction(null)}>Hủy</button>
                            <button type="submit" form="vehicle-registration-action" disabled={saving} className={`rounded-xl px-4 py-2 font-semibold text-white disabled:opacity-50 ${action.kind === 'delete' ? 'bg-red-700' : 'bg-midnight-indigo'}`}>
                                {saving ? 'Đang lưu…' : action.kind === 'edit' ? 'Lưu thay đổi' : 'Xác nhận'}
                            </button>
                        </>
                    }
                >
                    <form id="vehicle-registration-action" onSubmit={submitAction} className="space-y-4">
                        <label className="block font-semibold">Lý do *<textarea required maxLength={500} value={actionReason} onChange={e => setActionReason(e.target.value)} className="mt-1 w-full rounded-xl border border-platinum-tint p-2" /></label>
                        {action.kind === 'edit' ? (
                            <>
                                <label className="block font-semibold">
                                    Biển số
                                    <input className="mt-1 w-full rounded-xl border border-platinum-tint bg-white p-2" required maxLength={20} placeholder="VD: 30A-123.45" value={draft.plate_raw} onChange={(event) => setDraft({ ...draft, plate_raw: event.target.value.toUpperCase() })} />
                                </label>
                                <fieldset className="vehicle-registration-type-picker">
                                    <legend>Loại phương tiện *</legend>
                                    <div className="mt-1 grid grid-cols-2 gap-3">
                                        {['car', 'motorbike'].map(value => {
                                            const { Icon, label } = VEHICLE_META[value];
                                            return (
                                                <label key={value} className={`vehicle-registration-type-option vehicle-registration-type-option--${value}`} data-selected={draft.vehicle_type === value}>
                                                    <input type="radio" name="admin-vehicle-type" value={value} required checked={draft.vehicle_type === value} onChange={() => setDraft({ ...draft, vehicle_type: value })} className="sr-only" />
                                                    <Icon aria-hidden="true" />
                                                    <span>{label}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                                <label className="block font-semibold">
                                    Ghi chú (Tùy chọn)
                                    <textarea className="mt-1 w-full rounded-xl border border-platinum-tint bg-white p-2" maxLength={255} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
                                </label>
                            </>
                        ) : (
                            <p>Bạn có muốn {actionTitle.toLowerCase()} biển số <strong>{action.registration.plate_raw || action.registration.plate_number}</strong>?</p>
                        )}
                        {actionError && <p role="alert" className="text-red-700">{actionError}</p>}
                    </form>
                </SimpleModal>
            )}

            {/* ── Owner Detail Modal ── */}
            {isOwnerModalOpen && selectedOwner && createPortal(
                <AnimatePresence>
                    <motion.div
                        key="owner-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-midnight-indigo/60 backdrop-blur-md"
                        onClick={closeOwnerModal}
                    >
                        <motion.div
                            key="owner-modal"
                            initial={{ opacity: 0, scale: 0.95, y: 16 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 16 }}
                            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* modal header */}
                            <div className="flex items-center justify-between px-6 py-4 border-b border-platinum-tint bg-cloud-mist">
                                <h3 className="text-base font-extrabold text-midnight-indigo">Thông tin Chủ xe</h3>
                                <button onClick={closeOwnerModal} className="p-1.5 rounded-lg text-slate-400 hover:text-midnight-indigo hover:bg-slate-200 transition-colors">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* modal body */}
                            {(() => {
                                const d    = ownerDetail || selectedOwner;
                                const name = d.fullName || d.full_name || 'Không có tên';
                                const email = d.email || selectedOwner.email || 'Chưa cung cấp';
                                const phone = d.phoneNumber || d.phone_number || d.phone || selectedOwner.phoneNumber || 'Chưa cung cấp';
                                const dept  = d.department?.departmentName || d.department || d.departmentName || selectedOwner.department || 'Chưa cung cấp';
                                const code  = d.employeeCode || d.employee_code || selectedOwner.employeeCode;
                                return (
                                    <div className="p-6 overflow-y-auto">
                                        <div className="flex flex-col items-center mb-6">
                                            {ownerDetailLoading ? (
                                                <div className="w-24 h-24 rounded-full border-4 border-cloud-mist bg-slate-100 flex items-center justify-center mb-4">
                                                    <LoadingState compact />
                                                </div>
                                            ) : (
                                                <UserAvatar
                                                    user={ownerDetail || selectedOwner}
                                                    name={name}
                                                    className="w-24 h-24 rounded-full text-3xl mb-4 border-4 border-cloud-mist shadow-sm"
                                                />
                                            )}
                                            <h4 className="text-xl font-extrabold text-midnight-indigo text-center">{name}</h4>
                                            {code && (
                                                <span data-ui-text="code" className="mt-1.5 text-[11px] font-mono text-slate-blue bg-cloud-mist px-2.5 py-0.5 rounded-full border border-platinum-tint">
                                                    {code}
                                                </span>
                                            )}
                                        </div>

                                        <div className="space-y-3">
                                            {[
                                                { icon: Briefcase, label: 'Phòng ban',       value: dept },
                                                { icon: Mail,      label: 'Email',            value: email },
                                                { icon: Phone,     label: 'Số điện thoại',   value: phone },
                                            ].map(({ icon: Icon, label, value }) => (
                                                <div key={label} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                                                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-action-blue shadow-sm flex-shrink-0">
                                                        <Icon className="w-5 h-5" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p data-ui-text="label" className="text-[11px] font-semibold text-slate-blue">{label}</p>
                                                        <p className="text-sm font-bold text-midnight-indigo truncate">{value}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })()}
                        </motion.div>
                    </motion.div>
                </AnimatePresence>,
                document.body
            )}
        </div>
    );
};

export default VehicleRegistrations;
