import LoadingState from '../../components/common/LoadingState';
import TableColumns from '../../components/common/TableColumns';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import Pagination from '../../components/common/Pagination';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import SimpleModal from '../../components/common/SimpleModal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { Car } from 'lucide-react';
import React, { useState, useEffect, useCallback } from 'react';

import toast from '../../utils/toast';
import { HGV_SYNC } from '../../utils/hgvisionSync';
import {
    getMyVehicles,
    createMyVehicle,
    getVehicleEditWindow,
    getMyVehicleChangeRequests,
    getMyRejectedVehicles,
    requestMyVehicleChange,
    updateMyPendingVehicle,
    cancelMyPendingVehicle,
    cancelMyVehicleChangeRequest,
} from '../../service/anprService';

const normalizeVehicleType = (type) => {
    const lower = String(type || '').trim().toLowerCase();
    if (lower === 'motorcycle' || lower === 'motorbike') return 'motorbike';
    if (lower === 'bicycle') return 'bicycle';
    return 'car';
};

const vehicleTypeLabel = (type) => {
    const t = normalizeVehicleType(type);
    if (t === 'motorbike') return '🏍 Xe máy';
    if (t === 'bicycle') return '🚲 Xe đạp';
    return '🚗 Ô tô';
};

const VEHICLE_STATUS_BADGE = {
    active: { label: 'Đang hoạt động', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
    pending: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-800 border border-amber-200' },
    rejected: { label: 'Bị từ chối', cls: 'bg-red-50 text-red-700 border border-red-200' },
    disabled: { label: 'Tạm vô hiệu', cls: 'bg-slate-100 text-slate-600 border border-slate-200' },
    inactive: { label: 'Không hoạt động', cls: 'bg-slate-100 text-slate-600 border border-slate-200' },
};

const REQUEST_STATUS_BADGE = {
    pending: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-800 border border-amber-200' },
    approved: { label: 'Đã duyệt', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
    rejected: { label: 'Bị từ chối', cls: 'bg-red-50 text-red-700 border border-red-200' },
};

const formatDateVn = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const formatDateTimeVn = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const MyVehicles = () => {
    const account = (() => { try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; } })();
    const canSelfRegister = (account?.roles || []).some(role =>
        ['TEACHER', 'STUDENT', 'EMPLOYEE', 'MANAGER', 'GUARD'].includes(
            String(typeof role === 'string' ? role : role?.roleCode || role?.role_code || '').toUpperCase(),
        ),
    );
    const [vehicles, setVehicles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentVehicle, setCurrentVehicle] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteReason, setDeleteReason] = useState('');
    const [deleteSubmitting, setDeleteSubmitting] = useState(false);
    const [cancelConfirm, setCancelConfirm] = useState(null);
    const [editWindow, setEditWindow] = useState(null);
    const [changeRequests, setChangeRequests] = useState([]);
    const [rejectedVehicles, setRejectedVehicles] = useState([]);
    const [historyPage, setHistoryPage] = useState(1);
    const HISTORY_PAGE_SIZE = 5;
    const [reason, setReason] = useState('');

    // Form state (chuẩn chữ thường 'car' | 'motorbike' khớp BE/Admin)
    const [plateNumber, setPlateNumber] = useState('');
    const [vehicleType, setVehicleType] = useState('car');
    const [note, setNote] = useState('');

    const refreshHistory = useCallback(() => {
        getMyVehicleChangeRequests().then(res => setChangeRequests(res?.data || [])).catch(() => {});
        getMyRejectedVehicles().then(res => setRejectedVehicles(res?.data || [])).catch(() => {});
    }, []);

    const fetchVehicles = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await getMyVehicles();
            if (res && res.success && res.data) {
                const normalized = (res.data || []).map(v => ({
                    ...v,
                    status: String(v.status || '').toLowerCase(),
                }));
                setVehicles(normalized);
            } else {
                setVehicles([]);
            }
        } catch (err) {
            setError('Không thể tải danh sách phương tiện. Vui lòng thử lại sau.');
            console.error('Lỗi tải danh sách xe:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchVehicles();
        getVehicleEditWindow().then(res => setEditWindow(res?.data || null)).catch(() => {});
        refreshHistory();
    }, [fetchVehicles, refreshHistory]);

    const MAX_VEHICLES = 3;
    const limitReached = vehicles.length >= MAX_VEHICLES;
    const limitMessage = 'Bạn đã đăng ký đủ 3 xe. Muốn thay xe, hãy gửi yêu cầu sửa/xóa khi Admin mở thời gian chỉnh sửa, hoặc liên hệ Admin nếu gấp.';

    const editOpen = Boolean(
        editWindow?.enabled &&
        editWindow?.starts_at &&
        editWindow?.ends_at &&
        Date.now() >= new Date(editWindow.starts_at).getTime() &&
        Date.now() <= new Date(editWindow.ends_at).getTime(),
    );

    const handleRegisterClick = () => {
        if (limitReached) {
            toast.warning(limitMessage);
            return;
        }
        handleOpenModal();
    };

    const handleOpenModal = (vehicle = null) => {
        if (vehicle) {
            setCurrentVehicle(vehicle);
            setPlateNumber(vehicle.plate_raw || vehicle.plate_number || '');
            setVehicleType(normalizeVehicleType(vehicle.vehicle_type));
            setNote(vehicle.note || '');
        } else {
            setCurrentVehicle(null);
            setPlateNumber('');
            setVehicleType('car');
            setNote('');
        }
        setReason('');
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        if (submitting) return;
        setIsModalOpen(false);
        setCurrentVehicle(null);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        const trimmedPlate = plateNumber.trim();
        const trimmedNote = note.trim();
        if (!trimmedPlate) {
            toast.error('Vui lòng nhập biển số xe.');
            return;
        }

        if (currentVehicle) {
            const isPendingVehicle = currentVehicle.status === 'pending';
            const origPlate = String(currentVehicle.plate_raw || currentVehicle.plate_number || '').trim();
            const origType = normalizeVehicleType(currentVehicle.vehicle_type);
            const origNote = String(currentVehicle.note || '').trim();

            if (isPendingVehicle) {
                const patchPayload = {};
                if (trimmedPlate !== origPlate) patchPayload.plate_raw = trimmedPlate;
                if (vehicleType !== origType) patchPayload.vehicle_type = vehicleType;
                if (trimmedNote !== origNote) patchPayload.note = trimmedNote || null;

                if (Object.keys(patchPayload).length === 0) {
                    toast.warning('Bạn chưa thay đổi thông tin nào so với hiện tại.');
                    return;
                }

                setSubmitting(true);
                try {
                    await updateMyPendingVehicle(currentVehicle.id, patchPayload);
                    toast.success('Đã cập nhật thông tin đăng ký đang chờ duyệt.');
                    setIsModalOpen(false);
                    setCurrentVehicle(null);
                    fetchVehicles();
                } catch (err) {
                    if (!err?.error) toast.error('Có lỗi xảy ra: ' + (err?.message || 'Vui lòng kiểm tra lại.'));
                } finally {
                    setSubmitting(false);
                }
                return;
            }

            const trimmedReason = reason.trim();
            if (!trimmedReason) {
                toast.error('Vui lòng nhập lý do chỉnh sửa.');
                return;
            }

            const patchPayload = { action: 'update', reason: trimmedReason };
            if (trimmedPlate !== origPlate) patchPayload.plate_raw = trimmedPlate;
            if (vehicleType !== origType) patchPayload.vehicle_type = vehicleType;
            if (trimmedNote !== origNote) patchPayload.note = trimmedNote;

            if (
                patchPayload.plate_raw === undefined &&
                patchPayload.vehicle_type === undefined &&
                patchPayload.note === undefined
            ) {
                toast.warning('Bạn chưa thay đổi thông tin nào so với hiện tại.');
                return;
            }

            setSubmitting(true);
            try {
                await requestMyVehicleChange(currentVehicle.id, patchPayload);
                toast.success('Đã gửi yêu cầu sửa xe, chờ Admin duyệt.');
                setIsModalOpen(false);
                setCurrentVehicle(null);
                refreshHistory();
                fetchVehicles();
            } catch (err) {
                if (!err?.error) toast.error('Có lỗi xảy ra: ' + (err?.message || 'Vui lòng kiểm tra lại.'));
            } finally {
                setSubmitting(false);
            }
            return;
        }

        setSubmitting(true);
        try {
            await createMyVehicle({
                plate_raw: trimmedPlate,
                vehicle_type: vehicleType,
                note: trimmedNote || undefined,
            });
            toast.success('Đăng ký xe thành công. Xe đã được kích hoạt.');
            setIsModalOpen(false);
            setCurrentVehicle(null);
            fetchVehicles();
        } catch (err) {
            if (!err?.error) toast.error('Có lỗi xảy ra: ' + (err?.message || 'Vui lòng kiểm tra lại.'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleOpenDelete = (vehicle) => {
        setDeleteTarget(vehicle);
        setDeleteReason('');
    };

    const handleCancelPendingRegistration = (vehicle) => {
        setCancelConfirm({
            message: `Bạn có chắc muốn hủy đăng ký xe ${vehicle.plate_raw || vehicle.plate_number} đang chờ duyệt? Biển số và lượt đăng ký sẽ được hoàn lại ngay.`,
            onConfirm: async () => {
                try {
                    await cancelMyPendingVehicle(vehicle.id);
                    toast.success('Đã hủy đăng ký xe đang chờ duyệt.');
                    fetchVehicles();
                } catch (err) {
                    if (!err?.error) toast.error(err?.message || 'Không hủy được đăng ký xe.');
                }
            },
        });
    };

    const handleCancelPendingChange = (changeReq, plateLabel) => {
        setCancelConfirm({
            message: `Bạn có chắc muốn hủy yêu cầu ${changeReq.action === 'delete' ? 'xóa' : 'sửa'} xe ${plateLabel || ''} đang chờ duyệt?`,
            onConfirm: async () => {
                try {
                    await cancelMyVehicleChangeRequest(changeReq.id);
                    toast.success('Đã hủy yêu cầu đang chờ duyệt.');
                    refreshHistory();
                    fetchVehicles();
                } catch (err) {
                    if (!err?.error) toast.error(err?.message || 'Không hủy được yêu cầu.');
                }
            },
        });
    };

    const handleSubmitDelete = async (e) => {
        e.preventDefault();
        if (deleteSubmitting || !deleteTarget) return;
        const trimmedReason = deleteReason.trim();
        if (!trimmedReason) {
            toast.error('Vui lòng nhập lý do đề nghị xóa xe.');
            return;
        }
        setDeleteSubmitting(true);
        try {
            await requestMyVehicleChange(deleteTarget.id, { action: 'delete', reason: trimmedReason });
            toast.success('Đã gửi yêu cầu xóa xe. Xe vẫn có hiệu lực đến khi Admin duyệt.');
            setDeleteTarget(null);
            setDeleteReason('');
            refreshHistory();
            fetchVehicles();
        } catch (err) {
            if (!err?.error) toast.error(err?.message || 'Không gửi được yêu cầu xóa xe. Vui lòng thử lại.');
        } finally {
            setDeleteSubmitting(false);
        }
    };

    const historyItems = [
        ...changeRequests.map(r => ({
            key: `change-${r.id}`,
            id: r.id,
            rawRequest: r,
            kind: 'change',
            plate: r.current_plate_raw || r.current_plate_number || '—',
            actionLabel: r.action === 'delete' ? 'Yêu cầu xóa xe' : r.action === 'status' ? 'Đổi trạng thái' : 'Yêu cầu sửa xe',
            detail: r.action === 'update'
                ? [
                    r.proposed_plate_raw ? `Biển số → ${r.proposed_plate_raw}` : null,
                    r.proposed_vehicle_type ? `Loại xe → ${vehicleTypeLabel(r.proposed_vehicle_type)}` : null,
                    r.proposed_note !== null && r.proposed_note !== undefined ? `Ghi chú → ${r.proposed_note || '(trống)'}` : null,
                ].filter(Boolean).join(' · ')
                : '',
            reason: r.reason || '',
            status: String(r.status || '').toLowerCase(),
            reviewComment: r.review_comment || '',
            timestamp: r.reviewed_at || r.created_at,
        })),
        ...rejectedVehicles.map(v => ({
            key: `reg-rej-${v.id}`,
            kind: 'register',
            plate: v.plate_raw || v.plate_number || '—',
            actionLabel: `Đăng ký mới (${vehicleTypeLabel(v.vehicle_type)})`,
            detail: v.note ? `Ghi chú: ${v.note}` : '',
            reason: '',
            status: 'rejected',
            reviewComment: v.review_comment || '',
            timestamp: v.reviewed_at || v.created_at,
        })),
    ].sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());

    return (
        <>
            <ConfirmDialog
                isOpen={!!cancelConfirm}
                message={cancelConfirm?.message}
                onConfirm={() => { cancelConfirm?.onConfirm(); setCancelConfirm(null); }}
                onCancel={() => setCancelConfirm(null)}
            />
            <div data-page-surface="wide" className="max-w-5xl mx-auto space-y-6 animate-fade-in-up pb-8">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-platinum-tint shadow-sm-2">
                    <div>
                        <span data-ui-text="badge" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-action-blue mb-2">
                            <Car className="w-3.5 h-3.5" />
                            Phương tiện
                        </span>
                        <h1 className="text-2xl font-bold text-midnight-indigo tracking-tight">Phương tiện cá nhân</h1>
                        <p className="text-slate-blue text-sm mt-1">
                            {canSelfRegister
                                ? `Tối đa ${MAX_VEHICLES} xe. Đăng ký mới được duyệt tự động. `
                                : 'Tài khoản của bạn xem danh sách phương tiện đã được đăng ký. '}
                            {canSelfRegister && (
                                editOpen
                                    ? `Đang mở thời gian gửi yêu cầu sửa/xóa (${formatDateVn(editWindow.starts_at)} – ${formatDateVn(editWindow.ends_at)}).`
                                    : 'Hiện ngoài thời gian tự gửi yêu cầu sửa/xóa — cần thay đổi gấp vui lòng liên hệ Admin.'
                            )}
                        </p>
                    </div>
                    {canSelfRegister && (
                        <button
                            onClick={handleRegisterClick}
                            aria-disabled={limitReached}
                            title={limitReached ? limitMessage : undefined}
                            className={`self-start sm:self-auto shrink-0 whitespace-nowrap px-5 py-2.5 ${limitReached ? 'bg-steel-gray/60 cursor-not-allowed' : 'bg-action-blue hover:bg-glacier-blue'} text-white rounded-xl text-sm font-bold shadow-sm transition-all flex items-center gap-2`}
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                            </svg>
                            Đăng ký xe mới
                        </button>
                    )}
                </div>

                {canSelfRegister && !loading && limitReached && (
                    <div role="status" className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-sm flex items-start gap-3">
                        <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <span><strong>Đã dùng {vehicles.length}/{MAX_VEHICLES} lượt đăng ký.</strong> {limitMessage}</span>
                    </div>
                )}

                {error && (
                    <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex items-center gap-3">
                        <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <span>{error}</span>
                    </div>
                )}

                <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 overflow-hidden">
                    <div className="overflow-x-auto">
                        <PaginatedCollection items={vehicles} itemLabel="phương tiện">
                            {(camaiPageItems, camaiStartIndex) => (
                                <ResponsiveTable forceStandard className="w-full text-left border-collapse">
                                    <TableColumns widths={[20, 16, 20, 24, 20]} />
                                    <thead>
                                        <tr className="bg-cloud-mist border-b border-platinum-tint">
                                            <th className="py-4 px-6 text-xs font-bold text-slate-blue uppercase tracking-wider">Biển số xe</th>
                                            <th className="py-4 px-6 text-xs font-bold text-slate-blue uppercase tracking-wider">Loại xe</th>
                                            <th className="py-4 px-6 text-xs font-bold text-slate-blue uppercase tracking-wider">Trạng thái</th>
                                            <th className="py-4 px-6 text-xs font-bold text-slate-blue uppercase tracking-wider">Ghi chú</th>
                                            <th className="py-4 px-6 text-xs font-bold text-slate-blue uppercase tracking-wider text-right">Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-platinum-tint">
                                        {loading ? (
                                            <tr>
                                                <td colSpan="5" className="py-8 text-center text-slate-blue"><LoadingState compact label="Đang tải dữ liệu..." /></td>
                                            </tr>
                                        ) : vehicles.length === 0 ? (
                                            <tr>
                                                <td colSpan="5" className="py-12 text-center text-slate-blue">
                                                    <div className="flex flex-col items-center justify-center space-y-3">
                                                        <svg className="w-12 h-12 text-steel-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M19 17l.867 12.142A2 2 0 0117.87 31H6.13a2 2 0 01-1.997-1.858L5 17m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                        </svg>
                                                        <p>Chưa có phương tiện nào được đăng ký.</p>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : (
                                            camaiPageItems.map((camaiRecord, camaiIndex) => ((vehicle) => {
                                                const statusBadge = VEHICLE_STATUS_BADGE[vehicle.status] || {
                                                    label: vehicle.status || '—',
                                                    cls: 'bg-slate-100 text-slate-600 border border-slate-200',
                                                };
                                                const pendingChange = changeRequests.find(r => r.vehicle_id === vehicle.id && r.status === 'pending');
                                                const isPendingVehicle = vehicle.status === 'pending';
                                                const canEditPending = canSelfRegister && isPendingVehicle;
                                                const canRequestChange = canSelfRegister && editOpen && !isPendingVehicle && vehicle.status !== 'rejected' && !pendingChange;
                                                return (
                                                    <tr key={vehicle.id} className="hover:bg-cloud-mist/50 transition-colors">
                                                        <td className="py-4 px-6">
                                                            <span className="font-bold text-midnight-indigo border border-steel-gray px-3 py-1 rounded bg-white shadow-sm font-mono tracking-widest">
                                                                {vehicle.plate_raw || vehicle.plate_number}
                                                            </span>
                                                        </td>
                                                        <td className="py-4 px-6">
                                                            <span className="text-sm font-semibold text-slate-blue">
                                                                {vehicleTypeLabel(vehicle.vehicle_type)}
                                                            </span>
                                                        </td>
                                                        <td className="py-4 px-6">
                                                            <span data-ui-text="badge" className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${statusBadge.cls}`}>
                                                                {statusBadge.label}
                                                            </span>
                                                            {HGV_SYNC[vehicle.hgvision_sync_status] && (
                                                                <div
                                                                    className={`mt-1 text-[11px] font-semibold ${HGV_SYNC[vehicle.hgvision_sync_status].cls}`}
                                                                    title={vehicle.hgvision_sync_error || ''}
                                                                >
                                                                    {HGV_SYNC[vehicle.hgvision_sync_status].text}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="py-4 px-6 text-sm text-slate-blue max-w-xs truncate" title={vehicle.note || ''}>
                                                            {vehicle.note || '-'}
                                                        </td>
                                                        <td className="py-4 px-6">
                                                            <div className="flex items-center justify-end gap-4 whitespace-nowrap text-sm font-semibold">
                                                                {canEditPending && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenModal(vehicle)}
                                                                            className="text-action-blue hover:underline"
                                                                        >
                                                                            Sửa
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleCancelPendingRegistration(vehicle)}
                                                                            className="text-red-600 hover:text-red-700 hover:underline"
                                                                        >
                                                                            Hủy
                                                                        </button>
                                                                    </>
                                                                )}
                                                                {canRequestChange && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenModal(vehicle)}
                                                                            className="text-action-blue hover:underline"
                                                                        >
                                                                            Sửa
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenDelete(vehicle)}
                                                                            className="text-red-600 hover:text-red-700 hover:underline"
                                                                        >
                                                                            Xóa
                                                                        </button>
                                                                    </>
                                                                )}
                                                                {pendingChange && (
                                                                    <div className="flex items-center gap-3">
                                                                        <span className="text-amber-700 text-xs font-bold">Đang chờ duyệt yêu cầu</span>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleCancelPendingChange(pendingChange, vehicle.plate_raw || vehicle.plate_number)}
                                                                            className="text-xs text-red-600 hover:text-red-700 hover:underline"
                                                                        >
                                                                            Hủy yêu cầu
                                                                        </button>
                                                                    </div>
                                                                )}
                                                                {!canEditPending && !canRequestChange && !pendingChange && (
                                                                    <span className="text-slate-400 text-xs font-normal">—</span>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })(camaiRecord, camaiStartIndex + camaiIndex, vehicles))
                                        )}
                                    </tbody>
                                </ResponsiveTable>
                            )}
                        </PaginatedCollection>
                    </div>
                </div>

                {historyItems.length > 0 && (() => {
                    const historyTotalPages = Math.max(1, Math.ceil(historyItems.length / HISTORY_PAGE_SIZE));
                    const safeHistoryPage = Math.min(historyPage, historyTotalPages);
                    const historyStart = (safeHistoryPage - 1) * HISTORY_PAGE_SIZE;
                    const pagedHistory = historyItems.slice(historyStart, historyStart + HISTORY_PAGE_SIZE);
                    const historyEnd = Math.min(historyStart + pagedHistory.length, historyItems.length);
                    return (
                        <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 overflow-hidden">
                            <div className="p-5 sm:p-6 pb-4">
                                <h2 className="text-base font-bold text-midnight-indigo">Lịch sử yêu cầu &amp; kết quả duyệt</h2>
                                <p className="text-xs text-slate-blue mt-0.5">Theo dõi các yêu cầu sửa/xóa xe và các đăng ký bị từ chối kèm lý do từ Admin.</p>
                            </div>
                            <ul className="divide-y divide-platinum-tint px-5 sm:px-6 pb-2">
                                {pagedHistory.map((item) => {
                                    const badge = REQUEST_STATUS_BADGE[item.status] || { label: item.status, cls: 'bg-slate-100 text-slate-600 border border-slate-200' };
                                    return (
                                        <li key={item.key} className="py-3 first:pt-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 text-sm">
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono font-bold text-midnight-indigo">{item.plate}</span>
                                                    <span className="text-slate-blue">· {item.actionLabel}</span>
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${badge.cls}`}>{badge.label}</span>
                                                </div>
                                                {item.detail && <p className="text-xs text-midnight-indigo">{item.detail}</p>}
                                                {item.reason && <p className="text-xs text-slate-blue">Lý do gửi: {item.reason}</p>}
                                                {item.reviewComment && (
                                                    <p className={`text-xs font-semibold ${item.status === 'rejected' ? 'text-red-700' : 'text-emerald-700'}`}>
                                                        Phản hồi Admin: {item.reviewComment}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                                {item.kind === 'change' && item.status === 'pending' && item.rawRequest && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCancelPendingChange(item.rawRequest, item.plate)}
                                                        className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline"
                                                    >
                                                        Hủy yêu cầu
                                                    </button>
                                                )}
                                                <span className="text-xs text-slate-blue whitespace-nowrap">{formatDateTimeVn(item.timestamp)}</span>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                            {historyTotalPages > 1 && <div data-pagination-footer="standard" className="camai-pagination-footer">
                                <div className="min-w-0 text-slate-blue font-medium">
                                    <span>Hiển thị {historyStart + 1}–{historyEnd} / {historyItems.length.toLocaleString('vi-VN')} yêu cầu</span>
                                </div>
                                <Pagination
                                    currentPage={safeHistoryPage}
                                    totalPages={historyTotalPages}
                                    onPageChange={setHistoryPage}
                                />
                            </div>}
                        </div>
                    );
                })()}
            </div>

            {/* Modal Đăng ký / Sửa */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
                    <div className="fixed inset-0 bg-midnight-indigo/40 backdrop-blur-md" onClick={handleCloseModal}></div>
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-zoom-in relative z-10">
                        <div className="px-6 py-4 border-b border-platinum-tint flex justify-between items-center bg-cloud-mist">
                            <h3 className="font-bold text-lg text-midnight-indigo">
                                {currentVehicle
                                    ? (currentVehicle.status === 'pending' ? 'Sửa đăng ký đang chờ duyệt' : 'Gửi yêu cầu sửa phương tiện')
                                    : 'Đăng ký xe mới'}
                            </h3>
                            <button type="button" onClick={handleCloseModal} disabled={submitting} className="text-slate-blue hover:text-midnight-indigo p-1 disabled:opacity-40">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-6 space-y-5">
                            {currentVehicle && currentVehicle.status !== 'pending' && (
                                <label className="block text-sm font-bold text-midnight-indigo">
                                    Lý do chỉnh sửa *
                                    <textarea
                                        required
                                        maxLength={500}
                                        rows={2}
                                        value={reason}
                                        onChange={e => setReason(e.target.value)}
                                        placeholder="VD: Đổi sang xe mới, nhập nhầm biển số..."
                                        className="mt-1.5 w-full rounded-xl border border-platinum-tint px-3 py-2 text-sm font-normal focus:border-action-blue focus:ring-1 focus:ring-action-blue outline-none"
                                    />
                                </label>
                            )}
                            <div>
                                <label className="block text-sm font-bold text-midnight-indigo mb-1.5">Biển số xe *</label>
                                <input
                                    type="text"
                                    required
                                    maxLength={20}
                                    value={plateNumber}
                                    onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                                    placeholder="VD: 30A-123.45"
                                    className="w-full px-4 py-2.5 rounded-xl border border-platinum-tint focus:border-action-blue focus:ring-1 focus:ring-action-blue text-sm font-mono outline-none"
                                />
                                <p data-ui-text="secondary" className="text-[11px] text-slate-blue mt-1">Viết liền hoặc có dấu gạch ngang đều được (6–10 ký tự gồm chữ và số).</p>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-midnight-indigo mb-1.5">Loại phương tiện *</label>
                                <div className="grid grid-cols-2 gap-3">
                                    <label className={`flex items-center justify-center gap-2 p-3 rounded-xl border cursor-pointer transition-all ${vehicleType === 'car' ? 'border-action-blue bg-blue-50 text-action-blue font-bold shadow-sm' : 'border-platinum-tint text-slate-blue hover:bg-cloud-mist'}`}>
                                        <input type="radio" name="vtype" value="car" checked={vehicleType === 'car'} onChange={() => setVehicleType('car')} className="hidden" />
                                        <span>🚗 Ô tô</span>
                                    </label>
                                    <label className={`flex items-center justify-center gap-2 p-3 rounded-xl border cursor-pointer transition-all ${vehicleType === 'motorbike' ? 'border-action-blue bg-blue-50 text-action-blue font-bold shadow-sm' : 'border-platinum-tint text-slate-blue hover:bg-cloud-mist'}`}>
                                        <input type="radio" name="vtype" value="motorbike" checked={vehicleType === 'motorbike'} onChange={() => setVehicleType('motorbike')} className="hidden" />
                                        <span>🏍 Xe máy</span>
                                    </label>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-midnight-indigo mb-1.5">Ghi chú (Tùy chọn)</label>
                                <input
                                    type="text"
                                    maxLength={255}
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    placeholder="Màu xe, hiệu xe..."
                                    className="w-full px-4 py-2.5 rounded-xl border border-platinum-tint focus:border-action-blue focus:ring-1 focus:ring-action-blue text-sm outline-none"
                                />
                            </div>

                            <div className="pt-4 flex gap-3">
                                <button
                                    type="button"
                                    onClick={handleCloseModal}
                                    disabled={submitting}
                                    className="flex-1 px-4 py-2.5 rounded-xl border border-platinum-tint text-slate-blue font-semibold hover:bg-cloud-mist transition-colors text-sm disabled:opacity-50"
                                >
                                    Hủy bỏ
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="flex-1 px-4 py-2.5 rounded-xl bg-action-blue hover:bg-glacier-blue text-white font-bold shadow-sm transition-colors text-sm disabled:opacity-50"
                                >
                                    {submitting
                                        ? 'Đang gửi…'
                                        : currentVehicle
                                            ? (currentVehicle.status === 'pending' ? 'Lưu thay đổi' : 'Gửi yêu cầu sửa')
                                            : 'Đăng ký xe'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Yêu cầu xóa xe (thay thế window.prompt) */}
            {deleteTarget && (
                <SimpleModal
                    isOpen
                    size="sm"
                    title="Gửi yêu cầu xóa phương tiện"
                    onClose={() => { if (!deleteSubmitting) setDeleteTarget(null); }}
                    footer={(
                        <>
                            <button
                                type="button"
                                disabled={deleteSubmitting}
                                onClick={() => setDeleteTarget(null)}
                                className="rounded-xl border border-platinum-tint px-4 py-2 text-sm font-semibold text-slate-blue disabled:opacity-50"
                            >
                                Hủy
                            </button>
                            <button
                                type="submit"
                                form="delete-my-vehicle-form"
                                disabled={deleteSubmitting || !deleteReason.trim()}
                                className="rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                            >
                                {deleteSubmitting ? 'Đang gửi…' : 'Gửi yêu cầu xóa'}
                            </button>
                        </>
                    )}
                >
                    <form id="delete-my-vehicle-form" onSubmit={handleSubmitDelete} className="space-y-4 text-sm text-midnight-indigo">
                        <p>
                            Bạn muốn gửi yêu cầu xóa biển số{' '}
                            <strong className="font-mono">{deleteTarget.plate_raw || deleteTarget.plate_number}</strong>?
                            Xe vẫn có hiệu lực cho đến khi Admin duyệt.
                        </p>
                        <label className="block text-xs font-bold uppercase text-action-blue">
                            Lý do đề nghị xóa xe *
                            <textarea
                                required
                                maxLength={500}
                                rows={3}
                                value={deleteReason}
                                onChange={(e) => setDeleteReason(e.target.value)}
                                placeholder="VD: Đã bán xe, không còn sử dụng..."
                                className="mt-1.5 w-full rounded-xl border border-platinum-tint bg-cloud-mist px-3 py-2 text-sm font-medium normal-case text-midnight-indigo outline-none focus:border-action-blue"
                            />
                        </label>
                    </form>
                </SimpleModal>
            )}
        </>
    );
};

export default MyVehicles;
