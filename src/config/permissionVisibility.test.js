import { describePermission, revokeOrder } from './permissionVisibility';

const of = (permissionCode, roleCode, more) => describePermission({ permissionCode, ...more }, roleCode);
const tags = d => d.tags.map(t => t.key);

test('cho biết quyền dùng ở màn nào của vai trò đang chọn', () => {
    const d = of('audit.system.read', 'SYSTEM_ADMIN');
    expect(d.screens).toContain('Nhật ký hệ thống');
    expect(d).toMatchObject({ inMenu: true, canGrant: true, tags: [] });
});

test('vai trò không có màn hình dùng quyền: vẫn gán được, có ghi rõ menu nào đang dùng', () => {
    const d = of('alert_rules.read', 'BUSINESS_ADMIN');
    expect(d).toMatchObject({ inMenu: false, canGrant: true });
    expect(tags(d)).toEqual(['no-screen']);
    expect(d.tags[0].note).toContain('Quản trị hệ thống');
});

test('quyền nền không có màn riêng thì nói dùng để làm gì, không báo thiếu màn hình', () => {
    const d = of('department.read', 'EMPLOYEE');
    expect(d.where).toMatch(/bộ lọc/);
    expect(d.inMenu).toBe(true);
});

test('live và máy điểm danh chỉ gán được cho Quản trị hệ thống', () => {
    ['meeting.live.manage', 'attendance.kiosk.manage'].forEach(code => {
        expect(of(code, 'SYSTEM_ADMIN').canGrant).toBe(true);
        ['BUSINESS_ADMIN', 'MANAGER', 'CUSTOM'].forEach(role => {
            expect(of(code, role).canGrant).toBe(false);
            expect(tags(of(code, role))).toContain('reserved');
        });
    });
});

test('quản trị hệ thống không tự gỡ được quyền mở trang phân quyền', () => {
    expect(of('admin.manage_permissions', 'SYSTEM_ADMIN').canRevoke).toBe(false);
    expect(of('admin.manage_permissions', 'BUSINESS_ADMIN').canRevoke).toBe(true);
});

test('tính năng đang tắt, quyền ngừng dùng và quyền chưa dùng đều có nhãn riêng', () => {
    expect(tags(of('recording.files.read', 'EMPLOYEE'))).toEqual(['off']);
    expect(of('recording.files.read', 'EMPLOYEE').canGrant).toBe(true);
    expect(tags(of('meeting.create', 'EMPLOYEE', { isActive: false }))).toContain('inactive');
    expect(of('meeting.create', 'EMPLOYEE', { isActive: false }).canGrant).toBe(false);
    expect(tags(of('attendance.invalidate', 'MANAGER'))).toContain('unused');
});

test('vai trò tự tạo không bị gắn cảnh báo thiếu màn hình ở từng quyền', () => {
    expect(tags(of('alert_rules.read', 'CUSTOM'))).toEqual([]);
});

test('gỡ quyền thao tác trước quyền xem mà nó cần', () => {
    const p = code => ({ permissionCode: code });
    const order = revokeOrder([p('zones.zone.read'), p('zones.zone.create'), p('report.center.read'), p('zones.zone.delete')]).map(x => x.permissionCode);
    expect(order).toHaveLength(4);
    expect(order.indexOf('zones.zone.read')).toBeGreaterThan(Math.max(order.indexOf('zones.zone.create'), order.indexOf('zones.zone.delete')));
});
