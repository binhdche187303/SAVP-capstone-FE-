/**
 * Cờ bật/tắt tính năng ở mức FE — chỉ ẩn UI, KHÔNG xóa code/service phía sau.
 * Đổi giá trị ở đây là bật/tắt được ngay, không cần sửa component.
 */

export const LIVE_SPEAKER_TAGGING_ENABLED = false;

const visitorMockFlag = process.env.REACT_APP_VISITOR_MOCK;
const reportMockFlag = process.env.REACT_APP_REPORT_MOCK;
const legacyMockFlag = process.env.REACT_APP_VISITOR_REPORT_MOCK === 'true';

export const VISITOR_MOCK_ENABLED = visitorMockFlag !== undefined
    ? visitorMockFlag === 'true'
    : legacyMockFlag;
export const REPORT_MOCK_ENABLED = reportMockFlag !== undefined
    ? reportMockFlag === 'true'
    : legacyMockFlag;
/** Dải "dữ liệu minh họa" hiện khi còn ít nhất một phân hệ dùng dữ liệu giả. */
export const ANY_DEMO_DATA = VISITOR_MOCK_ENABLED || REPORT_MOCK_ENABLED;
/**
 * Lịch họp cá nhân (/…/my-schedule) chạy bằng dữ liệu giả cho tới khi có API lịch VPĐT.
 * Chỉ bật minh họa khi REACT_APP_MEETING_CALENDAR_MOCK=true; mặc định dùng API thật /me/schedule.
 * Bản build production luôn tắt.
 */
export const MEETING_CALENDAR_MOCK_ENABLED = process.env.NODE_ENV !== 'production'
    && process.env.REACT_APP_MEETING_CALENDAR_MOCK === 'true';
/**
 * Đăng ký lịch họp trên SAVP. Đặt false để ẩn nút/menu "Đăng ký họp" (khi lịch họp chỉ lấy từ VPĐT);
 * route và trang BookMeeting luôn giữ nguyên.
 */
export const MEETING_BOOKING_ENABLED = true;

/** Chỉ ẩn UI/điều hướng tính năng họp của giảng viên; giữ nguyên toàn bộ code phía sau. */
export const TEACHER_MEETING_FEATURES_ENABLED = false;
/** Ẩn các mục đăng ký họp, tài liệu, biên bản và media ở các role người dùng. */
export const MEETING_FEATURES_ENABLED = false;
/** Ẩn chức năng duyệt lịch họp khỏi giao diện và điều hướng. */
export const MEETING_APPROVALS_ENABLED = false;
/**
 * Hộp thoại nhắc đăng ký FaceID khi vào hệ thống (BiometricReminderModal).
 * [2026-11-23] BẬT mặc định: ai chưa đăng ký / bị gỡ đều thấy khi vào, đóng được để làm sau
 * (nhắc lại ở phiên đăng nhập sau). Tắt hẳn: REACT_APP_BIOMETRIC_POPUP_ENABLED=false trong .env.
 */
export const BIOMETRIC_POPUP_ENABLED = process.env.REACT_APP_BIOMETRIC_POPUP_ENABLED !== 'false';
