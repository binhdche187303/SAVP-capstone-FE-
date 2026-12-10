import { formatAuditEntity } from './auditEntityLabels';

test.each([
    ['notifications', 'Thông báo'],
    [' Notifications ', 'Thông báo'],
    ['anpr_vehicle_registrations', 'Đăng ký phương tiện'],
    ['recording_configs', 'Cấu hình ghi hình'],
    ['background_job', 'Tác vụ nền'],
    ['report_schedule_run', 'Lịch sử gửi báo cáo'],
    ['user_role', 'Vai trò tài khoản'],
    [null, '—'],
    ['unknown_module', 'unknown_module'],
])('labels audit entity %s without changing its stored code', (code, label) => {
    expect(formatAuditEntity(code)).toBe(label);
});
