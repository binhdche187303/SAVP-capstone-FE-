import { SCREENS, AREA_ROLE } from './screenRegistry';
import { PERMISSION_DEPENDENCIES } from './permissionDependencies';
import { MEETING_FEATURES_ENABLED, MEETING_BOOKING_ENABLED, MEETING_APPROVALS_ENABLED } from './featureFlags';

// Only the catalog displayed by the permission editor is filtered. Existing grants
// stay intact, including API permissions required by background integrations.
const excludedScreens = new Set(['my-vehicles']);
// Máy chủ chỉ cho SYSTEM_ADMIN giữ các quyền này (system-admin-only-permissions.constant.ts).
const SYSTEM_ADMIN_ONLY = ['meeting.live.manage', 'attendance.kiosk.manage'];
const list = value => value == null ? [] : Array.isArray(value) ? value : [value];
const isHidden = code => {
    if (!MEETING_FEATURES_ENABLED && /^(meeting\.minutes\.|minutes\.|recording\.|transcript\.|meeting\.guest\.)/.test(code)) return true;
    if (!MEETING_APPROVALS_ENABLED && /^meeting_request\./.test(code)) return true;
    if (!(MEETING_FEATURES_ENABLED && MEETING_BOOKING_ENABLED) && (
        code === 'meeting.create' || /^scheduling\./.test(code)
        || /^meeting\.(update\.|time\.update|room\.update|cancel\.|participant\.|session\.|extension\.)/.test(code)
        || /^notification\.(invite|cancellation)\.send$/.test(code)
    )) return true;
    return false;
};

export const getVisiblePermissionCodes = roleCode => {
    const area = Object.keys(AREA_ROLE).find(key => AREA_ROLE[key] === roleCode);
    // Custom roles keep the active catalog available for administrators to configure.
    const codes = new Set();
    SCREENS.forEach(screen => {
        if (excludedScreens.has(screen.key)) return;
        if (screen.key === 'book' && !(MEETING_FEATURES_ENABLED && MEETING_BOOKING_ENABLED)) return;
        if (screen.key === 'meeting-approvals' && !MEETING_APPROVALS_ENABLED) return;
        if (['minutes', 'recordings'].includes(screen.key) && !MEETING_FEATURES_ENABLED) return;
        if (screen.key === 'camera-map-3d' && area === 'business-admin') return;
        if (area && !screen.paths[area]) return;
        [...list(screen.permission), ...list(screen.covers)].forEach(code => {
            if (!isHidden(code)) codes.add(code);
        });
    });
    // Read dependencies remain available even when they have no menu of their own.
    [...codes].forEach(code => (PERMISSION_DEPENDENCIES[code] || []).forEach(dep => codes.add(dep)));
    if (roleCode && roleCode !== 'SYSTEM_ADMIN') SYSTEM_ADMIN_ONLY.forEach(code => codes.delete(code));
    return codes;
};

export const filterVisiblePermissions = (permissions, roleCode) => {
    const codes = getVisiblePermissionCodes(roleCode);
    return permissions.filter(permission => codes.has(permission.permissionCode));
};
