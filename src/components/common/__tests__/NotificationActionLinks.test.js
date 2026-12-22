import { getNotificationTargets } from '../NotificationActionLinks';

const watch = {
    notificationType: 'person_watchlist_match',
    relatedEntityType: 'security_alert',
    relatedEntityId: 'a-1',
    payloadJson: { deviceId: 'd-1' },
};

test('system admin: cảnh báo an ninh lọc sẵn + tô sáng, danh sách giám sát, truy vết camera', () => {
    expect(getNotificationTargets(watch, '/system-admin/notifications').map((t) => t.to)).toEqual([
        '/system-admin/security-alerts?alert_type=person_watchlist_match&alert=a-1',
        '/system-admin/person-control-list',
        '/system-admin/camera-trace?deviceId=d-1',
    ]);
});

test('business admin: chỉ trang có route (truy vết), không dẫn vào 403', () => {
    expect(getNotificationTargets(watch, '/business-admin/notifications').map((t) => t.to)).toEqual([
        '/business-admin/camera-trace?deviceId=d-1',
    ]);
});

test('vai trò không có trang xử lý → không có link', () => {
    expect(getNotificationTargets(watch, '/employee/notifications')).toEqual([]);
});
