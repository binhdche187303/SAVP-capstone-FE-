import { describePermission, revokeOrder } from './permissionVisibility';

const of = (permissionCode, roleCode, more) => describePermission({ permissionCode, ...more }, roleCode);

test('cho biết quyền dùng ở màn nào của vai trò đang chọn', () => {
    const d = of('audit.system.read', 'SYSTEM_ADMIN');
    expect(d.screens).toContain('Nhật ký hệ thống');
    expect(d).toMatchObject({ hidden: false, inMenu: true });
});

test('quyền chỉ dùng ở menu của vai trò khác thì nằm ngoài menu', () => {
    expect(of('alert_rules.read', 'BUSINESS_ADMIN')).toMatchObject({ hidden: false, inMenu: false });
    expect(of('campus_dashboard.employee_summary.read', 'SYSTEM_ADMIN').inMenu).toBe(false);
    expect(of('alert_rules.read', 'CUSTOM').inMenu).toBe(true);
});

test.each(['SYSTEM_ADMIN', 'BUSINESS_ADMIN', 'MANAGER', 'EMPLOYEE', 'TEACHER', 'GUARD', 'CUSTOM', undefined])(
    '%s: ẩn hẳn quyền của tính năng đang tắt và quyền không có tác dụng', role => {
        ['meeting.minutes.read', 'recording.files.read', 'transcript.read', 'meeting_request.approve', 'scheduling.room.suggest',
            'meeting.note.read', 'meeting.timeline.read', 'meeting.presence.read', 'notification.reminder.send',
            'attendance.invalidate', 'hgvision.camera.write'].forEach(code => expect(of(code, role).hidden).toBe(true));
        expect(of('zones.zone.read', role, { isActive: false }).hidden).toBe(true);
        expect(of('zones.zone.read', role).hidden).toBe(false);
    },
);

test('live và máy điểm danh chỉ hiện để cấp cho Quản trị hệ thống', () => {
    ['meeting.live.manage', 'attendance.kiosk.manage'].forEach(code => {
        expect(of(code, 'SYSTEM_ADMIN').hidden).toBe(false);
        ['BUSINESS_ADMIN', 'MANAGER', 'CUSTOM'].forEach(role => expect(of(code, role).hidden).toBe(true));
    });
});

test('quản trị hệ thống không tự gỡ được quyền mở trang phân quyền', () => {
    expect(of('admin.manage_permissions', 'SYSTEM_ADMIN').canRevoke).toBe(false);
    expect(of('admin.manage_permissions', 'BUSINESS_ADMIN').canRevoke).toBe(true);
});

test('gỡ quyền thao tác trước quyền xem mà nó cần', () => {
    const p = code => ({ permissionCode: code });
    const order = revokeOrder([p('zones.zone.read'), p('zones.zone.create'), p('report.center.read'), p('zones.zone.delete')]).map(x => x.permissionCode);
    expect(order).toHaveLength(4);
    expect(order.indexOf('zones.zone.read')).toBeGreaterThan(Math.max(order.indexOf('zones.zone.create'), order.indexOf('zones.zone.delete')));
});
