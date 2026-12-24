import { formatAuditAction, groupAuditActionOptions, expandAuditActionSelection } from './auditActionLabels';

test.each([
    ['biometric.consent.granted', 'Đồng ý xử lý dữ liệu khuôn mặt'],
    ['biometric.purge', 'Xóa hẳn dữ liệu khuôn mặt'],
    ['auth.mfa.enrolled', 'Đăng ký xác thực hai lớp'],
    ['face.stranger.dismiss', 'Đóng cảnh báo người lạ'],
    ['zone_types_update', 'Cập nhật loại khu vực'],
    ['meeting_create', 'Thêm cuộc họp'],
    ['some_new_create', 'Thao tác khác (some_new_create)'],
    ['some_new.code', 'Thao tác khác (some_new.code)'],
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

test.each([
    ['iot_devices_check_availability_create', 'Kiểm tra kết nối thiết bị'],
    ['iot_devices_enable_create', 'Kích hoạt thiết bị'],
    ['iot_devices_rtsp_config_update', 'Cấu hình luồng hình ảnh thiết bị'],
    ['camera_groups_custom_route_update', 'Cập nhật nhóm camera'],
    ['visitors_custom_route_delete', 'Xóa khách'],
])('hides technical route suffixes for %s', (code, label) => {
    expect(formatAuditAction(code)).toBe(label);
    const [option] = groupAuditActionOptions([{ actionType: code, count: 1 }]);
    expect(option.label).toBe(label);
    expect(option.value).toBe(code);
});

test('translates biometric revocation', () => {
  expect(formatAuditAction('biometric.revoke')).toBe('Thu hồi dữ liệu khuôn mặt');
});

test.each([
  [
    "account.partner.create",
    "Tạo tài khoản đối tác"
  ],
  [
    "configure_floor_plan",
    "Cấu hình ảnh mặt bằng"
  ],
  [
    "remove_floor_plan",
    "Xóa ảnh mặt bằng"
  ],
  [
    "configure_layout",
    "Cấu hình vị trí camera trên sơ đồ"
  ],
  [
    "configure_recording",
    "Cấu hình ghi hình camera"
  ],
  [
    "hgvision_cameras_import_create",
    "Nhập danh sách camera vào HGVision"
  ],
  [
    "anpr_admin_vehicle_registrations_hgvision_sync_create",
    "Đồng bộ đăng ký phương tiện sang HGVision"
  ],
  [
    "notifications_read_update",
    "Đánh dấu thông báo đã đọc"
  ],
  [
    "minutes.ai_draft.generated",
    "Tạo bản nháp biên bản họp tự động"
  ],
  [
    "report_document_export",
    "Xuất báo cáo theo mẫu"
  ],
  [
    "report_template_create",
    "Tạo mẫu báo cáo"
  ],
  [
    "report_template_update",
    "Cập nhật mẫu báo cáo"
  ],
  [
    "report_template_delete",
    "Xóa mẫu báo cáo"
  ],
  [
    "report_schedule_create",
    "Tạo lịch gửi báo cáo"
  ],
  [
    "report_schedule_update",
    "Cập nhật lịch gửi báo cáo"
  ],
  [
    "report_schedule_enable",
    "Kích hoạt lịch gửi báo cáo"
  ],
  [
    "report_schedule_disable",
    "Tạm dừng lịch gửi báo cáo"
  ],
  [
    "report_schedule_duplicate",
    "Sao chép lịch gửi báo cáo"
  ],
  [
    "report_schedule_delete",
    "Xóa lịch gửi báo cáo"
  ],
  [
    "report_schedule_runs_retry_create",
    "Gửi lại báo cáo theo lịch"
  ],
  [
    "visitor_visit_approve",
    "Duyệt lượt khách"
  ],
  [
    "visitor_visit_reject",
    "Từ chối lượt khách"
  ],
  [
    "visitor_visit_cancel",
    "Hủy lượt khách"
  ],
  [
    "visitor_visit_extend",
    "Gia hạn lượt khách"
  ],
  [
    "visitor_visit_check_in",
    "Ghi nhận khách vào khuôn viên"
  ],
  [
    "visitor_visit_check_out",
    "Ghi nhận khách rời khuôn viên"
  ],
  [
    "visitor_visit_reassign_host",
    "Đổi người tiếp khách"
  ],
  [
    "visitor_visit_revoke",
    "Thu hồi quyền ra vào của khách"
  ],
  [
    "visitor_visit_update_access",
    "Cập nhật quyền ra vào của khách"
  ],
  [
    "visitor_visit_photo",
    "Cập nhật ảnh của khách"
  ],
  [
    "visitor_visit_close_manual",
    "Đóng lượt khách thủ công"
  ],
  [
    "visitor_visit_close_not_found",
    "Đóng lượt khách không tìm thấy trong khuôn viên"
  ]
])('translates remaining audit action %s', (code, label) => {
  expect(formatAuditAction(code)).toBe(label);
});

test('describes equipment confirmation', () => {
  expect(formatAuditAction('confirm', 'equipment')).toBe('Xác nhận trang thiết bị');
});
