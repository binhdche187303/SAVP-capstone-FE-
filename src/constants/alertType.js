// Nhãn tiếng Việt cho security_alerts.alert_type (BE: create-alert-rule.dto.ts ALERT_TYPES).
// Nguồn DUY NHẤT — mọi nơi hiển thị alert_type (SecurityAlerts.jsx, NotificationBell.jsx,
// dashboard system-admin/business-admin) đều import từ đây, không tự khai lại.
export const ALERT_TYPE_VI = {
    stranger: 'Người lạ',
    crowd: 'Đám đông',
    intrusion: 'Xâm nhập',
    person_watchlist_match: 'Đối tượng theo dõi',
    unknown_vehicle: 'Xe lạ',
    // Biển số CÓ đăng ký nhưng đang chờ duyệt/bị từ chối — khác 'unknown_vehicle' (không có đăng ký nào).
    vehicle_unauthorized: 'Xe không được phép',
    vehicle_control_match: 'Biển số theo dõi',
    device_error: 'Lỗi thiết bị',
    device_maintenance: 'Camera cần bảo trì',
    visitor_overstay: 'Khách quá giờ',
    visitor_must_leave: 'Khách phải rời',
    visitor_zone_violation: 'Khách vào sai khu vực',
};

// Fallback cho giá trị alert_type chưa có trong bảng dịch — vẫn hiện được thay vì undefined.
export const getAlertTypeLabel = (type) =>
    Array.isArray(type) ? type.map(getAlertTypeLabel).join(', ') : ALERT_TYPE_VI[type] || type?.replace(/_/g, ' ') || '—';

// Dòng tóm tắt cảnh báo ở dashboard: đối tượng (biển số / tên), nơi (khu vực · camera), thời điểm gần nhất.
export const getAlertSubject = (alert) => {
    const p = alert?.payload_json || {};
    return p.plateNumber || p.displayName || p.visitorName || p.fullName || p.userName || null;
};

export const getAlertPlace = (alert) => {
    const p = alert?.payload_json || {};
    const zone = alert?.zone_name || p.zoneName || p.roomName || null;
    const camera = p.cameraName || p.deviceName || null;
    return [zone, camera].filter(Boolean).join(' · ') || null;
};

export const formatAlertTime = (alert) => {
    const raw = alert?.last_seen_at || alert?.triggered_at || alert?.created_at;
    if (!raw) return '';
    const d = new Date(raw);
    const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === new Date().toDateString()) return time;
    return `${time} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};
