import { AREA_ROLE, API_ONLY_PERMISSIONS, buildPermissionUsage } from './screenRegistry';
import { PERMISSION_DEPENDENCIES } from './permissionDependencies';
import { MEETING_FEATURES_ENABLED, MEETING_BOOKING_ENABLED, MEETING_APPROVALS_ENABLED } from './featureFlags';

// Trang Vai trò & Phân quyền chỉ hiện quyền có tác dụng. File này mô tả từng quyền: dùng ở màn nào,
// có nằm trong menu của vai trò đang chọn không, có được bật / tắt không.

// Máy chủ chỉ cho SYSTEM_ADMIN giữ các quyền này (system-admin-only-permissions.constant.ts).
const SYSTEM_ADMIN_ONLY = ['meeting.live.manage', 'attendance.kiosk.manage'];
// Gỡ khỏi SYSTEM_ADMIN là không ai mở lại được trang phân quyền; máy chủ cũng chặn.
const SYSTEM_ADMIN_REQUIRED = ['admin.manage_permissions', 'account.role.read', 'permission.read'];
// Có trong danh mục nhưng gán hay gỡ đều không đổi gì: máy chủ không kiểm tra, hoặc chưa có nút dùng tới.
const NO_EFFECT = ['attendance.invalidate', 'hgvision.camera.write'];

const USAGE = buildPermissionUsage();
const areaOf = roleCode => Object.keys(AREA_ROLE).find(key => AREA_ROLE[key] === roleCode);
export const isBuiltInRole = roleCode => Boolean(areaOf(roleCode));

/** Quyền thuộc tính năng đang tắt trên giao diện (họp trực tuyến, đặt phòng, duyệt đặt phòng). */
const isFeatureOff = code => {
    // Ghi chú, dòng thời gian, người đang có mặt và nhắc họp chỉ dùng trong phòng họp trực tuyến, nay không có lối vào.
    if (!MEETING_FEATURES_ENABLED && /^(meeting\.(minutes|guest|note|timeline|presence)\.|minutes\.|recording\.|transcript\.|notification\.reminder\.)/.test(code)) return true;
    if (!MEETING_APPROVALS_ENABLED && /^meeting_request\./.test(code)) return true;
    return !(MEETING_FEATURES_ENABLED && MEETING_BOOKING_ENABLED) && (
        code === 'meeting.create' || /^scheduling\./.test(code)
        || /^meeting\.(update\.|time\.update|room\.update|cancel\.|participant\.|session\.|extension\.)/.test(code)
        || /^notification\.(invite|cancellation)\.send$/.test(code)
    );
};

const ofRole = (code, area) => (USAGE[code] || []).filter(u => !area || u.screen.paths[area]);

/**
 * @returns {{
 *   hidden: boolean,      không hiện: tính năng đang tắt, quyền ngừng dùng / không có tác dụng, vai trò không được giữ
 *   inMenu: boolean,      menu của vai trò đang chọn có màn hình dùng quyền này (vai trò tự tạo: mọi quyền)
 *   screens: string[],    tên các màn hình đó; ngoài menu thì là màn hình của vai trò khác
 *   where: string|null,   mô tả cho quyền nền, không gắn với màn hình riêng
 *   canRevoke: boolean,
 * }}
 */
export const describePermission = (permission, roleCode) => {
    const code = permission.permissionCode;
    const area = areaOf(roleCode);
    const own = ofRole(code, area);
    const where = API_ONLY_PERMISSIONS[code] || null;
    // Quyền xem mà một quyền thao tác trong menu cần tới cũng thuộc menu đó.
    const neededInMenu = Object.keys(PERMISSION_DEPENDENCIES)
        .some(action => PERMISSION_DEPENDENCIES[action].includes(code) && ofRole(action, area).length > 0);
    return {
        hidden: isFeatureOff(code) || permission.isActive === false || NO_EFFECT.includes(code)
            || Boolean(roleCode && roleCode !== 'SYSTEM_ADMIN' && SYSTEM_ADMIN_ONLY.includes(code)),
        inMenu: !area || own.length > 0 || neededInMenu,
        screens: [...new Set((own.length ? own : ofRole(code)).map(u => u.screen.label))],
        where,
        canRevoke: !(roleCode === 'SYSTEM_ADMIN' && SYSTEM_ADMIN_REQUIRED.includes(code)),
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

