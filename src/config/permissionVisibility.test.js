import { getVisiblePermissionCodes, filterVisiblePermissions } from './permissionVisibility';

test.each(['SYSTEM_ADMIN', 'BUSINESS_ADMIN', 'MANAGER', 'EMPLOYEE', 'TEACHER', 'GUARD'])(
    '%s excludes disabled internal booking and meeting documents', role => {
        const codes = getVisiblePermissionCodes(role);
        ['meeting.create', 'meeting_request.approve', 'meeting.minutes.read', 'recording.files.read', 'transcript.read']
            .forEach(code => expect(codes.has(code)).toBe(false));
    },
);

test.each([
    ['EMPLOYEE', 'schedule.read.self', 'report.center.read'],
    ['TEACHER', 'class.attendance.manage', 'admin.manage_permissions'],
    ['MANAGER', 'report.center.read', 'report.template.manage'],
    ['GUARD', 'visitor.desk.use', 'anpr.vehicle.admin_register'],
    ['BUSINESS_ADMIN', 'report.template.manage', 'admin.manage_permissions'],
    ['SYSTEM_ADMIN', 'admin.manage_permissions', 'class.attendance.manage'],
])('%s retains its menu permissions and excludes another role’s menu', (role, included, excluded) => {
    const codes = getVisiblePermissionCodes(role);
    expect(codes.has(included)).toBe(true);
    expect(codes.has(excluded)).toBe(false);
});

test('keeps dependencies needed for a visible action', () => {
    expect(getVisiblePermissionCodes('EMPLOYEE').has('equipment.read')).toBe(true);
});

test('custom roles can use the active union catalog', () => {
    const items = [
        { permissionCode: 'iot.device.read' },
        { permissionCode: 'class.attendance.manage' },
        { permissionCode: 'meeting.create' },
    ];
    expect(filterVisiblePermissions(items, 'CUSTOM')).toEqual(items.slice(0, 2));
});
