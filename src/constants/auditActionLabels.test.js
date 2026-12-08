import { formatAuditAction, groupAuditActionOptions, expandAuditActionSelection } from './auditActionLabels';

test.each([
    ['enable', 'Kích hoạt dữ liệu (chưa xác định đối tượng)'],
    ['disable', 'Vô hiệu hóa dữ liệu (chưa xác định đối tượng)'],
    ['biometric.auto_approve_legacy', 'Tự động duyệt dữ liệu khuôn mặt cũ'],
    ['anpr_admin_vehicle_registrations_create', 'Thêm đăng ký phương tiện'],
    ['anpr_admin_vehicle_registrations_update', 'Cập nhật đăng ký phương tiện'],
    ['anpr_admin_vehicle_registrations_delete', 'Xóa đăng ký phương tiện'],
    ['anpr_vehicle_registrations_status_update', 'Cập nhật trạng thái đăng ký phương tiện'],
    ['anpr_vehicle_registrations_create', 'Thêm đăng ký phương tiện'],
    ['anpr_vehicle_registrations_update', 'Cập nhật đăng ký phương tiện'],
    ['anpr_vehicle_registrations_delete', 'Xóa đăng ký phương tiện'],
    ['export_permission_denied', 'Từ chối xuất dữ liệu do không có quyền'],
])('localizes %s', (code, label) => {
    expect(formatAuditAction(code)).toBe(label);
});

test.each([
    ['enable', 'iot_devices', 'Kích hoạt thiết bị'],
    ['disable', 'iot_devices', 'Vô hiệu hóa thiết bị'],
    ['update', 'department', 'Cập nhật phòng ban'],
    ['update', 'meeting', 'Cập nhật cuộc họp'],
    ['approve', 'meeting_request', 'Phê duyệt yêu cầu đặt phòng họp'],
    ['view_detail', 'users', 'Xem chi tiết tài khoản'],
    ['create', 'recording_configs', 'Tạo mới cấu hình ghi hình'],
    ['delete', 'zones', 'Xóa khu vực giám sát'],
])('describes %s for %s', (action, entity, label) => {
    expect(formatAuditAction(action, entity)).toBe(label);
});

test('describes shared actions without changing their API filter codes', () => {
    const options = groupAuditActionOptions([
        { actionType: 'enable', count: 2, entityTypes: ['iot_devices'] },
        { actionType: 'update', count: 2, entityTypes: ['department', 'meeting'] },
    ]);
    expect(options).toEqual(expect.arrayContaining([
        expect.objectContaining({ label: 'Kích hoạt thiết bị', count: 2, value: 'enable' }),
        expect.objectContaining({ label: 'Cập nhật: phòng ban, cuộc họp', count: 2, value: 'update' }),
    ]));
    expect(expandAuditActionSelection(options.map(option => option.value))).toEqual(expect.arrayContaining(['enable', 'update']));
});

test.each(['create', 'update', 'delete', 'soft_delete', 'view_detail', 'approve', 'reject', 'enable', 'disable', 'deactivate', 'reactivate', 'expire', 'export'])('never shows an unexplained generic action: %s', actionType => {
    const [option] = groupAuditActionOptions([{ actionType, count: 3 }]);
    expect(option.label).toContain('chưa xác định đối tượng');
    expect(option.value).toBe(actionType);
});

test('qualifies deletion and each resource in the dropdown', () => {
    const options = groupAuditActionOptions([
        { actionType: 'delete', count: 3, entityTypes: ['zones'] },
        { actionType: 'create', count: 2, entityTypes: ['meeting_request', 'recording_configs'] },
        { actionType: 'update', count: 1, entity_types: [' departments '] },
    ]);
    expect(options.map(option => option.label)).toEqual(expect.arrayContaining([
        'Xóa khu vực giám sát',
        'Tạo mới: yêu cầu đặt phòng họp, cấu hình ghi hình',
        'Cập nhật phòng ban',
    ]));
});
