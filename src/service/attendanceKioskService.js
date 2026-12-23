import { dele, get, patch, post } from '../utils/request';

const quiet = { skipToast: true };

// ---- Máy đặt ở phòng họp: xác thực bằng "<chuỗi link>.<khóa máy>", không dùng tài khoản ----
const device = (auth, signal) => ({ ...quiet, isPublic: true, token: auth, signal });
export const getKioskState = (auth, signal) => get('/attendance-kiosk/state', device(auth, signal));
export const scanKioskFace = (auth, photo, signal) => {
    const body = new FormData();
    body.append('image', photo, 'kiosk.jpg');
    return post('/attendance-kiosk/scan', body, device(auth, signal));
};

// ---- Quản trị nghiệp vụ ----
export const listKiosks = () => get('/attendance-kiosks', quiet);
export const createKiosk = (body) => post('/attendance-kiosks', body, quiet);
export const updateKiosk = (id, body) => patch(`/attendance-kiosks/${id}`, body, quiet);
export const renewKiosk = (id) => post(`/attendance-kiosks/${id}/renew`, undefined, quiet);
export const revokeKiosk = (id) => dele(`/attendance-kiosks/${id}`, quiet);
/** Bỏ khỏi danh sách (thu hồi luôn nếu máy còn chạy); lịch sử điểm danh vẫn giữ. */
export const removeKiosk = (id) => post(`/attendance-kiosks/${id}/remove`, undefined, quiet);
export const listKioskScans = (id, date) => get(`/attendance-kiosks/${id}/scans?date=${date}`, quiet);
export const kioskScanPhotoPath = (scanId) => `/attendance-kiosks/scans/${scanId}/photo`;
