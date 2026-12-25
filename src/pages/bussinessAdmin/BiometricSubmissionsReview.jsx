import LoadingState from '../../components/common/LoadingState';
import { sameOriginApiUrl } from '../../utils/sameOriginUrl';
import { totalOf, useFacetCounts } from "../../hooks/useFilterCounts";
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import './BiometricSubmissionsReview.css';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import { ShieldCheck, Briefcase, Mail, Phone, X, Loader2 } from 'lucide-react';
import { useState, useEffect, useCallback, useMemo } from "react";

import { createPortal } from "react-dom";
import { motion, AnimatePresence } from 'framer-motion';
import {
    getAvatarSubmissions,
    getAvatarSubmissionDetail,
    getAvatarDownloadUrl,
    approveAvatarSubmission,
    rejectAvatarSubmission,
} from "../../service/avatarReviewService";
import { getDepartments } from "../../service/sysAdminServices";
import { getUserById } from "../../service/businessAdminServices";
import UserAvatar from "../../components/common/UserAvatar";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { useDebouncedValue, useInstantFilter } from "../../hooks/useInstantSearch";
import fetchAllPages from '../../utils/fetchAllPages';

// [2026-11-23] Hậu kiểm FaceID: hồ sơ quét webcam được TỰ DUYỆT; trang này chỉ xem lại
// hồ sơ "Cần kiểm tra" (bị gắn cờ trùng định danh) và cho phép "Gỡ" / "Chấp nhận".
const STATUS_MAP = {
    pending_review: { label: "Cần kiểm tra", badge: "bg-amber-50 text-amber-700 border border-amber-200" },
    active: { label: "Đã đăng ký", badge: "bg-green-50 text-green-700 border border-green-200" },
    approved: { label: "Đã đăng ký", badge: "bg-green-50 text-green-700 border border-green-200" },
    revoked: { label: "Bị gỡ", badge: "bg-red-50 text-red-700 border border-red-200" },
    rejected: { label: "Bị gỡ", badge: "bg-red-50 text-red-700 border border-red-200" },
    disabled: { label: "Vô hiệu", badge: "bg-slate-100 text-slate-500 border border-slate-200" },
    not_uploaded: { label: "Chưa đăng ký", badge: "bg-slate-100 text-slate-500 border border-slate-200" },
};
const statusOf = (s) => STATUS_MAP[s] || { label: s || "—", badge: "bg-slate-100 text-slate-500 border border-slate-200" };

const SOURCE_LABEL = {
    webcam_scan: "Quét webcam",
    admin_upload: "Quản trị tải lên",
    single_upload: "Tải 1 ảnh",
    excel_import: "Nhập hàng loạt",
};

const POSE_LABEL = { front: "Chính diện", left: "Trái", right: "Phải", up: "Ngẩng", down: "Cúi" };

const ERROR_MAP = {
    BIOMETRIC_SUBMISSION_NOT_FOUND: "Không tìm thấy hồ sơ FaceID này.",
    BIOMETRIC_SUBMISSION_NOT_PENDING: "Hồ sơ đã được xử lý trước đó.",
    BIOMETRIC_REJECTION_REASON_REQUIRED: "Vui lòng nhập lý do gỡ.",
    BIOMETRIC_REJECTION_REASON_TOO_LONG: "Lý do gỡ không được vượt quá 500 ký tự.",
    BIOMETRIC_MEDIA_NOT_FOUND: "Không tìm thấy ảnh gốc của hồ sơ này.",
    BIOMETRIC_DOWNLOAD_URL_FAILED: "Không thể tải ảnh lúc này. Vui lòng thử lại.",
    BIOMETRIC_APPROVE_FAILED: "Không thể chấp nhận hồ sơ này. Vui lòng thử lại.",
    BIOMETRIC_REJECT_FAILED: "Không thể gỡ hồ sơ này. Vui lòng thử lại.",
    FORBIDDEN: "Bạn không có quyền thực hiện hành động này.",
};

const ROLE_OPTIONS = [
    { value: "STUDENT", label: "Sinh viên" },
    { value: "TEACHER", label: "Giảng viên" },
    { value: "GUARD", label: "Bảo vệ" },
    { value: "EMPLOYEE", label: "Cán bộ, viên chức" },
    { value: "MANAGER", label: "Quản lý" },
    { value: "BUSINESS_ADMIN", label: "Business Admin" },
    { value: "SYSTEM_ADMIN", label: "System Admin" },
];

const fmtDateTime = (v) => (v ? new Date(v).toLocaleString("vi-VN") : "");

const BiometricSubmissionDetailModal = ({ faceProfileId, onClose, onActionComplete }) => {
    const [detail, setDetail] = useState(null);
    // mediaFileId → url | null (null = tải lỗi)
    const [imageUrls, setImageUrls] = useState({});
    const [activeImage, setActiveImage] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [actionError, setActionError] = useState(null);

    const [showRevokeInput, setShowRevokeInput] = useState(false);
    const [revokeReason, setRevokeReason] = useState("");
    const [confirm, setConfirm] = useState(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoadingDetail(true);
            try {
                const res = await getAvatarSubmissionDetail(faceProfileId);
                if (cancelled) return;
                if (!res?.success || !res.data) return;
                setDetail(res.data);
                const images = res.data.images?.length
                    ? res.data.images
                    : res.data.primaryImageFileId
                        ? [{ mediaFileId: res.data.primaryImageFileId, pose: "front", isPrimary: true }]
                        : [];
                setActiveImage(images[0]?.mediaFileId ?? null);
                const entries = await Promise.all(images.map(async (img) => {
                    try {
                        const r = await getAvatarDownloadUrl(faceProfileId, img.mediaFileId);
                        return [img.mediaFileId, sameOriginApiUrl(r?.data?.downloadUrl) || null];
                    } catch {
                        return [img.mediaFileId, null];
                    }
                }));
                if (!cancelled) setImageUrls(Object.fromEntries(entries));
            } catch (err) {
                if (!cancelled) setActionError(ERROR_MAP[err?.error?.code] || err?.error?.message || "Đã xảy ra lỗi hệ thống.");
            } finally {
                if (!cancelled) setLoadingDetail(false);
            }
        })();
        return () => { cancelled = true; };
    }, [faceProfileId]);

    const finish = (delay = 800) => setTimeout(() => { onActionComplete?.(); onClose(); }, delay);

    const handleError = (err, fallback) => {
        const code = err?.error?.code;
        if (code === "BIOMETRIC_SUBMISSION_NOT_PENDING" || code === "BIOMETRIC_SUBMISSION_NOT_FOUND") {
            setActionError("Hồ sơ này đã được quản trị viên khác xử lý.");
            finish(1500);
        } else {
            setActionError(ERROR_MAP[code] || err?.error?.message || fallback);
        }
    };

    const handleAccept = () => {
        setConfirm({
            message: "Chấp nhận hồ sơ FaceID này? Khuôn mặt sẽ được đồng bộ để camera nhận diện.",
            onConfirm: async () => {
                setActionLoading(true);
                setActionError(null);
                try {
                    const res = await approveAvatarSubmission(faceProfileId);
                    if (res?.success) finish();
                } catch (err) {
                    handleError(err, "Không thể chấp nhận hồ sơ này.");
                } finally {
                    setActionLoading(false);
                }
            },
        });
    };

    const handleRevoke = async () => {
        const reason = revokeReason.trim();
        if (!reason) return;
        setActionLoading(true);
        setActionError(null);
        try {
            const res = await rejectAvatarSubmission(faceProfileId, reason);
            if (res?.success) finish();
        } catch (err) {
            handleError(err, "Không thể gỡ hồ sơ này.");
        } finally {
            setActionLoading(false);
        }
    };

    const images = detail?.images?.length
        ? detail.images
        : detail?.primaryImageFileId
            ? [{ mediaFileId: detail.primaryImageFileId, pose: "front", isPrimary: true }]
            : [];
    const activeUrl = activeImage ? imageUrls[activeImage] : undefined;
    const canAccept = detail?.status === "pending_review";
    const canRevoke = detail?.status === "pending_review" || detail?.status === "active";
    const reason = detail?.reviewReason || detail?.reviewMetadata?.rejectionReason;

    return (
        <>
        <ConfirmDialog
            isOpen={!!confirm}
            message={confirm?.message}
            onConfirm={() => { confirm?.onConfirm(); setConfirm(null); }}
            onCancel={() => setConfirm(null)}
        />
        {createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4">
            <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 max-w-2xl w-full max-h-[92vh] overflow-y-auto animate-fade-in-up">
                <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between bg-cloud-mist/50 sticky top-0 z-10">
                    <h3 className="font-bold text-midnight-indigo">Hồ sơ FaceID</h3>
                    <button onClick={onClose} aria-label="Đóng" className="text-slate-blue hover:text-midnight-indigo">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-5">
                    {actionError && (
                        <div data-ui-text="badge" className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs">{actionError}</div>
                    )}

                    {loadingDetail ? (
                        <div className="flex justify-center py-8">
                            <LoadingState compact />
                        </div>
                    ) : detail ? (
                        <>
                            {/* Ảnh các góc */}
                            {images.length === 0 ? (
                                <div data-ui-text="badge" className="h-48 bg-cloud-mist rounded-xl flex items-center justify-center text-xs text-slate-blue">Hồ sơ không có ảnh.</div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex justify-center">
                                        {activeUrl === undefined ? (
                                            <div className="w-64 h-64 bg-cloud-mist rounded-xl flex items-center justify-center">
                                                <Loader2 className="w-8 h-8 text-action-blue animate-spin" />
                                            </div>
                                        ) : activeUrl ? (
                                            <a href={activeUrl} target="_blank" rel="noreferrer">
                                                <img src={activeUrl} alt="Ảnh FaceID" className="w-64 h-64 object-cover rounded-xl border border-platinum-tint" />
                                            </a>
                                        ) : (
                                            <div data-ui-text="badge" className="w-64 h-64 bg-cloud-mist rounded-xl flex items-center justify-center text-xs text-slate-blue">Không thể tải ảnh</div>
                                        )}
                                    </div>
                                    {images.length > 1 && (
                                        <div className="flex flex-wrap justify-center gap-2">
                                            {images.map((img) => {
                                                const url = imageUrls[img.mediaFileId];
                                                const selected = img.mediaFileId === activeImage;
                                                return (
                                                    <button
                                                        key={img.mediaFileId}
                                                        type="button"
                                                        onClick={() => setActiveImage(img.mediaFileId)}
                                                        className={"flex flex-col items-center gap-1 rounded-xl p-1 border-2 transition-all " + (selected ? "border-action-blue" : "border-transparent hover:border-platinum-tint")}
                                                    >
                                                        {url ? (
                                                            <img src={url} alt={img.pose} className="w-14 h-14 object-cover rounded-lg" />
                                                        ) : (
                                                            <div className="w-14 h-14 bg-cloud-mist rounded-lg" />
                                                        )}
                                                        <span data-ui-text="badge" className="text-[10px] font-semibold text-slate-blue">{POSE_LABEL[img.pose] || img.pose}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Cờ trùng định danh */}
                            {(detail.status === "pending_review" || detail.status === "active") && (detail.flagReason || detail.flagMatches?.length > 0) && (
                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                                    <span data-ui-text="primary" className="text-xs font-bold text-amber-800 block">Lý do cần kiểm tra</span>
                                    <span className="text-xs text-amber-700 block">{detail.flagReason || "Hệ thống phát hiện điểm bất thường."}</span>
                                    {detail.flagMatches?.length > 0 && (
                                        <ul className="text-[11px] text-amber-700 list-disc pl-4">
                                            {detail.flagMatches.map((m, i) => (
                                                <li key={i}>
                                                    Góc {POSE_LABEL[m.pose] || m.pose}: giống định danh <span className="font-mono">{m.faceIdent}</span>
                                                    {typeof m.score === "number" ? ` (${Math.round(m.score * 100)}%)` : ""}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            )}

                            {/* Thông tin */}
                            <div className="grid grid-cols-2 gap-4 text-sm">
                                <div>
                                    <span className="text-xs text-slate-blue block">Họ tên</span>
                                    <span className="font-semibold text-midnight-indigo">{detail.userFullName || ""}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-slate-blue block">Email</span>
                                    <span className="font-semibold text-midnight-indigo break-all">{detail.userEmail || ""}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-slate-blue block">Mã định danh</span>
                                    <span className="font-semibold text-midnight-indigo">{detail.employeeCode || ""}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-slate-blue block">Khoa / phòng ban</span>
                                    <span className="font-semibold text-midnight-indigo">{detail.department?.departmentName || ""}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-slate-blue block">Trạng thái</span>
                                    <span data-ui-text="badge" className={"inline-flex text-[10px] px-2 py-0.5 rounded-full font-semibold " + statusOf(detail.status).badge}>
                                        {statusOf(detail.status).label}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-xs text-slate-blue block">Ngày đăng ký</span>
                                    <span className="font-semibold text-midnight-indigo">{fmtDateTime(detail.submittedAt)}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-slate-blue block">Nguồn</span>
                                    <span className="font-semibold text-midnight-indigo">{SOURCE_LABEL[detail.source] || detail.source || "—"}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-slate-blue block">Số ảnh</span>
                                    <span className="font-semibold text-midnight-indigo">{detail.sampleCount ?? images.length}</span>
                                </div>
                            </div>

                            <div className="text-xs text-slate-blue space-y-0.5">
                                <div>Đã xác nhận đồng ý: {detail.consentAt ? fmtDateTime(detail.consentAt) : "Chưa xác nhận"}</div>
                                {detail.serverCheck && detail.serverCheck !== "passed" && (
                                    <div className="text-amber-700">Kiểm tra máy chủ nhận diện: không thực hiện được ({detail.serverCheck}).</div>
                                )}
                                {detail.liveness === "passed" && <div>Kiểm tra người thật (quay đầu theo hướng dẫn): đạt</div>}
                                {detail.liveness === "failed" && (
                                    <div className="text-amber-700">Kiểm tra người thật (quay đầu theo hướng dẫn): không đạt — nên xem kỹ ảnh</div>
                                )}
                                {detail.liveness === "not_checked" && <div>Kiểm tra người thật: không áp dụng (ảnh do quản trị tải lên / 1 ảnh)</div>}
                            </div>

                            {(detail.status === "revoked" || detail.status === "rejected") && reason && (
                                <div className="p-3 bg-red-50 border border-red-200 rounded-xl">
                                    <span data-ui-text="primary" className="text-xs font-bold text-red-700 block">Lý do gỡ</span>
                                    <span className="text-xs text-red-600 mt-1 block">{reason}</span>
                                </div>
                            )}

                            {/* Hành động hậu kiểm */}
                            {(canAccept || canRevoke) && (
                                <div className="border-t border-platinum-tint pt-4 space-y-3">
                                    {showRevokeInput ? (
                                        <div className="space-y-2">
                                            <label className="block text-xs font-bold text-slate-blue uppercase">Lý do gỡ <span className="text-red-500">*</span></label>
                                            <textarea
                                                value={revokeReason}
                                                onChange={(e) => setRevokeReason(e.target.value)}
                                                maxLength={500}
                                                rows={3}
                                                className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue resize-none"
                                                placeholder="Lý do sẽ hiển thị cho người dùng khi họ quét lại (bắt buộc)"
                                            />
                                            <div className="text-xs text-steel-gray">{Array.from(revokeReason).length}/500</div>
                                            <div className="flex gap-2">
                                                <button
                                                    onClick={() => { setShowRevokeInput(false); setRevokeReason(""); }}
                                                    className="px-4 py-2 border border-platinum-tint bg-white text-slate-blue rounded-xl text-xs font-semibold"
                                                >
                                                    Hủy
                                                </button>
                                                <button
                                                    onClick={handleRevoke}
                                                    disabled={actionLoading || !revokeReason.trim() || Array.from(revokeReason).length > 500}
                                                    className="px-4 py-2 bg-red-500 text-white rounded-xl text-xs font-semibold disabled:opacity-40"
                                                >
                                                    {actionLoading ? "Đang xử lý..." : "Xác nhận gỡ"}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex gap-2">
                                            {canAccept && (
                                                <button
                                                    onClick={handleAccept}
                                                    disabled={actionLoading}
                                                    className="flex-1 py-2 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-semibold transition-all disabled:opacity-40"
                                                >
                                                    {actionLoading ? "Đang xử lý..." : "Chấp nhận"}
                                                </button>
                                            )}
                                            {canRevoke && (
                                                <button
                                                    onClick={() => setShowRevokeInput(true)}
                                                    disabled={actionLoading}
                                                    className="flex-1 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-semibold transition-all disabled:opacity-40"
                                                >
                                                    Gỡ
                                                </button>
                                            )}
                                        </div>
                                    )}
                                    <p className="text-[11px] text-steel-gray">Mọi thao tác được ghi nhật ký kiểm toán.</p>
                                </div>
                            )}
                        </>
                    ) : (
                        <p className="text-center text-sm text-slate-blue py-8">Không tìm thấy thông tin.</p>
                    )}
                </div>
            </div>
        </div>,
        document.body
        )}
        </>
    );
};

const BiometricSubmissionsReview = () => {
    const [submissions, setSubmissions] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);

    // Filter
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("active");
    const [deptFilter, setDeptFilter] = useState("");
    const [roleFilter, setRoleFilter] = useState("");
    const [classFilter, setClassFilter] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");

    // Pagination
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);

    // Detail modal
    const [selectedId, setSelectedId] = useState(null);

    // User profile detail modal state
    const [selectedUser, setSelectedUser] = useState(null);
    const [userDetail, setUserDetail] = useState(null);
    const [userDetailLoading, setUserDetailLoading] = useState(false);
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);

    const handleOpenUserDetail = async (userId, baseInfo) => {
        if (!userId) return;
        setSelectedUser(baseInfo);
        setUserDetail(null);
        setIsUserModalOpen(true);
        setUserDetailLoading(true);
        try {
            const res = await getUserById(userId);
            if (res?.success && res.data) {
                setUserDetail(res.data);
            }
        } catch (err) {
            console.error("Lỗi lấy chi tiết người dùng:", err);
        } finally {
            setUserDetailLoading(false);
        }
    };

    const closeUserModal = () => {
        setIsUserModalOpen(false);
        setSelectedUser(null);
        setUserDetail(null);
    };

    // Debounce search
    const debouncedSearch = useDebouncedValue(search);

    // Load departments
    useEffect(() => {
        (async () => {
            try {
                const res = await fetchAllPages(getDepartments);
                if (res?.success) setDepartments(res.data || []);
            } catch {}
        })();
    }, []);

    const fetchSubmissions = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = {
                page,
                limit,
                status: statusFilter || 'all',
                q: debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : undefined,
                departmentId: deptFilter || undefined,
                role: roleFilter || undefined,
                classId: classFilter || undefined,
                fromDate: fromDate || undefined,
                toDate: toDate || undefined,
            };
            const res = await getAvatarSubmissions(params);
            if (res?.success) {
                setSubmissions(res.data || []);
                setTotalPages(res.meta?.totalPages || 1);
                setTotal(res.meta?.total || (res.data?.length || 0));
            }
        } catch (err) {
            setError(err?.error?.message || "Không thể tải danh sách.");
        } finally {
            setLoading(false);
        }
    }, [page, limit, statusFilter, debouncedSearch, deptFilter, roleFilter, classFilter, fromDate, toDate]);

    // Lọc ngay trên danh sách đang hiển thị; BE chỉ tìm từ 2 ký tự nên 1 ký tự luôn lọc tại chỗ.
    const visibleSubmissions = useInstantFilter(
        submissions,
        search,
        search !== debouncedSearch || loading || search.trim().length < 2,
    );

    useEffect(() => {
        fetchSubmissions();
    }, [fetchSubmissions]);

    useEffect(() => {
        if (successMessage) {
            const t = setTimeout(() => setSuccessMessage(null), 3000);
            return () => clearTimeout(t);
        }
    }, [successMessage]);
    useEffect(() => {
        if (error) {
            const t = setTimeout(() => setError(null), 3000);
            return () => clearTimeout(t);
        }
    }, [error]);

    const handleRefresh = () => {
        setPage(1);
        fetchSubmissions();
    };

    const handleActionComplete = () => {
        setSuccessMessage("Thao tác thành công.");
        fetchSubmissions();
    };

    const classOptions = useMemo(() => {
        const map = new Map();
        submissions.forEach((sub) => {
            (sub.classSections || sub.user?.classSections || []).forEach((klass) => {
                const value = klass.id || klass.code;
                if (!value) return;
                const label = [klass.code, klass.name].filter(Boolean).join(" - ");
                map.set(value, label || value);
            });
        });
        return Array.from(map.entries())
            .map(([value, label]) => ({ value, label }))
            .sort((a, b) => a.label.localeCompare(b.label, "vi"));
    }, [submissions]);

    // Số đếm cạnh lựa chọn của từng ô lọc (mỗi ô đếm theo các bộ lọc khác).
    const submissionFilters = useMemo(() => ({
        q: debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : "",
        status: statusFilter,
        departmentId: deptFilter,
        role: roleFilter,
        classId: classFilter,
        fromDate,
        toDate,
    }), [debouncedSearch, statusFilter, deptFilter, roleFilter, classFilter, fromDate, toDate]);
    const submissionTotal = useCallback((f) => getAvatarSubmissions({
        page: 1,
        limit: 1,
        q: f.q || undefined,
        status: f.status || 'all',
        departmentId: f.departmentId || undefined,
        role: f.role || undefined,
        classId: f.classId || undefined,
        fromDate: f.fromDate || undefined,
        toDate: f.toDate || undefined,
    }).then(totalOf), []);
    const statusCounts = useFacetCounts(submissionFilters, "status", ["pending_review", "active", "revoked", "rejected", "all"], submissionTotal);
    const deptCounts = useFacetCounts(submissionFilters, "departmentId", departments.map((d) => d.id), submissionTotal);
    const roleCounts = useFacetCounts(submissionFilters, "role", ROLE_OPTIONS.map((r) => r.value), submissionTotal);
    const classCounts = useFacetCounts(submissionFilters, "classId", classOptions.map((c) => c.value), submissionTotal);

    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                    <span data-ui-text="badge" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-action-blue mb-2">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Định danh
                    </span>
                    <div className="flex items-center justify-between gap-3">
                        <h1 className="min-w-0 text-2xl font-bold text-midnight-indigo tracking-tight">Danh sách định danh</h1>
                        <RefreshButton
                            onClick={handleRefresh}
                            busy={loading}
                        />
                    </div>
                    <p className="max-w-4xl text-slate-blue text-sm mt-1">FaceID được tự động duyệt ngay khi người dùng quét xong. Hồ sơ trùng khuôn mặt người khác được gắn cờ để xem lại — gỡ hồ sơ không hợp lệ.</p>
                </div>
            </div>

            {successMessage && (
                <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm flex items-center gap-3">
                    <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{successMessage}</span>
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

            {/* Filter bar */}
            <FilterBar variant="card" className="bg-white p-4 rounded-2xl border border-platinum-tint shadow-sm-2 flex flex-wrap items-center gap-3">
                <FilterField label="Trạng thái"><FilterMultiSelect counts={statusCounts}
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                    className="px-3 py-2 border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:outline-none focus:border-action-blue bg-white"
                >
                    <option value="active">Đã đăng ký</option>
                    <option value="pending_review">Cần kiểm tra</option>
                    <option value="revoked">Bị gỡ (sau khi đăng ký)</option>
                    <option value="rejected">Bị gỡ (khi kiểm tra)</option>
                    <option value="all">Tất cả trạng thái</option>
                </FilterMultiSelect></FilterField>

                <FilterField label="Tìm kiếm"><input
                    type="text"
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    placeholder="Tìm kiếm..."
                    className="flex-1 min-w-[200px] px-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue"
                /></FilterField>

                <FilterField label="Khoa / phòng ban"><FilterMultiSelect counts={deptCounts}
                    value={deptFilter}
                    onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}
                    className="px-3 py-2 border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:outline-none focus:border-action-blue bg-white"
                >
                    <option value="">Tất cả khoa / phòng ban</option>
                    {departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.departmentName || d.name}</option>
                    ))}
                </FilterMultiSelect></FilterField>

                <FilterField label="Vai trò"><FilterMultiSelect counts={roleCounts}
                    value={roleFilter}
                    onChange={(e) => {
                        setRoleFilter(e.target.value);
                        setPage(1);
                    }}
                    className="px-3 py-2 border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:outline-none focus:border-action-blue bg-white"
                >
                    <option value="">Tất cả vai trò</option>
                    {ROLE_OPTIONS.map((role) => (
                        <option key={role.value} value={role.value}>{role.label}</option>
                    ))}
                </FilterMultiSelect></FilterField>

                <FilterField label="Lớp hành chính"><FilterMultiSelect counts={classCounts}
                    value={classFilter}
                    onChange={(e) => { setClassFilter(e.target.value); setPage(1); }}
                    className="px-3 py-2 border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:outline-none focus:border-action-blue bg-white"
                >
                    <option value="">Tất cả lớp</option>
                    {classOptions.map((klass) => (
                        <option key={klass.value} value={klass.value}>{klass.label}</option>
                    ))}
                </FilterMultiSelect></FilterField>

                <FilterField label="Từ ngày"><input
                    type="date"
                    value={fromDate}
                    max={toDate || undefined}
                    onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                    className="px-3 py-2 border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:outline-none focus:border-action-blue bg-white"
                /></FilterField>

                <FilterField label="Đến ngày"><input
                    type="date"
                    value={toDate}
                    min={fromDate || undefined}
                    onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                    className="px-3 py-2 border border-platinum-tint rounded-xl text-sm text-midnight-indigo focus:outline-none focus:border-action-blue bg-white"
                /></FilterField>

            </FilterBar>

            {/* Table */}
            <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 overflow-hidden">
                <div className="overflow-x-auto">
                    <ResponsiveTable className="w-full text-sm biometric-submissions-table">
<colgroup>
<col style={{ width: '8%' }} />
<col style={{ width: '15%' }} />
<col style={{ width: '19%' }} />
<col style={{ width: '13%' }} />
<col style={{ width: '12%' }} />
<col style={{ width: '12%' }} />
<col style={{ width: '9%' }} />
<col style={{ width: '12%' }} />
</colgroup>
                        <thead>
                            <tr className="bg-cloud-mist border-b border-platinum-tint">
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Gương mặt</th>
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Họ tên</th>
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Email</th>
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Mã định danh</th>
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Khoa / phòng ban</th>
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Trạng thái</th>
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Ngày đăng ký</th>
                                <th className="text-left px-4 py-3 text-[10px] font-bold text-slate-blue uppercase">Hành động</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && (!search.trim() || visibleSubmissions.length === 0) ? (
                                <tr>
                                    <td colSpan={8} className="px-4 py-12 text-center">
                                        <LoadingState compact />
                                    </td>
                                </tr>
                            ) : visibleSubmissions.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-blue">Không có hồ sơ nào.</td>
                                </tr>
                            ) : (
                                visibleSubmissions.map((sub) => (
                                    <tr key={sub.id || sub.faceProfileId} className="border-b border-platinum-tint/50 hover:bg-cloud-mist/50 transition-colors">
                                        <td className="px-4 py-3">
                                            <div
                                                onClick={() => handleOpenUserDetail(sub.user?.id || sub.userId || sub.id, sub.user || sub)}
                                                className="cursor-pointer transition-transform hover:scale-105 inline-block"
                                            >
                                                <UserAvatar
                                                    user={sub.user || sub}
                                                    name={sub.fullName || sub.user?.fullName}
                                                    className="w-9 h-9 rounded-full shrink-0 font-bold text-sm"
                                                />
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                onClick={() => handleOpenUserDetail(sub.user?.id || sub.userId || sub.id, sub.user || sub)}
                                                className="font-semibold text-midnight-indigo cursor-pointer hover:text-action-blue hover:underline transition-colors"
                                            >
                                                {sub.fullName || sub.user?.fullName || ""}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-slate-blue">{sub.email || sub.user?.email || ""}</td>
                                        <td className="px-4 py-3 text-slate-blue">{sub.employeeCode || ""}</td>
                                        <td className="px-4 py-3 text-slate-blue">{
                                            sub.department?.departmentName ||
                                            sub.department?.name ||
                                            sub.user?.department?.departmentName ||
                                            sub.user?.department?.name ||
                                            sub.departmentName ||
                                            sub.user?.departmentName ||
                                            departments.find(d => d.id === (sub.departmentId || sub.user?.departmentId))?.departmentName ||
                                            departments.find(d => d.id === (sub.departmentId || sub.user?.departmentId))?.name ||
                                            ""
                                        }</td>
                                        <td className="px-4 py-3">
                                            <span data-ui-text="badge" className={"inline-flex whitespace-nowrap text-[10px] px-2 py-0.5 rounded-full font-semibold " + statusOf(sub.status).badge}>
                                                {statusOf(sub.status).label}
                                            </span>
                                            {(sub.status === "pending_review" || sub.status === "active") && sub.flagReason && (
                                                <p data-ui-text="secondary" className="mt-1 text-[10px] leading-snug text-amber-700">{sub.flagReason}</p>
                                            )}
                                            {(sub.status === "revoked" || sub.status === "rejected") && sub.reviewReason && (
                                                <p data-ui-text="secondary" className="mt-1 text-[10px] leading-snug text-red-600 line-clamp-2">{sub.reviewReason}</p>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-slate-blue">
                                            {fmtDateTime(sub.submittedAt)}
                                            {sub.sampleCount > 1 && <span className="block text-[10px] text-steel-gray">{sub.sampleCount} ảnh · {SOURCE_LABEL[sub.source] || sub.source || ""}</span>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <button
                                                onClick={() => setSelectedId(sub.faceProfileId || sub.id)}
                                                className="px-3 py-1.5 border border-platinum-tint bg-white text-action-blue hover:bg-cloud-mist rounded-lg text-xs font-semibold transition-all"
                                            >
                                                Xem chi tiết
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </ResponsiveTable>
                </div>

                {/* Pagination */}
                {<PaginationRegion legacyVisible={totalPages > 1}><PaginationFooter
                        currentPage={page}
                        totalPages={totalPages}
                        totalItems={total}
                        pageSize={limit}
                        onPageChange={setPage}
                        itemLabel={"hồ sơ"}
                        loading={loading}
                     onPageSizeChange={size => { setLimit(size); setPage(1); }} /></PaginationRegion>}
            </div>

            {/* Detail modal */}
            {selectedId && (
                <BiometricSubmissionDetailModal
                    faceProfileId={selectedId}
                    onClose={() => setSelectedId(null)}
                    onActionComplete={handleActionComplete}
                />
            )}

            {/* User detail modal */}
            {isUserModalOpen && selectedUser && createPortal(
                <AnimatePresence>
                    <motion.div key="user-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-midnight-indigo/60 backdrop-blur-md"
                        onClick={closeUserModal}>
                        <motion.div key="user-modal" initial={{ opacity: 0, scale: 0.95, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 16 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]"
                            onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-between px-6 py-4 border-b border-platinum-tint bg-cloud-mist">
                                <h3 className="text-base font-extrabold text-midnight-indigo">Thông tin người dùng</h3>
                                <button onClick={closeUserModal} className="p-1.5 rounded-lg text-slate-400 hover:text-midnight-indigo hover:bg-slate-200 transition-colors">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            {(() => {
                                const d    = userDetail || selectedUser;
                                const name = d.fullName || d.full_name || 'Không có tên';
                                const email = d.email || 'Chưa cung cấp';
                                const phone = d.phoneNumber || d.phone_number || d.phone || 'Chưa cung cấp';
                                const dept  = d.department?.departmentName || d.department || d.departmentName || d.department?.name || 'Chưa cung cấp';
                                const code  = d.employeeCode || d.employee_code;
                                return (
                                    <div className="p-6 overflow-y-auto">
                                        <div className="flex flex-col items-center mb-6">
                                            {userDetailLoading ? (
                                                <div className="w-24 h-24 rounded-full border-4 border-cloud-mist bg-slate-100 flex items-center justify-center mb-4">
                                                    <Loader2 className="w-8 h-8 text-action-blue animate-spin" />
                                                </div>
                                            ) : (
                                                <UserAvatar user={userDetail || selectedUser} name={name}
                                                    className="w-24 h-24 rounded-full text-3xl mb-4 border-4 border-cloud-mist shadow-sm" />
                                            )}
                                            <h4 className="text-xl font-extrabold text-midnight-indigo text-center">{name}</h4>
                                            {code && <span data-ui-text="code" className="mt-1.5 text-[11px] font-mono text-slate-blue bg-cloud-mist px-2.5 py-0.5 rounded-full border border-platinum-tint">{code}</span>}
                                        </div>
                                        <div className="space-y-3">
                                            {[
                                                { icon: Briefcase, label: 'Phòng ban',     value: dept },
                                                { icon: Mail,      label: 'Email',          value: email },
                                                { icon: Phone,     label: 'Số điện thoại', value: phone },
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

export default BiometricSubmissionsReview;
