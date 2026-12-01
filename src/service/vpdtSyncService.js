import { get, post } from '../utils/request';

// Đồng bộ lịch cơ quan VPĐT (BE module vpdt-sync, quyền admin.manage_config)

/** POST /vpdt-sync/run — chạy ngay, mặc định −7/+14 ngày. Trả kết quả lượt chạy. */
export const runVpdtSync = async (range = {}) => (await post('/vpdt-sync/run', range)).data;

/** GET /vpdt-sync/runs — { configured, running, history[] } (20 lượt gần nhất, mới nhất trước). */
export const getVpdtSyncRuns = async () => (await get('/vpdt-sync/runs')).data;
