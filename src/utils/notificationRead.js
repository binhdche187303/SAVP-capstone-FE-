// Trang thông báo báo cho chuông biết vừa đánh dấu đã đọc, để số trên chuông đổi ngay.
const NOTIFICATIONS_READ_EVENT = 'app:notifications-read';

export const emitNotificationsRead = () => window.dispatchEvent(new CustomEvent(NOTIFICATIONS_READ_EVENT));

export const onNotificationsRead = (handler) => {
    window.addEventListener(NOTIFICATIONS_READ_EVENT, handler);
    return () => window.removeEventListener(NOTIFICATIONS_READ_EVENT, handler);
};
