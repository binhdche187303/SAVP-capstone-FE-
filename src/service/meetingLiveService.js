import { dele, get, post } from '../utils/request';
import { toBackendUrl } from './hgvisionService';

/**
 * Trang live cuộc họp. `viewerToken`: người mở link bằng mật khẩu (không có tài khoản); bỏ trống thì
 * dùng phiên đăng nhập. Lỗi do trang tự hiển thị nên không bật thông báo nổi.
 */
const quiet = { skipToast: true };
const auth = (viewerToken) => (viewerToken ? { ...quiet, isPublic: true, token: viewerToken } : quiet);

export const getLiveAccess = (meetingId) => get(`/meeting-live/${meetingId}/access`, quiet);
export const getActiveLiveMeetings = () => get('/meeting-live/active', quiet);
export const getLiveSummary = (meetingId, viewerToken) => get(`/meeting-live/${meetingId}/summary`, auth(viewerToken));
export const getLiveCameras = (meetingId, viewerToken) => get(`/meeting-live/${meetingId}/cameras`, auth(viewerToken));
export const liveCameraUrl = (meetingId, deviceId) => toBackendUrl(`/api/v1/meeting-live/${meetingId}/cameras/${deviceId}/index.m3u8`);

export const createLiveShares = (meetingId, body) => post(`/meeting-live/${meetingId}/shares`, body, quiet);
export const listLiveShares = (meetingId) => get(`/meeting-live/${meetingId}/shares`, quiet);
export const revokeLiveShare = (meetingId, shareId) => dele(`/meeting-live/${meetingId}/shares/${shareId}`, quiet);

export const getLiveLink = (token) => get(`/live-links/${encodeURIComponent(token)}`, { ...quiet, isPublic: true });
export const unlockLiveLink = (token, password) => post(`/live-links/${encodeURIComponent(token)}/unlock`, { password }, { ...quiet, isPublic: true });
