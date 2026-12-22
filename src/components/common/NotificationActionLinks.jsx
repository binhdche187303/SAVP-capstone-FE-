import React from 'react';
import { Link, useLocation } from 'react-router-dom';

/**
 * Link "đi tới nơi xử lý" cho thông báo an ninh / thiết bị / xe — chỉ hiện trang mà khu vực
 * (vai trò) đang đứng thực sự có route, tránh dẫn người dùng vào 403.
 */
const AREA_PAGES = {
    '/system-admin': {
        security: '/system-admin/security-alerts',
        trace: '/system-admin/camera-trace',
        watchlist: '/system-admin/person-control-list',
        devices: '/system-admin/devices',
        anpr: '/system-admin/anpr-management',
    },
    '/business-admin': { trace: '/business-admin/camera-trace' },
    '/guard': { security: '/guard/security-alerts', anpr: '/guard/anpr' },
};

// notification_type → alert_type để lọc sẵn trang Cảnh báo an ninh.
const ALERT_TYPE_OF = {
    person_watchlist_match: 'person_watchlist_match',
    unknown_face_alert: 'stranger',
};
const SECURITY_TYPES = ['person_watchlist_match', 'unknown_face_alert', 'security_alert', 'device_offline_alert'];
const PERSON_TYPES = ['person_watchlist_match', 'unknown_face_alert'];
const VEHICLE_TYPES = ['unknown_vehicle_alert', 'vehicle_unauthorized_alert', 'vehicle_control_list_match'];

const areaOf = (pathname) => Object.keys(AREA_PAGES).find((b) => pathname.startsWith(b)) || null;

export const getNotificationTargets = (noti, pathname) => {
    const pages = AREA_PAGES[areaOf(pathname || '')];
    if (!pages || !noti) return [];
    const type = noti.notificationType || noti.type;
    const p = noti.payloadJson || {};
    const alertId = p.alertId || (noti.relatedEntityType === 'security_alert' ? noti.relatedEntityId : null);
    const deviceId = p.deviceId || null;
    const out = [];

    if (SECURITY_TYPES.includes(type) && pages.security) {
        const qs = new URLSearchParams();
        if (ALERT_TYPE_OF[type]) qs.set('alert_type', ALERT_TYPE_OF[type]);
        if (alertId) qs.set('alert', alertId);
        const q = qs.toString();
        out.push({ to: `${pages.security}${q ? `?${q}` : ''}`, label: 'Xử lý tại Cảnh báo an ninh' });
    }
    if (type === 'person_watchlist_match' && pages.watchlist) {
        out.push({ to: pages.watchlist, label: 'Danh sách giám sát' });
    }
    if (PERSON_TYPES.includes(type) && pages.trace) {
        out.push({ to: deviceId ? `${pages.trace}?deviceId=${encodeURIComponent(deviceId)}` : pages.trace, label: 'Truy vết tại camera' });
    }
    if (type === 'device_offline_alert' && pages.devices) {
        out.push({ to: deviceId ? `${pages.devices}?focus=${encodeURIComponent(deviceId)}` : pages.devices, label: 'Mở Thiết bị IoT' });
    }
    if (VEHICLE_TYPES.includes(type) && pages.anpr) {
        out.push({ to: pages.anpr, label: 'Tra cứu tại trang Xe ra vào' });
    }
    return out;
};

const NotificationActionLinks = ({ noti, className = '' }) => {
    const { pathname } = useLocation();
    const targets = getNotificationTargets(noti, pathname);
    if (targets.length === 0) return null;
    return (
        <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
            {targets.map((t) => (
                <Link key={t.to} to={t.to} className="text-xs font-semibold text-action-blue hover:underline">
                    {t.label} →
                </Link>
            ))}
        </span>
    );
};

export default NotificationActionLinks;
