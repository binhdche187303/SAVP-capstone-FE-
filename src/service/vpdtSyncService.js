import { get, post } from '../utils/request';

// Đồng bộ lịch cơ quan VPĐT — tự động mỗi 30 phút trên BE; trang Lịch cá nhân có nút tải lại.

/** GET /vpdt-sync/status — { configured, running, lastSyncedAt, lastFailed } */
export const getVpdtSyncStatus = async () => (await get('/vpdt-sync/status')).data;

/** POST /vpdt-sync/refresh — kéo lịch VPĐT ngay (BE bỏ qua nếu vừa chạy < 60 giây). */
export const refreshVpdtSync = async () => (await post('/vpdt-sync/refresh', {})).data;
