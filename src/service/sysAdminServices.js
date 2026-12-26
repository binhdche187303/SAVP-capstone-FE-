import { request, get, post, patch, put, dele, buildQuery } from '../utils/request';

// ============================================================
// DASHBOARD / ANALYTICS APIs (UC-RPT-01, UC-RPT-02, UC-RPT-03, UC-RPT-04)
// ============================================================

/**
 * UC-148: Lấy thống kê tổng quan hệ thống cho Dashboard
 * @returns {Promise<object>} response envelope
 */
export const getDashboardOverview = async () => {
    return await get('/analytics/dashboard/overview');
};

/**
 * UC-149: Thống kê sử dụng phòng họp
 * @param {object} params - { from, to, roomId, siteName, groupBy }
 * @returns {Promise<object>} response envelope
 */
export const getRoomAnalytics = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/analytics/rooms/dashboard${query}`);
};

/**
 * UC-150: Thống kê điểm danh & hiện diện
 * @param {object} params - { from, to, departmentId, groupBy }
 * @returns {Promise<object>} response envelope
 */
export const getAttendanceAnalytics = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/analytics/attendance/on-time-rate${query}`);
};

/**
 * UC-150-ext: Danh sách nhân sự kèm thống kê đúng giờ/muộn/vắng (có phân trang).
 * Dùng cho Manager view (per-user trong phòng ban) và Business Admin modal.
 * @param {object} params - { preset, from, to, departmentId, page, limit, sortBy }
 * @returns {Promise<object>} { items[], total, page, limit, totalPages }
 */
export const getAttendanceUserStats = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/analytics/attendance/on-time-rate/users${query}`);
};

/**
 * UC-156: Thống kê tỷ lệ no-show theo phòng
 * @param {object} params - { from, to, roomId, groupBy }
 * @returns {Promise<object>} response envelope
 */
export const getNoShowStats = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/analytics/rooms/no-show-rate${query}`);
};

// ============================================================
// USER MANAGEMENT APIs (UC-ACC-01 ~ UC-ACC-07)
// ============================================================

/**
 * UC-ACC-06: Tìm kiếm / lọc danh sách tài khoản
 * @param {object} params - { page, limit, search, status, roleId, departmentId }
 * @returns {Promise<object>} { success, data: [...users], meta: { page, limit, total, totalPages } }
 */
export const getUsers = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/users${query}`);
};

/**
 * UC-ACC-07: Xem chi tiết hồ sơ user
 * @param {number|string} userId
 * @returns {Promise<object>} { success, data: { id, email, fullName, status, roles, departments, ... } }
 */
export const getUserById = async (userId) => {
    return await get(`/users/${userId}`);
};

/**
 * UC-ACC-01: Tạo tài khoản đơn lẻ
 * @param {object} data - { email, fullName, phone, departmentId, roleId }
 * @returns {Promise<object>} response envelope
 */
export const createUser = async (data) => {
    return await post('/users', data);
};

/**
 * UC-ACC-03: Cập nhật thông tin tài khoản
 * @param {number|string} userId
 * @param {object} data - { fullName, phone, departmentId, ... }
 * @returns {Promise<object>} response envelope
 */
export const updateUser = async (userId, data) => {
    return await patch(`/users/${userId}`, data);
};

/**
 * UC-08: Cập nhật vai trò và quyền tài khoản
 * @param {number|string} userId
 * @param {object} data - { roleIds, reason }
 * @returns {Promise<object>} response envelope
 */
export const updateUserRoles = async (userId, data) => {
    return await request(`/users/${userId}/roles`, { method: 'PUT', body: data });
};

/**
 * UC-12: Khóa tài khoản người dùng
 * @param {number|string} userId
 * @param {object} data - { reason, lockedUntil }
 * @returns {Promise<object>} response envelope
 */
export const lockUser = async (userId, data = {}) => {
    return await patch(`/users/${userId}/lock`, {
        reason: data.reason || 'Vi phạm quy định bảo mật',
        lockedUntil: data.lockedUntil || null
    });
};

/**
 * UC-11: Mở khóa tài khoản người dùng
 * BE đúng: PATCH /users/:userId/unlock
 * @param {number|string} userId
 * @param {object} data - { reason }
 * @returns {Promise<object>} response envelope
 */
export const unlockUser = async (userId, data = {}) => {
    return await patch(`/users/${userId}/unlock`, {
        reason: data.reason || 'Mở khóa tài khoản'
    });
};

/**
 * UC-11: Cập nhật trạng thái tài khoản
 * @param {number|string} userId
 * @param {object} data - { accountStatus, reason, lockedUntil }
 * @returns {Promise<object>} response envelope
 */
export const updateUserStatus = async (userId, data) => {
    return await patch(`/users/${userId}/status`, data);
};

/**
 * UC-10: Xóa tài khoản người dùng
 * @param {number|string} userId
 * @returns {Promise<object>} response envelope
 */
export const deleteUser = async (userId) => {
    return await dele(`/users/${userId}`);
};

/**
 * UC-ACC-07: Xem lịch sử hoạt động của user theo đối tượng bị tác động
 * BE Option B: GET /users/:userId/audit-logs (entity_type='users' AND entity_id=userId)
 * Permission: audit.users.read (BUSINESS_ADMIN + SYSTEM_ADMIN)
 * @param {number|string} userId
 * @param {object} params - { page, limit }
 * @returns {Promise<object>} response envelope
 */
export const getUserAuditLogs = async (userId, params = {}) => {
    const query = buildQuery(params);
    return await get(`/users/${userId}/audit-logs${query}`);
};

/**
 * UC-ACC-02: Import tài khoản từ Excel
 * BE đúng: POST /users/import (không còn /users/import-jobs)
 * @param {FormData} formData - file upload
 * @returns {Promise<object>} response envelope with jobId
 */
export const importUsers = async (formData) => {
    return await post('/users/import', formData);
};

/**
 * Tải template import Excel
 * @returns {Promise<Blob>} Excel file
 */
export const getImportTemplate = async () => {
    return await get('/users/import/template');
};

// ============================================================
// IOT DEVICE APIs (UC-IOT-01 ~ UC-IOT-06)
// ============================================================

/**
 * UC-67/etc: Xem danh sách thiết bị + sức khỏe
 * @param {object} params - { page, limit, status, type, roomId }
 * @returns {Promise<object>} { success, data: [...devices], meta }
 */
export const getDevices = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/iot-devices${query}`);
};

/**
 * Xem chi tiết thiết bị
 * @param {number|string} deviceId
 * @returns {Promise<object>} response envelope
 */
export const getDeviceById = async (deviceId) => {
    return await get(`/iot-devices/${deviceId}`);
};

/**
 * UC-67: Đăng ký thiết bị camera/IoT
 * @param {object} data - { deviceCode, deviceName, deviceType, roomId, ipAddress, ... }
 * @returns {Promise<object>} response envelope
 */
export const registerDevice = async (data) => {
    return await post('/iot-devices', data);
};

/**
 * Cập nhật thông tin thiết bị
 * @param {number|string} deviceId
 * @param {object} data
 * @returns {Promise<object>} response envelope
 */
export const updateDevice = async (deviceId, data) => {
    return await patch(`/iot-devices/${deviceId}`, data);
};



// ============================================================
// AUDIT LOG APIs (UC-CFG-02)
// ============================================================

const mapAuditLogParams = (params) => {
    const mapped = {};
    if (params.page) mapped.page = params.page;
    if (params.limit) mapped.limit = params.limit;
    if (params.action) mapped.actionType = params.action;
    if (params.entity) mapped.entityType = params.entity;
    if (params.severity) mapped.severity = params.severity;

    // Convert startDate and endDate to full ISO string to cover the entire day
    if (params.startDate) {
        mapped.from = `${params.startDate}T00:00:00.000Z`;
    }
    if (params.endDate) {
        mapped.to = `${params.endDate}T23:59:59.999Z`;
    }

    // Support direct backend naming as fallback
    if (params.from) mapped.from = params.from;
    if (params.to) mapped.to = params.to;
    if (params.actionType) mapped.actionType = params.actionType;
    if (params.entityType) mapped.entityType = params.entityType;
    if (params.userId) mapped.userId = params.userId;
    if (params.search) {
        mapped.search = params.search;
        // Mã có nhãn tiếng Việt khớp từ khóa (nhãn chỉ có ở FE) — BE OR thêm vào điều kiện search
        if (params.searchActionTypes?.length) mapped.searchActionTypes = params.searchActionTypes.join(',');
        if (params.searchEntityTypes?.length) mapped.searchEntityTypes = params.searchEntityTypes.join(',');
    }

    return mapped;
};

/**
 * UC-CFG-02: Xem audit log hoạt động hệ thống
 * @param {object} params - { page, limit, action, actorId, entity, startDate, endDate, severity }
 * @returns {Promise<object>} { success, data: [...logs], meta }
 */
export const getAuditLogs = async (params = {}) => {
    const mappedParams = mapAuditLogParams(params);
    const query = buildQuery(mappedParams);
    return await get(`/audit-logs${query}`);
};

/** Chi tiết một dòng nhật ký: đối tượng, thiết bị, kết quả, trước/sau. */
export const getAuditLogDetail = (id) => get(`/audit-logs/${id}`);

/**
 * Xuất tệp Excel nhật ký kiểm toán hệ thống
 * @param {object} params - { action, entity, startDate, endDate, severity }
 * @returns {Promise<object>} { success, isBlob: true, data: Blob }
 */
export const exportAuditLogs = async (params = {}) => {
    const mappedParams = mapAuditLogParams(params);
    const query = buildQuery(mappedParams);
    return await get(`/audit-logs/export${query}`, { responseType: 'blob' });
};

export const getAuditLogActionTypes = async () => {
    return await get('/audit-logs/action-types');
};

// ============================================================
// SYSTEM CONFIGURATION APIs (UC-CFG-01)
// ============================================================

/**
 * UC-CFG-01: Lấy danh sách cấu hình hệ thống — GET /system-configurations (SystemConfigController)
 * @returns {Promise<object>} { success, data: [...configs] }
 */
export const getSystemConfigs = async () => {
    return await get('/system-configurations');
};

/**
 * UC-CFG-01: Cập nhật cấu hình hệ thống — PATCH /system-configurations (SystemConfigController)
 * @param {object} data - { key, value }
 * @returns {Promise<object>} response envelope
 */
export const updateSystemConfig = async (data) => {
    return await patch('/system-configurations', data);
};

export const getChannelMaps = async () => {
    return await get('/system-configurations/channel-maps');
};

/**
 * Lấy danh sách khu vực (Zone) — dùng cho dropdown "Khu vực" khi ánh xạ kênh camera
 * theo vai trò (Hiện diện khu vực / Cổng-ANPR).
 * @param {object} params - { page, limit, search, status, zoneType, building, floor }
 * @returns {Promise<object>} { success, data: [...zones], meta }
 */
export const getZones = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/zones${query}`);
};

export const updateChannelMap = async (data) => {
    return await patch('/system-configurations/channel-maps', data);
};

// ============================================================
// DEPARTMENT APIs (UC-ACC-08 - hỗ trợ cho User Management)
// ============================================================

/**
 * UC-ACC-08: Lấy danh sách phòng ban
 * @param {object} params - { page, limit }
 * @returns {Promise<object>} response envelope
 */
export const getDepartments = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/departments${query}`);
};

/**
 * UC-ACC-08: Tạo phòng ban mới
 * @param {object} data - { code, name, managerId, parentId }
 * @returns {Promise<object>} response envelope
 */
export const createDepartment = async (data) => {
    return await post('/departments', data);
};

/**
 * UC-ACC-08: Cập nhật phòng ban
 * @param {number|string} departmentId
 * @param {object} data
 * @returns {Promise<object>} response envelope
 */
export const updateDepartment = async (departmentId, data) => {
    return await patch(`/departments/${departmentId}`, data);
};

// ============================================================
// ROLES APIs (hỗ trợ cho phân quyền UC-ACC-05)
// ============================================================

/**
 * Lấy danh sách roles
 * @returns {Promise<object>} { success, data: [...roles] }
 */
export const getRoles = async () => {
    return await get('/roles');
};

/**
 * Lấy danh sách permissions
 * @returns {Promise<object>} { success, data: [...permissions] }
 */
export const getPermissions = async () => {
    return await get('/permissions');
};

// ============================================================
// BACKGROUND JOBS (hỗ trợ cho UC-ACC-02 Import tracking)
// ============================================================

/**
 * Kiểm tra trạng thái background job
 * @param {number|string} jobId
 * @returns {Promise<object>} { success, data: { id, status, progress, result, error } }
 */
export const getBackgroundJobStatus = async (jobId) => {
    return await get(`/background-jobs/${jobId}`);
};

/**
 * Xuất danh sách tài khoản người dùng ra file Excel
 * @param {object} params - filter criteria
 * @returns {Promise<Blob>} file binary data
 */
export const exportUsers = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/users/export${query}`, { responseType: 'blob' });
};

/**
 * UC-AM-12: Cập nhật thông tin cá nhân (self)
 * BE đúng: PATCH /users/:userId (không còn /me/profile)
 * @param {string|number} userId - Lấy từ localStorage hoặc auth context
 * @param {object} data - { fullName, phoneNumber }
 * @returns {Promise<object>} response envelope
 */
export const updateSelfProfile = async (userId, data) => {
    return await patch(`/users/${userId}`, data);
};

/**
 * Lấy danh sách phòng họp
 * @param {object} params - { page, limit, capacityMin, capacityMax, areaName, onlyAvailable }
 * @returns {Promise<object>} response envelope
 */
export const getRooms = async (params = {}) => {
    const query = buildQuery(params);
    // BE không có route /rooms/available — endpoint thật là /rooms/search (xem rooms.controller.ts)
    return await get(`/rooms/search${query}`);
};

/**
 * UC-NOTI-01: Get notifications list
 */
export const getNotifications = async (params = {}, options = {}) => {
    const query = buildQuery(params);
    return await get(`/notifications${query}`, options);
};

/**
 * UC-NOTI-02: Đánh dấu thông báo đã đọc — PATCH /notifications/:id/read
 */
export const markNotificationRead = async (notificationId) => {
    return await patch(`/notifications/${notificationId}/read`);
};

/**
 * Thông báo gom nhóm theo loại + ngày (giờ VN) — GET /notifications/groups.
 * Nhận cùng bộ lọc với getNotifications: isRead, type (nhiều loại cách dấu phẩy), from, to, search.
 */
export const getNotificationGroups = async (params = {}, options = {}) => {
    const query = buildQuery(params);
    return await get(`/notifications/groups${query}`, options);
};

/** Đánh dấu đã đọc cả nhóm (loại + ngày) — PATCH /notifications/read-group. */
export const markNotificationGroupRead = async (type, day) => {
    return await patch('/notifications/read-group', { type, day });
};

/**
 * UC-NOTI-03: Đánh dấu tất cả thông báo đã đọc — PATCH /notifications/read-all
 */
export const markAllNotificationsRead = async () => {
    return await patch('/notifications/read-all');
};


// sync BE: Removed dead /vehicles api helper methods. Use anprService instead.

// ============================================================
// GATE ACCESS & TRAFFIC STATS (UC-107)
// ============================================================

/**
 * Lấy lịch sử ra vào thô (Raw logs)
 */
export const getAdminGateAccessLogs = async (params = {}, options) => {
    const query = buildQuery(params);
    return await get(`/admin/gate-access-logs${query}`, options);
};

/**
 * Lấy danh sách phiên ghép cặp (Paired sessions)
 */
export const getAdminGateAccessHistory = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/gate-access/admin/history${query}`);
};

/**
 * Xem chi tiết phiên ghép cặp
 */
export const getAdminGateAccessHistoryDetail = async (id) => {
    return await get(`/gate-access/admin/history/${id}`);
};

/**
 * Thống kê lưu lượng phương tiện
 */
export const getAdminVehicleTrafficStats = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/gate-access/admin/vehicle-traffic-stats${query}`);
};


// ============================================================
// CAMERA & IOT MANAGEMENT ENDPOINTS (ADDED)
// ============================================================

export const assignDeviceRoom = async (deviceId, data) => {
    return await post(`/iot-devices/${deviceId}/assign-room`, data);
};

export const configDeviceRtsp = async (deviceId, data) => {
    return await patch(`/iot-devices/${deviceId}/rtsp-config`, data);
};

export const rotateFaceServerToken = async (deviceId) => {
    return await post(`/iot-devices/${deviceId}/face-server/rotate`);
};

export const revokeFaceServerToken = async (deviceId) => {
    return await post(`/iot-devices/${deviceId}/face-server/revoke`);
};

export const disableDevice = async (deviceId) => {
    return await post(`/iot-devices/${deviceId}/disable`);
};

export const enableDevice = async (deviceId) => {
    return await post(`/iot-devices/${deviceId}/enable`);
};

export const checkDeviceAvailability = async (deviceId) => {
    return await post(`/iot-devices/${deviceId}/check-availability`);
};

// ============================================================
// FACE ACCESS — Unmapped Verifies (FE-2)
// ============================================================

/**
 * Lấy danh sách verify chưa khớp mapping (chưa gán person↔user)
 * @param {object} params - { page, pageSize, deviceId, from, to }
 */
export const getUnmappedVerifies = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/face-access/unmapped-verifies${query}`);
};

/**
 * Gán person↔user cho verify chưa khớp
 * @param {object} data - { personId, userId } hoặc { verifyId, userId }
 */
export const mapUnmappedVerify = async (data) => {
    return await post(`/face-access/unmapped-verifies/map`, data);
};

// ============================================================
// B-M3: PERSON CONTROL LIST (Watchlist/Blocklist)
// ============================================================

export const getPersonControlList = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/person-control-list${query}`);
};

export const getPersonControlDetail = async (id) => {
    return await get(`/person-control-list/${id}`);
};

export const createPersonControl = async (data) => {
    return await post(`/person-control-list`, data);
};

export const updatePersonControl = async (id, data) => {
    return await patch(`/person-control-list/${id}`, data);
};

export const deletePersonControl = async (id) => {
    return await dele(`/person-control-list/${id}`);
};

// ============================================================
// B-M4: VEHICLE CONTROL LIST & REGISTRATIONS (ANPR)
// ============================================================

export { getVehicleControlList } from './anprService';

export const getVehicleControlDetail = async (id) => {
    return await get(`/anpr/admin/control-list/${id}`);
};

export const createVehicleControl = async (data) => {
    return await post(`/anpr/admin/control-list`, data);
};

export const updateVehicleControl = async (id, data) => {
    return await patch(`/anpr/admin/control-list/${id}`, data);
};

export const deleteVehicleControl = async (id) => {
    return await dele(`/anpr/admin/control-list/${id}`);
};

/** Đồng bộ lại 1 biển số kiểm soát sang HGVision. POST /anpr/admin/control-list/:id/hgvision-sync */
export const resyncVehicleControl = async (id) => {
    return await post(`/anpr/admin/control-list/${id}/hgvision-sync`, {});
};

/** Đồng bộ lại 1 xe đăng ký sang HGVision. POST /anpr/admin/vehicle-registrations/:id/hgvision-sync */
export const resyncVehicleRegistration = async (id) => {
    return await post(`/anpr/admin/vehicle-registrations/${id}/hgvision-sync`, {});
};

/** Đẩy hàng loạt xe đăng ký chưa đồng bộ sang HGVision. POST /anpr/admin/vehicle-registrations/hgvision-sync */
export const resyncAllVehicleRegistrations = async () => {
    return await post(`/anpr/admin/vehicle-registrations/hgvision-sync`, {});
};

// Đối soát ngay biển số SAVP ↔ HGVision (khôi phục bị xoá / báo lệch / xoá thừa).
export const reconcileHgvisionPlates = async () => {
    return await post(`/anpr/admin/vehicle-registrations/hgvision-reconcile`, {});
};

export const getAdminVehicleRegistrations = async (params = {}) => {
    // BE nhận `vehicle_type` (snake_case); `vehicleType` sẽ bị whitelist bỏ qua.
    const { vehicleType, ...rest } = params;
    const query = buildQuery(vehicleType !== undefined ? { ...rest, vehicle_type: vehicleType } : rest);
    return await get(`/anpr/admin/vehicle-registrations${query}`);
};

// ============================================================
// B-M9: VẬN HÀNH PHÒNG HỌP (No-Show, Early Vacancy, Room Status, Room Bookings)
// ============================================================

// B-M9.1 — Kiểm tra tác động xóa phòng
export const getRoomDeletionImpact = async (roomId) => {
    return await get(`/rooms/${roomId}/deletion-impact`);
};

// B-M9.2 — Trạng thái realtime tất cả phòng
export const getRoomsRealtimeStatus = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/rooms/realtime-status${query}`);
};

// B-M9.3 — Trạng thái chi tiết 1 phòng
export const getRoomStatus = async (roomId) => {
    return await get(`/rooms/${roomId}/status`);
};

// B-M9.4 — Danh sách đặt phòng
export const getRoomBookings = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/room-bookings${query}`);
};

// B-M9.5 — Lấy cấu hình No-Show
export const getNoShowConfig = async () => {
    return await get('/no-show-config');
};

// B-M9.6 — Cập nhật cấu hình No-Show (PUT, ≥1 field, forbidNonWhitelisted)
export const updateNoShowConfig = async (data) => {
    return await request('/no-show-config', { method: 'PUT', body: data });
};

// Cảnh báo phòng họp VPĐT chưa có người
export const getEmptyRoomAlertConfig = async () => {
    return await get('/empty-room-alert-config');
};

export const updateEmptyRoomAlertConfig = async (data) => {
    return await request('/empty-room-alert-config', { method: 'PUT', body: data });
};

// B-M9.6b — Lấy cấu hình Security Alerts (GET /security-alerts-config)
export const getSecurityAlertsConfig = async () => {
    return await get('/security-alerts-config');
};

// B-M9.6c — Cập nhật cấu hình Security Alerts (PUT /security-alerts-config)
export const updateSecurityAlertsConfig = async (data) => {
    return await request('/security-alerts-config', { method: 'PUT', body: data });
};

// B-M9.7 — Lấy cấu hình Early Vacancy
export const getEarlyVacancyConfig = async () => {
    return await get('/early-vacancy-config');
};

// B-M9.8 — Cập nhật cấu hình Early Vacancy (PUT, ≥1 field, forbidNonWhitelisted)
export const updateEarlyVacancyConfig = async (data) => {
    return await request('/early-vacancy-config', { method: 'PUT', body: data });
};

// Nhật ký ra/vào phòng họp từ event camera khuôn mặt.
// BE hỗ trợ phân trang + search server-side (xem BE_Plan_RoomAccessLog.md mục 1):
// page, limit, date, search (lọc theo tên người dùng).
export const getRoomAccessLog = async (roomId, date, params = {}, options) => {
    if (Array.isArray(roomId)) return await get(`/ivss/access-log${buildQuery({ date, ...params, roomIds: roomId })}`, options);
    const query = buildQuery({ date, ...params });
    if (!roomId || roomId === 'all') {
        return await get(`/ivss/access-log${query}`, options);
    }
    return await get(`/ivss/rooms/${roomId}/access-log${query}`, options);
};

// FaceID attendance cho phòng họp: đọc dữ liệu thật từ attendance_records.
export const getMeetingAttendance = async (meetingId, params = {}) => {
    const query = buildQuery(params);
    return await get(`/meetings/${meetingId}/attendance${query}`);
};

// Dev/mock API camera FaceID. Camera thật sau này chỉ cần gọi cùng contract về BE adapter.
export const mockFaceAttendance = async (meetingId, data = {}) => {
    return await post('/dev/mock-face-attendance', { meetingId, ...data });
};

export const mockCameraFaceScan = async (meetingId, data = {}) => {
    return await post('/dev/mock-camera-face-scan', { meetingId, ...data });
};

// UC-IVSS-ZONE — Nhật ký ra/vào khu vực (mirror getRoomAccessLog)
export const getZoneAccessLog = async (zoneId, date, params = {}) => {
    const query = buildQuery({ date, ...params });
    return await get(`/ivss/zones/${zoneId}/access-log${query}`);
};

/** Ra/vào của TẤT CẢ khu vực (tổng quan trang Quản lý khu vực) — mỗi event kèm zoneName/building/floor. */
export const getAllZonesAccessLog = async (params = {}) => {
    return await get(`/ivss/zones/access-log${buildQuery(params)}`);
};

/** Tên camera HGVision (hgvision.camera_channel_map) cho mục "Tùy chỉnh" của Tìm gần đây. */
export const getZoneAccessCameras = async () => {
    return await get('/ivss/zones/access-log/cameras', { skipToast: true });
};

// ── Analytics endpoints (Dashboard charts) ────────────────────────────────────

/**
 * Xu hướng cảnh báo an ninh theo ngày (7-30 ngày gần nhất).
 * Response: { data: { series: [{date, total, byType}], totalInPeriod } }
 * Note: byType chỉ chứa loại có count > 0, key vắng mặt = 0 — FE tự xử lý.
 */
export const getSecurityAlertsDailyTrend = async (params = {}) => {
    const query = buildQuery(params);
    return await get(`/analytics/security-alerts/daily-trend${query}`);
};

/**
 * Hoạt động hệ thống theo giờ (audit log, 24 bucket).
 * Response: { data: { date, buckets: [{hour, count}], totalToday } }
 */
export const getAuditActivityHourly = async (params = {}, options = {}) => {
    const query = buildQuery(params);
    return await get(`/analytics/audit-activity/hourly${query}`, options);
};

// ============================================================
// IOT DEVICE — AI CONFIG & STATUS SUMMARY (UC-51, UC-96, UC-48)
// ============================================================

export const getDeviceStatusSummary = async () => {
    return await get('/iot-devices/status-summary');
};

// GET /iot-devices/:id/connection-history?days= — lịch sử online/offline, uptime, sự cố.
export const getDeviceConnectionHistory = async (deviceId, days = 30) => {
    return await get(`/iot-devices/${deviceId}/connection-history${buildQuery({ days })}`);
};

export const updateDeviceAiConfig = async (deviceId, config) => {
    return await patch(`/iot-devices/${deviceId}/ai-config`, config);
};

// 2.2 Camera — cấu hình lưu trong metadata_json của thiết bị (layout / recording / recording_stats)
export const getAnprStats = async (date) => {
    return await get(`/iot-devices/anpr-stats${buildQuery({ date })}`);
};

export const getRecordingStorage = async () => {
    return await get(`/iot-devices/recording-storage`);
};

// Body: { floor_key, positions: [{ device_id, x, y, angle }], reset? }
export const saveCameraLayout = async (body) => {
    return await put(`/iot-devices/layout`, body);
};

// 2.2.4: ảnh mặt bằng theo tầng (nền cho sơ đồ lắp đặt). Ảnh cần token nên tải qua request → blob.
export const getFloorPlans = async () => {
    return await get(`/iot-devices/layout/floor-plans`);
};

export const getFloorPlanImage = async (floorKey) => {
    return await get(`/iot-devices/layout/floor-plans/image${buildQuery({ floor_key: floorKey })}`);
};

// FormData: file, floor_key, width, height (kích thước thật của ảnh, px).
export const uploadFloorPlan = async (formData) => {
    return await put(`/iot-devices/layout/floor-plan`, formData);
};

export const deleteFloorPlan = async (floorKey) => {
    return await dele(`/iot-devices/layout/floor-plan${buildQuery({ floor_key: floorKey })}`);
};

// Body: { mode, retention_days, bitrate_mbps, schedule: string[7] }
export const updateRecordingPolicy = async (deviceId, body) => {
    return await patch(`/iot-devices/${deviceId}/recording-policy`, body);
};

// UC-48: POST /iot-devices/:id/face-server/configure
// Body: { callback_protocol, callback_base_url?, allowed_source_ip?, heartbeat_path, verify_path, stranger_path, callback_enabled?,
//         base_url?, username?, password? }  — 3 field cuối: chiều BE→thiết bị (gọi API camera), password server tự mã hoá trước khi lưu
// Response.data: { device, one_time_callback_token }  — token chỉ xuất hiện 1 lần
export const configureFaceTerminal = async (deviceId, body) => {
    return await post(`/iot-devices/${deviceId}/face-server/configure`, body);
};

// ============================================================
// REPORT EXPORTS (UC-118)
// ============================================================

export const exportGateAccessReport = async (params = {}) => {
    return await post('/reports/gate-access/exports', params);
};

// ============================================================
// CAMPUS DASHBOARD — ZONE ANALYTICS
// ============================================================

// UC-110: GET /campus-dashboard/zones/:zoneId/timeline
// Query: { from: ISOString, to: ISOString, userId?: UUID }
// Max range: 31 ngày — BE trả 400 nếu vượt quá
export const getZonePresenceTimeline = async (zoneId, params = {}) => {
    const query = buildQuery(params);
    return await get(`/campus-dashboard/zones/${zoneId}/timeline${query}`);
};

export const updateAdminVehicleRegistration = (id, data) =>
    patch(`/anpr/admin/vehicle-registrations/${id}`, data);

export const updateAdminVehicleRegistrationStatus = (id, status) =>
    patch(`/anpr/admin/vehicle-registrations/${id}/status`, { status });

export const deleteAdminVehicleRegistration = (id) =>
    dele(`/anpr/admin/vehicle-registrations/${id}`);

export const getPendingVehicleApprovals = () => get('/anpr/admin/vehicle-approvals', { skipToast: true });
export const reviewVehicleRegistration = (id, data) => post(`/anpr/admin/vehicle-registrations/${id}/review`, data);
export const reviewVehicleChange = (id, data) => post(`/anpr/admin/vehicle-change-requests/${id}/review`, data);
export const bulkReviewVehicles = (data) => post('/anpr/admin/vehicle-approvals/bulk', data);
export const updateVehicleEditWindow = (data) => patch('/anpr/admin/vehicle-edit-window', data);
export const emergencyVehicleChange = (id, data) => post(`/anpr/admin/vehicle-registrations/${id}/emergency-change`, data);
export const emergencyVehicleDelete = (id, data) => post(`/anpr/admin/vehicle-registrations/${id}/emergency-delete`, data);
