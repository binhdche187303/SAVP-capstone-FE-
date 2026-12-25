import { AREA_ROLE, API_ONLY_PERMISSIONS, buildPermissionUsage } from './screenRegistry';
import { PERMISSION_DEPENDENCIES } from './permissionDependencies';
import { MEETING_FEATURES_ENABLED, MEETING_BOOKING_ENABLED, MEETING_APPROVALS_ENABLED } from './featureFlags';

// Trang Vai trò & Phân quyền hiện MỌI quyền có trong hệ thống. File này chỉ mô tả từng quyền:
// dùng ở màn nào, có gán được cho vai trò đang chọn không, vì sao gán mà chưa thấy tác dụng.

// Máy chủ chỉ cho SYSTEM_ADMIN giữ các quyền này (system-admin-only-permissions.constant.ts).
const SYSTEM_ADMIN_ONLY = ['meeting.live.manage', 'attendance.kiosk.manage'];
// Gỡ khỏi SYSTEM_ADMIN là không ai mở lại được trang phân quyền; máy chủ cũng chặn.
const SYSTEM_ADMIN_REQUIRED = ['admin.manage_permissions', 'account.role.read', 'permission.read'];
// Có trong danh mục nhưng máy chủ không kiểm tra ở đâu.
const UNUSED = ['attendance.invalidate'];

export const AREA_NAME = {
    'system-admin': 'Quản trị hệ thống',
    'business-admin': 'Quản trị doanh nghiệp',
    manager: 'Quản lý',
    employee: 'Cán bộ, viên chức',
    teacher: 'Giảng viên',
    student: 'Sinh viên',
    guard: 'Bảo vệ',
};

const USAGE = buildPermissionUsage();
const areaOf = roleCode => Object.keys(AREA_ROLE).find(key => AREA_ROLE[key] === roleCode);
export const isBuiltInRole = roleCode => Boolean(areaOf(roleCode));

/** Quyền thuộc tính năng đang tắt trên giao diện (họp trực tuyến, đặt phòng, duyệt đặt phòng). */
const isFeatureOff = code => {
    if (!MEETING_FEATURES_ENABLED && /^(meeting\.minutes\.|minutes\.|recording\.|transcript\.|meeting\.guest\.)/.test(code)) return true;
    if (!MEETING_APPROVALS_ENABLED && /^meeting_request\./.test(code)) return true;
    return !(MEETING_FEATURES_ENABLED && MEETING_BOOKING_ENABLED) && (
        code === 'meeting.create' || /^scheduling\./.test(code)
        || /^meeting\.(update\.|time\.update|room\.update|cancel\.|participant\.|session\.|extension\.)/.test(code)
        || /^notification\.(invite|cancellation)\.send$/.test(code)
    );
};

/**
 * @returns {{
 *   screens: string[],      màn hình dùng quyền (của vai trò đang chọn; nếu không có thì của mọi vai trò)
 *   where: string|null,     câu mô tả khi quyền không gắn với màn riêng
 *   inMenu: boolean,        vai trò đang chọn có màn hình dùng quyền này
 *   tags: { key: string, label: string, note: string }[],
 *   canGrant: boolean, canRevoke: boolean,
 * }}
 */
export const describePermission = (permission, roleCode) => {
    const code = permission.permissionCode;
    const area = areaOf(roleCode);
    const all = USAGE[code] || [];
    const own = area ? all.filter(u => u.screen.paths[area]) : [];
    const off = isFeatureOff(code);
    const reserved = SYSTEM_ADMIN_ONLY.includes(code) && roleCode !== 'SYSTEM_ADMIN';
    const inactive = permission.isActive === false;
    const required = roleCode === 'SYSTEM_ADMIN' && SYSTEM_ADMIN_REQUIRED.includes(code);
    const tags = [];
    if (required) tags.push({ key: 'required', label: 'Bắt buộc', note: 'Gỡ quyền này thì không ai mở lại được trang phân quyền.' });
    if (reserved) tags.push({ key: 'reserved', label: 'Chỉ Quản trị hệ thống', note: 'Máy chủ không cho gán quyền này cho vai trò khác.' });
    if (inactive) tags.push({ key: 'inactive', label: 'Đã ngừng dùng', note: 'Quyền đã ngừng dùng, không gán thêm được.' });
    if (off) tags.push({ key: 'off', label: 'Tính năng đang tắt', note: 'Gán được, nhưng chưa thấy trên giao diện cho tới khi bật tính năng.' });
    if (UNUSED.includes(code)) tags.push({ key: 'unused', label: 'Chưa dùng', note: 'Hệ thống chưa kiểm tra quyền này ở đâu, gán hay gỡ đều không đổi gì.' });
    if (area && all.length > 0 && own.length === 0 && !off && !reserved && !inactive) {
        const areas = [...new Set(all.flatMap(u => Object.keys(u.screen.paths)))].map(a => AREA_NAME[a]).filter(Boolean);
        tags.push({ key: 'no-screen', label: 'Không có trong menu', note: `Menu của vai trò này không có màn hình dùng quyền. Đang dùng ở menu của: ${areas.join(', ')}.` });
    }
    return {
        screens: [...new Set((own.length ? own : all).map(u => u.screen.label))],
        where: API_ONLY_PERMISSIONS[code] || null,
        inMenu: area ? own.length > 0 || Boolean(API_ONLY_PERMISSIONS[code]) : all.length > 0,
        tags,
        canGrant: !reserved && !inactive,
        canRevoke: !required,
    };
};

/**
 * Thứ tự gỡ: quyền thao tác trước, quyền xem mà nó cần sau — máy chủ từ chối gỡ quyền xem
 * khi quyền thao tác cần nó vẫn đang được gán.
 */
export const revokeOrder = permissions => {
    const rest = [...permissions];
    const out = [];
    while (rest.length) {
        const free = rest.findIndex(p => !rest.some(q => q !== p && (PERMISSION_DEPENDENCIES[q.permissionCode] || []).includes(p.permissionCode)));
        out.push(...rest.splice(Math.max(free, 0), 1));
    }
    return out;
};

