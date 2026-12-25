import LoadingState from '../../components/common/LoadingState';
import FilterBar from '../../components/common/FilterBar';
import PageHeading from '../../components/common/PageHeading';
import { AlertTriangle, CheckCircle, ChevronDown, GripVertical, Key, LayoutList, Plus, Save, Search, Shield, Table2, Trash2, UserCog, Loader2 } from 'lucide-react';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import PermissionMatrix from './PermissionMatrix';
import { hasPermission } from '../../utils/permissionUtils';
import { pageCls } from '../../components/common/uiClasses';
import './RolePermissionManagement.css';

import { createPortal } from 'react-dom';
import {
    getRoles, getPermissions, getRolePermissions,
    assignRolePermissions, revokeRolePermission, createRole, deleteRole
} from '../../service/permissionServices';
import { describePermission, isBuiltInRole, revokeOrder } from '../../config/permissionVisibility';
import { PERMISSION_DEPENDENCIES } from '../../config/permissionDependencies';

const TAG_CLASS = {
    required: 'bg-blue-50 text-action-blue border-blue-200',
    reserved: 'bg-slate-100 text-slate-700 border-slate-200',
    inactive: 'bg-slate-100 text-slate-700 border-slate-200',
    unused: 'bg-slate-100 text-slate-700 border-slate-200',
    off: 'bg-amber-50 text-amber-800 border-amber-200',
    'no-screen': 'bg-amber-50 text-amber-800 border-amber-200',
};

const VIEWS = [
    { key: 'all', label: 'Tất cả' },
    { key: 'menu', label: 'Trong menu vai trò' },
    { key: 'granted', label: 'Đã cấp' },
    { key: 'missing', label: 'Chưa cấp' },
];
const MAX_SCREENS = 3;

// [FIX] Bổ sung đầy đủ moduleCode thật — đọc trực tiếp từ dữ liệu seed thật
// (migrations/*.ts, cột module_code bảng permissions) + MODULE_CODE_ALLOWLIST
// (accounts/constants/permission-module-allowlist.constant.ts, danh sách validate khi tạo
// permission mới). Giữ nguyên 20 key cũ (không xóa — 1 số như 'zone_management' có thể vẫn
// khớp permission cũ chưa kiểm hết), chỉ THÊM các moduleCode thật còn thiếu.
export const MODULE_TRANSLATIONS = {
    'system_management': 'Quản trị hệ thống',
    'gate_access': 'Kiểm soát ra vào',
    'GATE_ACCESS': 'Kiểm soát ra vào',
    'user_management': 'Quản lý người dùng',
    'device_management': 'Quản lý thiết bị',
    'role_management': 'Quản lý phân quyền',
    'attendance_management': 'Quản lý điểm danh',
    'meeting_management': 'Quản lý phòng họp',
    'CLASSROOM': 'Lớp học',
    'classroom': 'Lớp học',
    'guest-access': 'Khách mời cuộc họp',
    'hgvision': 'Camera HGVision',
    'live-meeting': 'Cuộc họp trực tiếp',
    'meeting': 'Cuộc họp',
    'zone_management': 'Quản lý khu vực',
    'iot': 'Thiết bị IoT / Camera',
    'ivss': 'Hệ thống Camera (IVSS)',
    'anpr': 'Nhận diện biển số (ANPR)',
    'alerts': 'Cảnh báo an ninh',
    'meetings': 'Phòng họp & Đặt lịch',
    'reports': 'Báo cáo thống kê',
    'visitors': 'Quản lý khách',
    'accounts': 'Quản lý tài khoản',
    'recording': 'Ghi âm / Ghi hình',
    'face': 'Nhận diện khuôn mặt',
    'departments': 'Quản lý phòng ban',
    'media': 'Quản lý phương tiện',
    'other': 'Các quyền khác',
    // Xác nhận thật qua seed migrations (module_code cột permissions):
    'audit': 'Nhật ký hệ thống',
    'face_access': 'Nhận diện khuôn mặt (kiểm soát ra vào)',
    'rooms': 'Quản lý phòng họp',
    'campus_dashboard': 'Bảng điều khiển tổng quan',
    'attendance': 'Điểm danh',
    'scheduling': 'Lịch đặt phòng',
    'minutes': 'Biên bản họp',
    'notifications': 'Thông báo',
    'analytics': 'Thống kê phân tích',
    'transcription': 'Lời thoại cuộc họp',
    'zones': 'Quản lý khu vực',
    // Xác nhận thật qua MODULE_CODE_ALLOWLIST (validator tạo permission mới):
    'auth': 'Hệ thống xác thực',
    'meeting_requests': 'Yêu cầu đặt phòng họp',
    'approvals': 'Phê duyệt',
    'presence': 'Hiện diện (Presence)',
    'utilization': 'Tỷ lệ sử dụng phòng',
    'live_meeting': 'Cuộc họp trực tiếp',
    'administration': 'Quản trị hệ thống',
    'admin': 'Quản trị',
    'internal': 'Nội bộ hệ thống',
    'system': 'Hệ thống'
};

export const PERMISSION_NAME_TRANSLATIONS = {
    'report.security_alert.export': 'Xuất báo cáo sự kiện an ninh',
    'report.vehicle.export': 'Xuất báo cáo phương tiện',
    'report.gate_access.export': 'Xuất báo cáo ra vào khuôn viên',
    'report.room_utilization.export': 'Xuất báo cáo sử dụng phòng họp',
    'report.meeting_activity.export': 'Xuất báo cáo hoạt động cuộc họp',
    'gate.access.alert.handle': 'Xử lý cảnh báo ra vào cổng',
    'gate.access.monitor': 'Trực giám sát cổng ra vào',
    'gate.access.read': 'Xem nhật ký ra vào cổng',
    'gate_access.stats.read': 'Xem thống kê lưu lượng phương tiện',
    'gate_access.history.read_all': 'Xem lịch sử ra vào cổng của nhân sự khác',
    'class.attendance.stats.read': 'Xem thống kê chuyên cần lớp học',
    'class.attendance.manage': 'Quản lý điểm danh lớp học',
    'class.attendance.export': 'Xuất bảng chuyên cần lớp học',
    'class.attendance.read.self': 'Xem chuyên cần cá nhân',
    'class.attendance.read.all': 'Xem chuyên cần mọi lớp học (không giới hạn lớp mình dạy)'
};

const ROLE_TRANSLATIONS = {
    'SYSTEM_ADMIN': 'Quản trị hệ thống',
    'BUSINESS_ADMIN': 'Quản trị doanh nghiệp',
    'MANAGER': 'Quản lý',
    'EMPLOYEE': 'Cán bộ, viên chức',
    'TEACHER': 'Giảng viên',
    'STUDENT': 'Sinh viên',
    'GUARD': 'Bảo vệ'
};

const getDisplayRoleName = (role) => {
    const roleCode = (role?.roleCode || role?.role_code || '').toUpperCase();
    return ROLE_TRANSLATIONS[roleCode] || role?.roleName || role?.role_name || role?.name || roleCode || 'Vai trò';
};

const getDisplayPermissionName = (permission) => {
    return PERMISSION_NAME_TRANSLATIONS[permission?.permissionCode] || permission?.permissionName || permission?.permissionCode || 'Quyền';
};

// Thứ tự mặc định: role quyền cao lên trên; role tự tạo xếp sau, theo tên.
const ROLE_PRIORITY = ['SYSTEM_ADMIN', 'BUSINESS_ADMIN', 'MANAGER', 'TEACHER', 'GUARD', 'EMPLOYEE', 'STUDENT'];

// BE chưa có cột thứ tự cho role → thứ tự kéo thả lưu theo trình duyệt (danh sách role id).
const ROLE_ORDER_STORAGE_KEY = 'rolePermission.roleOrder';

const loadSavedRoleOrder = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(ROLE_ORDER_STORAGE_KEY));
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
};

const saveRoleOrder = (roles) => {
    try {
        localStorage.setItem(ROLE_ORDER_STORAGE_KEY, JSON.stringify(roles.map(r => r.id)));
    } catch {}
};

const sortRoles = (roles) => {
    const defaultRank = (role) => {
        const idx = ROLE_PRIORITY.indexOf((role.roleCode || '').toUpperCase());
        return idx === -1 ? ROLE_PRIORITY.length : idx;
    };
    const byDefault = [...roles].sort((a, b) =>
        defaultRank(a) - defaultRank(b) || getDisplayRoleName(a).localeCompare(getDisplayRoleName(b), 'vi')
    );
    // Role đã từng được kéo thả giữ vị trí đã lưu; role mới (chưa có trong thứ tự đã lưu) nối phía sau.
    const saved = loadSavedRoleOrder();
    const savedIndex = (role) => {
        const idx = saved.indexOf(role.id);
        return idx === -1 ? saved.length + byDefault.indexOf(role) : idx;
    };
    return byDefault.sort((a, b) => savedIndex(a) - savedIndex(b));
};

// Mỗi item cần useDragControls riêng để chỉ kéo bằng tay nắm, click vào thẻ vẫn là chọn role.
const RoleListItem = ({ role, isSelected, onSelect, onDelete }) => {
    const dragControls = useDragControls();
    return (
        <Reorder.Item
            value={role}
            dragListener={false}
            dragControls={dragControls}
            onClick={() => onSelect(role)}
            className={`relative p-4 pl-3 rounded-xl border cursor-pointer transition-colors flex gap-2 ${
                isSelected
                ? 'border-action-blue bg-action-blue/10 ring-2 ring-action-blue/30 shadow-sm'
                : 'border-platinum-tint bg-white hover:border-action-blue/50 hover:bg-cloud-mist/20'
            }`}
        >
            {isSelected && <span className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-action-blue" />}
            <button
                type="button"
                onPointerDown={(e) => dragControls.start(e)}
                onClick={(e) => e.stopPropagation()}
                className="self-center p-1 -ml-1 text-slate-blue/50 hover:text-action-blue cursor-grab active:cursor-grabbing touch-none"
                title="Kéo để đổi vị trí"
            >
                <GripVertical className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start mb-1">
                    <h3 className={`font-bold text-sm ${isSelected ? 'text-action-blue' : 'text-midnight-indigo'}`}>{getDisplayRoleName(role)}</h3>
                    <div className="flex items-center gap-1">
                        {!role.isSystemRole && (
                            <button
                                onClick={(e) => onDelete(role, e)}
                                className="p-1 text-slate-blue hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                                title="Xóa vai trò"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>
                <p className="text-xs text-slate-blue font-mono mb-2">{role.roleCode}</p>
                <p className="text-xs text-slate-blue line-clamp-2">{role.description || 'Không có mô tả'}</p>
            </div>
        </Reorder.Item>
    );
};

const apiErrorMessage = (error, fallback) => {
    const message = error?.error?.message || error?.message;
    return Array.isArray(message) ? message.join(' ') : (typeof message === 'string' && message ? message : fallback);
};

// Both catalog APIs support at most 100 items per page.
const loadCatalog = async (fetchPage) => {
    const items = [];
    let page = 1;
    let totalPages = 1;
    do {
        const response = await fetchPage({ page, limit: 100 });
        if (!response?.success || !Array.isArray(response.data)) {
            throw response || new Error('Máy chủ trả dữ liệu không hợp lệ.');
        }
        items.push(...response.data);
        totalPages = Number(response.meta?.totalPages) || 1;
        page += 1;
    } while (page <= totalPages);
    return [...new Map(items.map(item => [item.id, item])).values()];
};

const moduleLabel = (code) => MODULE_TRANSLATIONS[code] || code;

const RolePermissionManagement = () => {
    // Chế độ xem ghi trên URL (?view=matrix) để back/forward và chia sẻ link được.
    // Ma trận chỉ dành cho tài khoản có quyền quản lý phân quyền (giữ như màn cũ).
    const [searchParams, setSearchParams] = useSearchParams();
    const canViewMatrix = hasPermission('admin.manage_permissions');
    const view = canViewMatrix && searchParams.get('view') === 'matrix' ? 'matrix' : 'role';
    const setView = (v) => setSearchParams(v === 'matrix' ? { view: 'matrix' } : {}, { replace: false });
    const [matrixReloadKey, setMatrixReloadKey] = useState(0);
    // Data states
    const [roles, setRoles] = useState([]);
    const [permissions, setPermissions] = useState([]);
    const [selectedRole, setSelectedRole] = useState(null);
    const [rolePermissions, setRolePermissions] = useState([]); // IDs of permissions for the selected role
    const [originalRolePermissions, setOriginalRolePermissions] = useState([]); // IDs as loaded from server, used to diff on save
    
    // UI states
    const [loading, setLoading] = useState(true);
    const [permissionsLoading, setPermissionsLoading] = useState(false);
    const [permissionsReady, setPermissionsReady] = useState(false);
    const [catalogError, setCatalogError] = useState(null);
    const catalogRequest = useRef(0);
    const roleRequest = useRef(0);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [permissionView, setPermissionView] = useState('all');
    const [collapsedModules, setCollapsedModules] = useState(() => new Set());
    const toggleCollapse = (module) => setCollapsedModules(prev => {
        const next = new Set(prev);
        next.has(module) ? next.delete(module) : next.add(module);
        return next;
    });


    // Modal states
    const [isCreateRoleOpen, setIsCreateRoleOpen] = useState(false);
    const [createForm, setCreateForm] = useState({
        roleCode: '',
        roleName: '',
        description: ''
    });
    
    // Delete states
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [roleToDelete, setRoleToDelete] = useState(null);
    const [isDeletingRole, setIsDeletingRole] = useState(false);

    const fetchData = useCallback(async () => {
        const requestId = ++catalogRequest.current;
        setLoading(true);
        setCatalogError(null);
        try {
            const [nextRoles, nextPermissions] = await Promise.all([
                loadCatalog(getRoles),
                loadCatalog(getPermissions)
            ]);
            if (requestId !== catalogRequest.current) return;
            setRoles(sortRoles(nextRoles));
            setPermissions(nextPermissions);
            setCatalogError(null);
        } catch (err) {
            if (requestId === catalogRequest.current) {
                setCatalogError(apiErrorMessage(err, 'Không tải được danh sách vai trò và quyền. Vui lòng thử lại.'));
            }
        } finally {
            if (requestId === catalogRequest.current) setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
        return () => {
            catalogRequest.current += 1;
            roleRequest.current += 1;
        };
    }, [fetchData]);


    // Handle selecting a role
    const handleSelectRole = async (role) => {
        const requestId = ++roleRequest.current;
        setSelectedRole(role);
        setPermissionsLoading(true);
        setPermissionsReady(false);
        setRolePermissions([]);
        setOriginalRolePermissions([]);
        setError(null);
        setSuccessMessage(null);
        try {
            const res = await getRolePermissions(role.id);
            if (requestId !== roleRequest.current) return;
            if (!res?.success || !Array.isArray(res.data)) throw res;
            const assignedIds = res.data.map(p => p.permissionId || p.id);
            setRolePermissions(assignedIds);
            setOriginalRolePermissions(assignedIds);
            setPermissionsReady(true);
        } catch (err) {
            if (requestId === roleRequest.current) {
                setError(apiErrorMessage(err, 'Không thể tải danh sách quyền của vai trò này.'));
            }
        } finally {
            if (requestId === roleRequest.current) setPermissionsLoading(false);
        }
    };

    // Mặc định chọn vai trò đầu tiên khi vào trang (giống Nhóm camera).
    useEffect(() => {
        if (!selectedRole && roles.length > 0) handleSelectRole(roles[0]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [roles]);

    const infoById = useMemo(
        () => new Map(permissions.map(p => [p.id, describePermission(p, selectedRole?.roleCode)])),
        [permissions, selectedRole?.roleCode],
    );

    // Handle toggling a permission checkbox.
    // Enforces a one-way dependency: ticking a "write" permission auto-ticks its required "read"
    // permission (if declared in PERMISSION_DEPENDENCIES); unticking a "read" permission is blocked
    // while a still-ticked "write" permission depends on it. Read-only grants remain unaffected.
    const handleTogglePermission = (permissionId) => {
        const target = permissions.find(p => p.id === permissionId);
        const isCurrentlyChecked = rolePermissions.includes(permissionId);
        const info = target && infoById.get(permissionId);
        if (info && !(isCurrentlyChecked ? info.canRevoke : info.canGrant || originalRolePermissions.includes(permissionId))) return;

        if (!isCurrentlyChecked) {
            const deps = (target && PERMISSION_DEPENDENCIES[target.permissionCode]) || [];
            const depIds = deps
                .map(code => permissions.find(p => p.permissionCode === code)?.id)
                .filter(id => id && !rolePermissions.includes(id));
            if (depIds.length > 0) {
                setError(null);
                setSuccessMessage(`Đã tự động thêm ${depIds.length} quyền xem cần thiết cho "${getDisplayPermissionName(target)}".`);
            }
            setRolePermissions(prev => [...prev, permissionId, ...depIds]);
            return;
        }

        const blockedBy = target && rolePermissions
            .filter(id => id !== permissionId)
            .map(id => permissions.find(p => p.id === id))
            .find(p => p && PERMISSION_DEPENDENCIES[p.permissionCode]?.includes(target.permissionCode));
        if (blockedBy) {
            setSuccessMessage(null);
            setError(`Không thể gỡ "${getDisplayPermissionName(target)}" vì "${getDisplayPermissionName(blockedBy)}" đang được chọn và cần quyền này. Hãy gỡ "${getDisplayPermissionName(blockedBy)}" trước.`);
            return;
        }

        setRolePermissions(prev => prev.filter(id => id !== permissionId));
    };

    // Ô "chọn tất cả" của 1 nhóm quyền — cùng ràng buộc với handleTogglePermission:
    // chọn → kèm quyền xem phụ thuộc (có thể thuộc nhóm khác); bỏ chọn → giữ lại quyền xem
    // mà 1 quyền thao tác ở NGOÀI nhóm vẫn đang cần.
    const handleToggleModule = (modulePermissions) => {
        const grantable = modulePermissions.filter(p => infoById.get(p.id).canGrant);
        const allChecked = grantable.length === 0 || grantable.every(p => rolePermissions.includes(p.id));
        const ids = (allChecked ? modulePermissions.filter(p => infoById.get(p.id).canRevoke) : grantable).map(p => p.id);

        if (!allChecked) {
            const depIds = modulePermissions
                .flatMap(p => PERMISSION_DEPENDENCIES[p.permissionCode] || [])
                .map(code => permissions.find(p => p.permissionCode === code)?.id)
                .filter(id => id && !ids.includes(id) && !rolePermissions.includes(id));
            const uniqueDepIds = [...new Set(depIds)];
            setError(null);
            setSuccessMessage(uniqueDepIds.length > 0
                ? `Đã tự động thêm ${uniqueDepIds.length} quyền xem cần thiết ở nhóm khác.`
                : null);
            setRolePermissions(prev => [...new Set([...prev, ...ids, ...uniqueDepIds])]);
            return;
        }

        const remaining = rolePermissions
            .filter(id => !ids.includes(id))
            .map(id => permissions.find(p => p.id === id))
            .filter(Boolean);
        const blocked = modulePermissions.filter(target =>
            remaining.some(p => PERMISSION_DEPENDENCIES[p.permissionCode]?.includes(target.permissionCode))
        );
        if (blocked.length > 0) {
            setSuccessMessage(null);
            setError(`Giữ lại ${blocked.map(p => `"${getDisplayPermissionName(p)}"`).join(', ')} vì quyền ở nhóm khác đang cần.`);
        } else {
            setError(null);
        }
        const blockedIds = blocked.map(p => p.id);
        setRolePermissions(prev => prev.filter(id => !ids.includes(id) || blockedIds.includes(id)));
    };

    // Save assigned permissions: diff against the originally loaded set so
    // unchecked permissions are actually revoked (POST only ever adds, never removes).
    const handleSavePermissions = async () => {
        if (!selectedRole || !permissionsReady || catalogError) return;
        setSaving(true);
        setError(null);
        setSuccessMessage(null);
        try {
            const toAdd = rolePermissions.filter(id => !originalRolePermissions.includes(id));
            const toRemove = originalRolePermissions.filter(id => !rolePermissions.includes(id));

            if (toAdd.length === 0 && toRemove.length === 0) {
                setSuccessMessage('Không có thay đổi nào để lưu.');
                return;
            }

            // Chỉ gửi quyền mới thêm: một quyền cũ đã ngừng dùng không được làm hỏng cả lượt lưu.
            if (toAdd.length > 0) {
                await assignRolePermissions(selectedRole.id, toAdd);
            }

            // Máy chủ gỡ từng quyền một và kiểm tra ràng buộc "thao tác cần xem" mỗi lần, nên phải gỡ
            // lần lượt, quyền thao tác trước. Một quyền gỡ lỗi không chặn các quyền còn lại.
            const failedRevokes = [];
            for (const permission of revokeOrder(permissions.filter(p => toRemove.includes(p.id)))) {
                try {
                    await revokeRolePermission(selectedRole.id, permission.id);
                } catch (reason) {
                    failedRevokes.push(apiErrorMessage(reason, 'Lỗi không xác định'));
                }
            }

            // Re-sync from server so the UI always reflects real DB state,
            // especially permissions whose revoke was blocked and must show checked again.
            const refreshed = await getRolePermissions(selectedRole.id);
            if (refreshed?.success) {
                const assignedIds = (refreshed.data || []).map(p => p.permissionId || p.id);
                setRolePermissions(assignedIds);
                setOriginalRolePermissions(assignedIds);
            }

            if (failedRevokes.length > 0) {
                setError(`Đã lưu một phần. Không thể gỡ ${failedRevokes.length} quyền: ${failedRevokes.join('; ')}`);
            } else {
                setSuccessMessage(`Đã cập nhật quyền cho vai trò ${getDisplayRoleName(selectedRole)}.`);
            }
            setMatrixReloadKey(k => k + 1);
        } catch (err) {
            setError(err?.error?.message || err?.message || 'Lỗi khi lưu phân quyền.');
        } finally {
            setSaving(false);
        }
    };

    // Create Role
    const handleCreateRoleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccessMessage(null);
        try {
            const res = await createRole(createForm);
            if (res?.success) {
                setSuccessMessage('Tạo vai trò mới thành công!');
                setIsCreateRoleOpen(false);
                setCreateForm({ roleCode: '', roleName: '', description: '' });
                fetchData();
            } else {
                setError(res?.message || 'Tạo vai trò thất bại.');
            }
        } catch (err) {
            setError(apiErrorMessage(err, 'Lỗi tạo vai trò.'));
        }
    };

    // Delete Role
    const handleDeleteClick = (role, e) => {
        e.stopPropagation(); // Prevent selecting the role
        setRoleToDelete(role);
        setIsDeleteModalOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!roleToDelete) return;
        setIsDeletingRole(true);
        setError(null);
        setSuccessMessage(null);
        try {
            const res = await deleteRole(roleToDelete.id);
            if (res?.success) {
                setSuccessMessage(`Đã xóa vai trò ${getDisplayRoleName(roleToDelete)} thành công.`);
                setIsDeleteModalOpen(false);
                if (selectedRole?.id === roleToDelete.id) {
                    setSelectedRole(null);
                    setRolePermissions([]);
                    setOriginalRolePermissions([]);
                }
                fetchData();
            } else {
                setError(res?.message || 'Không thể xóa vai trò.');
            }
        } catch (err) {
            setError(apiErrorMessage(err, 'Lỗi kết nối khi xóa vai trò.'));
        } finally {
            setIsDeletingRole(false);
            setRoleToDelete(null);
        }
    };

    const matches = (p) => {
        const q = searchTerm.trim().toLowerCase();
        return !q || getDisplayPermissionName(p).toLowerCase().includes(q) || p.permissionCode.toLowerCase().includes(q)
            || infoById.get(p.id).screens.some(label => label.toLowerCase().includes(q));
    };
    // Vừa bật/tắt mà chưa lưu thì dòng vẫn ở lại danh sách "Đã cấp" / "Chưa cấp" để còn sửa lại.
    const inView = {
        all: () => true,
        menu: (p) => infoById.get(p.id).inMenu,
        granted: (p) => rolePermissions.includes(p.id) || originalRolePermissions.includes(p.id),
        missing: (p) => !rolePermissions.includes(p.id) || !originalRolePermissions.includes(p.id),
    };
    const customRole = Boolean(selectedRole) && !isBuiltInRole(selectedRole.roleCode);
    const views = VIEWS.filter(v => v.key !== 'menu' || !customRole);
    const activeView = views.some(v => v.key === permissionView) ? permissionView : 'all';
    const groupedPermissions = permissions.filter(p => matches(p) && inView[activeView](p)).reduce((acc, curr) => {
        (acc[curr.moduleCode || 'other'] ||= []).push(curr);
        return acc;
    }, {});
    const filteredModules = Object.keys(groupedPermissions).sort((a, b) => moduleLabel(a).localeCompare(moduleLabel(b), 'vi'));

    const addedCount = rolePermissions.filter(id => !originalRolePermissions.includes(id)).length;
    const removedCount = originalRolePermissions.filter(id => !rolePermissions.includes(id)).length;
    const isDirty = rolePermissions.length !== originalRolePermissions.length
        || rolePermissions.some(id => !originalRolePermissions.includes(id));

    const switchRole = (role) => {
        if (selectedRole?.id === role.id) return true;
        if (isDirty && !window.confirm(`Vai trò ${getDisplayRoleName(selectedRole)} có thay đổi chưa lưu. Bỏ thay đổi và chuyển sang ${getDisplayRoleName(role)}?`)) return false;
        handleSelectRole(role);
        return true;
    };

    // Bấm tên vai trò trên ma trận → sang chế độ sửa vai trò đó.
    const handleEditFromMatrix = (role) => {
        if (switchRole(role)) setView('role');
    };

    const tabClass = (active) => `inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
        active ? 'bg-white text-action-blue shadow-sm' : 'text-slate-blue hover:text-midnight-indigo'}`;

    return (
        <div data-page-surface="wide" className={`${pageCls} role-permission-page min-h-full flex flex-col animate-fade-in-up`}>
            <div className="border-b border-platinum-tint pb-5">
                <div>
                    <PageHeading badge="Phân quyền" icon={<UserCog className="w-6 h-6 text-action-blue" />} className="text-xl font-bold text-midnight-indigo flex items-center gap-2.5">
                        Vai trò & Phân quyền
                    </PageHeading>
                    <p data-page-description className="text-xs text-slate-blue mt-1">
                        {view === 'matrix'
                            ? 'Xem toàn bộ quyền của mọi vai trò. Bấm tên vai trò trên đầu cột để sửa.'
                            : 'Cấu hình các vai trò và gán quyền chi tiết cho từng vai trò trong hệ thống.'}
                    </p>
                </div>
            </div>

            {canViewMatrix && (
                <div className="role-permission-view-switch flex flex-wrap items-center gap-3">
                    <div role="tablist" aria-label="Chế độ xem" className="inline-flex rounded-xl bg-cloud-mist p-1">
                        <button type="button" role="tab" aria-selected={view === 'role'} className={tabClass(view === 'role')} onClick={() => setView('role')}>
                            <LayoutList className="w-4 h-4" /> Theo vai trò
                        </button>
                        <button type="button" role="tab" aria-selected={view === 'matrix'} className={tabClass(view === 'matrix')} onClick={() => setView('matrix')}>
                            <Table2 className="w-4 h-4" /> Ma trận tổng quan
                        </button>
                    </div>
                    {view === 'matrix' && isDirty && (
                        <span className="text-xs font-semibold text-amber-600">Vai trò {getDisplayRoleName(selectedRole)} có thay đổi chưa lưu</span>
                    )}
                </div>
            )}

            {(catalogError || error) && (
                <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-start animate-fade-in-up">
                    <AlertTriangle className="w-5 h-5 mr-3 mt-0.5 flex-shrink-0" />
                    <p className="text-sm flex-1">{catalogError || error}</p>
                    <button type="button" className="text-sm font-semibold underline" onClick={() => {
                        if (catalogError || !selectedRole) fetchData();
                        else handleSelectRole(selectedRole);
                    }}>Tải lại dữ liệu</button>
                </div>
            )}
            
            {successMessage && (
                <div className="mb-6 p-4 bg-green-50 border border-green-200 text-green-700 rounded-xl flex items-start animate-fade-in-up">
                    <CheckCircle className="w-5 h-5 mr-3 mt-0.5 flex-shrink-0" />
                    <p className="text-sm font-medium">{successMessage}</p>
                </div>
            )}

            {view === 'matrix' ? (
                loading ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-slate-blue"><LoadingState compact label="Đang tải…" /></div>
                ) : !catalogError && (
                    <PermissionMatrix
                        roles={roles}
                        permissions={permissions}
                        searchTerm={searchTerm}
                        reloadKey={matrixReloadKey}
                        onEditRole={handleEditFromMatrix}
                        roleLabel={getDisplayRoleName}
                        permissionLabel={getDisplayPermissionName}
                        moduleLabel={moduleLabel}
                        onSearchTermChange={setSearchTerm}
                    />
                )
            ) : (
            <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0 animate-fade-in-up delay-100">
                {/* ROLES LIST PANE */}
                <div className="w-full lg:w-1/3 flex flex-col min-h-0 bg-white rounded-2xl shadow-sm-1 border border-platinum-tint overflow-hidden">
                    <div className="p-4 border-b border-platinum-tint bg-cloud-mist/30 flex justify-between items-center">
                        <h2 className="font-bold text-midnight-indigo flex items-center">
                            <Shield className="w-5 h-5 mr-2 text-action-blue" />
                            Vai trò hệ thống
                        </h2>
                        <button
                            onClick={() => setIsCreateRoleOpen(true)}
                            className="p-1.5 bg-action-blue text-white rounded-lg hover:bg-glacier-blue transition-colors"
                            title="Tạo vai trò mới"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                    
                    {loading ? (
                        <div className="flex-1 overflow-y-auto p-4 space-y-3">
                            {Array(4).fill(0).map((_, idx) => (
                                <div key={idx} className="h-16 bg-cloud-mist rounded-xl animate-pulse"></div>
                            ))}
                        </div>
                    ) : roles.length === 0 ? (
                        <div className="flex-1 p-4 text-center py-8 text-slate-blue text-sm">Chưa có vai trò nào.</div>
                    ) : (
                        <Reorder.Group
                            axis="y"
                            values={roles}
                            onReorder={(next) => { setRoles(next); saveRoleOrder(next); }}
                            layoutScroll
                            className="flex-1 overflow-y-auto p-4 space-y-3"
                        >
                            {roles.map(role => (
                                <RoleListItem
                                    key={role.id}
                                    role={role}
                                    isSelected={selectedRole?.id === role.id}
                                    onSelect={switchRole}
                                    onDelete={handleDeleteClick}
                                />
                            ))}
                        </Reorder.Group>
                    )}
                </div>

                {/* PERMISSIONS MATRIX PANE */}
                {/* Cột quyền không tự kéo cao hàng: chiều cao = cột vai trò, phần dư cuộn bên trong. */}
                <div className="w-full lg:w-2/3 relative min-h-[24rem]">
                <div className="w-full lg:absolute lg:inset-0 flex flex-col min-h-0 h-full bg-white rounded-2xl shadow-sm-1 border border-platinum-tint overflow-hidden">
                    {selectedRole ? (
                        <>
                            <div className="p-4 border-b border-platinum-tint bg-cloud-mist/30 flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
                                <div className="min-w-0">
                                    <h2 className="font-bold text-midnight-indigo flex items-center">
                                        <Key className="w-5 h-5 mr-2 text-action-blue" />
                                        Phân quyền: {getDisplayRoleName(selectedRole)}
                                    </h2>
                                    <p className="text-xs text-slate-blue mt-1" aria-live="polite">
                                        {isDirty ? `Chưa lưu: thêm ${addedCount}, gỡ ${removedCount} quyền` : `Đang có ${rolePermissions.length}/${permissions.length} quyền`}
                                    </p>
                                </div>
                                <div className="flex gap-3 w-full sm:w-auto">
                                    <FilterBar variant="inline" className="relative flex-1 min-w-0 sm:flex-none">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-blue" />
                                        <input 
                                            type="text" 
                                            placeholder="Tìm quyền..." 
                                            value={searchTerm}
                                            onChange={(e) => setSearchTerm(e.target.value)}
                                            className="w-full sm:w-48 pl-9 pr-3 py-2 border border-platinum-tint rounded-xl text-sm focus:outline-none focus:border-action-blue bg-white"
                                        />
                                    </FilterBar>
                                    <button
                                        onClick={handleSavePermissions}
                                        disabled={saving || permissionsLoading || !permissionsReady || Boolean(catalogError)}
                                        className="inline-flex shrink-0 items-center px-4 py-2 bg-action-blue text-white rounded-xl text-sm font-semibold whitespace-nowrap hover:bg-glacier-blue transition-all shadow-sm disabled:opacity-50"
                                    >
                                        {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                                        Lưu cấu hình
                                    </button>
                                </div>
                            </div>
                            
                            <div className="px-4 sm:px-6 pt-3 space-y-2">
                                <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc quyền">
                                    {views.map(v => (
                                        <button key={v.key} type="button" aria-pressed={activeView === v.key} onClick={() => setPermissionView(v.key)}
                                            className={`px-3 py-1.5 rounded-lg border text-sm font-semibold transition-colors ${activeView === v.key
                                                ? 'border-action-blue bg-action-blue/10 text-action-blue' : 'border-platinum-tint bg-white text-slate-blue hover:text-midnight-indigo'}`}>
                                            {v.label}
                                        </button>
                                    ))}
                                </div>
                                {customRole && (
                                    <p className="text-sm text-slate-blue">Vai trò tự tạo không có menu riêng. Hãy gán kèm một vai trò có sẵn cho người dùng; quyền ở đây sẽ được cộng thêm.</p>
                                )}
                            </div>

                            <div className="flex-1 min-h-0 overflow-y-auto p-6">
                                {permissionsLoading ? (
                                    <div className="flex flex-col items-center justify-center h-40"><LoadingState compact label="Đang tải cấu hình quyền..." /></div>
                                ) : filteredModules.length === 0 ? (
                                    <div className="text-center py-12 text-slate-blue text-sm">Không tìm thấy quyền nào.</div>
                                ) : (
                                    <div className="flex flex-col h-full">
                                        <div className="space-y-6 flex-1">
                                            {filteredModules.map(module => {
                                                const visiblePermissions = groupedPermissions[module];
                                                const grantable = visiblePermissions.filter(p => infoById.get(p.id).canGrant);
                                                const checkedCount = visiblePermissions.filter(p => rolePermissions.includes(p.id)).length;
                                                const allChecked = grantable.length > 0 && grantable.every(p => rolePermissions.includes(p.id));
                                                const someChecked = checkedCount > 0 && !allChecked;
                                                return (
                                                <div key={module} className="bg-cloud-mist/20 border border-platinum-tint rounded-xl">
                                                {/* Tiêu đề nhóm dính trên cùng khi cuộn qua nhóm (-top-6 bù padding p-6 của vùng cuộn). */}
                                                <label className={`sticky -top-6 z-10 bg-[#f4f7fb] px-4 py-2 flex items-center gap-3 cursor-pointer rounded-t-xl ${collapsedModules.has(module) ? 'rounded-b-xl' : 'border-b border-platinum-tint'}`}>
                                                    <input
                                                        type="checkbox"
                                                        disabled={!permissionsReady || Boolean(catalogError) || grantable.length === 0}
                                                        className="w-4 h-4 text-action-blue border-platinum-tint rounded focus:ring-action-blue"
                                                        checked={allChecked}
                                                        ref={el => { if (el) el.indeterminate = someChecked; }}
                                                        onChange={() => handleToggleModule(visiblePermissions)}
                                                        title={allChecked ? 'Bỏ chọn tất cả quyền trong nhóm' : 'Chọn tất cả quyền trong nhóm'}
                                                    />
                                                    <h3 className="font-bold text-midnight-indigo text-sm uppercase flex-1">{MODULE_TRANSLATIONS[module] || module}</h3>
                                                    <span data-ui-text="primary" className="text-xs font-semibold text-slate-blue">{checkedCount}/{visiblePermissions.length}</span>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.preventDefault(); toggleCollapse(module); }}
                                                        className="p-1 rounded-lg text-slate-blue hover:text-midnight-indigo hover:bg-white"
                                                        title={collapsedModules.has(module) ? 'Mở rộng nhóm' : 'Thu gọn nhóm'}
                                                        aria-expanded={!collapsedModules.has(module)}
                                                    >
                                                        <ChevronDown className={`w-4 h-4 transition-transform ${collapsedModules.has(module) ? '-rotate-90' : ''}`} />
                                                    </button>
                                                </label>
                                                {!collapsedModules.has(module) && <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    {visiblePermissions.map(p => {
                                                        const info = infoById.get(p.id);
                                                        const checked = rolePermissions.includes(p.id);
                                                        const locked = checked ? !info.canRevoke : !info.canGrant && !originalRolePermissions.includes(p.id);
                                                        const more = info.screens.length - MAX_SCREENS;
                                                        return (
                                                        <label key={p.id} title={p.permissionCode} className={`flex items-start space-x-3 group ${locked ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                                                            <div className="flex-shrink-0 pt-0.5">
                                                                <input
                                                                    type="checkbox"
                                                                    disabled={!permissionsReady || Boolean(catalogError) || locked}
                                                                    className="w-4 h-4 text-action-blue border-platinum-tint rounded focus:ring-action-blue"
                                                                    aria-label={getDisplayPermissionName(p)}
                                                                    checked={checked}
                                                                    onChange={() => handleTogglePermission(p.id)}
                                                                />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className={`text-sm font-semibold ${locked ? 'text-slate-blue' : 'text-midnight-indigo group-hover:text-action-blue transition-colors'}`}>
                                                                    {getDisplayPermissionName(p)}
                                                                </p>
                                                                {(info.where || info.screens.length > 0) && (
                                                                    <p data-ui-text="secondary" className="text-xs text-slate-blue mt-0.5">
                                                                        {/* Mỗi tên màn hình một thẻ riêng để dịch được từng tên. */}
                                                                        {info.where || info.screens.slice(0, MAX_SCREENS).map((label, i) => (
                                                                            <span key={label}>{i > 0 && ', '}<span>{label}</span></span>
                                                                        ))}
                                                                        {!info.where && more > 0 && ` (+${more})`}
                                                                    </p>
                                                                )}
                                                                {info.tags.length > 0 && (
                                                                    <span className="mt-1 flex flex-wrap gap-1">
                                                                        {info.tags.map(tag => (
                                                                            <span key={tag.key} data-ui-text="badge" title={tag.note}
                                                                                className={`inline-flex px-2 py-0.5 rounded-full border text-xs font-medium ${TAG_CLASS[tag.key]}`}>{tag.label}</span>
                                                                        ))}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </label>
                                                        );
                                                    })}
                                                </div>}
                                            </div>
                                                );
                                            })}
                                        </div>
                                        
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-blue">
                            <Shield className="w-16 h-16 mb-4 opacity-20" />
                            <p className="font-medium text-midnight-indigo mb-1">Chưa chọn vai trò</p>
                            <p className="text-sm">Vui lòng chọn một vai trò bên danh sách để cấu hình phân quyền.</p>
                        </div>
                    )}
                </div>
                </div>
            </div>
            )}

            {/* CREATE ROLE MODAL */}
            {isCreateRoleOpen && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4 animate-fade-in-up">
                    <div className="bg-white rounded-2xl border border-platinum-tint shadow-xl max-w-md w-full flex flex-col">
                        <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between bg-cloud-mist/50">
                            <h3 className="font-bold text-midnight-indigo">Tạo vai trò mới</h3>
                            <button onClick={() => setIsCreateRoleOpen(false)} className="text-slate-blue hover:text-midnight-indigo">✕</button>
                        </div>
                        <form onSubmit={handleCreateRoleSubmit} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mã vai trò <span className="text-red-500">*</span></label>
                                <input required type="text" value={createForm.roleCode} onChange={e => setCreateForm({...createForm, roleCode: e.target.value.toUpperCase()})} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm font-mono" placeholder="VD: GUEST_USER" />
                                <p data-ui-text="secondary" className="text-[10px] text-slate-blue mt-1">Chỉ chứa chữ hoa A-Z, số 0-9 và dấu gạch dưới.</p>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Tên hiển thị <span className="text-red-500">*</span></label>
                                <input required type="text" value={createForm.roleName} onChange={e => setCreateForm({...createForm, roleName: e.target.value})} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm" placeholder="VD: Người dùng khách" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-blue uppercase mb-1">Mô tả</label>
                                <textarea rows="3" value={createForm.description} onChange={e => setCreateForm({...createForm, description: e.target.value})} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm resize-none" placeholder="Mô tả quyền hạn của vai trò này..." />
                            </div>
                            <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-platinum-tint">
                                <button type="button" onClick={() => setIsCreateRoleOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-blue border border-platinum-tint rounded-xl hover:bg-cloud-mist">Hủy</button>
                                <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-action-blue rounded-xl hover:bg-glacier-blue">Tạo mới</button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* DELETE ROLE MODAL */}
            {isDeleteModalOpen && roleToDelete && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xl p-4 animate-fade-in-up">
                    <div className="bg-white rounded-2xl border border-platinum-tint shadow-xl max-w-sm w-full flex flex-col overflow-hidden">
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                                <AlertTriangle className="w-8 h-8" />
                            </div>
                            <h3 className="text-lg font-bold text-midnight-indigo mb-2">Xác nhận xóa vai trò</h3>
                            <p className="text-sm text-slate-blue mb-1">
                                Bạn có chắc chắn muốn xóa vai trò <span className="font-bold text-midnight-indigo">{getDisplayRoleName(roleToDelete)}</span>?
                            </p>
                            <p data-ui-text="badge" className="text-[11px] text-red-500 bg-red-50 p-2 rounded-lg mt-3 text-left">
                                Lưu ý: Thao tác này không thể hoàn tác. Người dùng đang có vai trò này có thể sẽ bị mất quyền truy cập.
                            </p>
                        </div>
                        <div className="p-4 bg-cloud-mist/30 border-t border-platinum-tint flex justify-end gap-3">
                            <button
                                onClick={() => setIsDeleteModalOpen(false)}
                                disabled={isDeletingRole}
                                className="px-4 py-2 bg-white border border-platinum-tint text-slate-blue font-semibold rounded-xl text-sm hover:bg-cloud-mist disabled:opacity-50"
                            >
                                Hủy
                            </button>
                            <button
                                onClick={handleConfirmDelete}
                                disabled={isDeletingRole}
                                className="inline-flex items-center justify-center px-4 py-2 bg-red-600 text-white font-semibold rounded-xl text-sm shadow-sm hover:bg-red-700 disabled:opacity-50 min-w-[100px]"
                            >
                                {isDeletingRole ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Xóa vĩnh viễn'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default RolePermissionManagement;
