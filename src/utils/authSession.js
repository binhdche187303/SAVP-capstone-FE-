import { setTokens } from './request';

/**
 * Trang chủ theo vai trò — dùng chung cho đăng nhập mật khẩu và đăng nhập UEL (SSO).
 * API trả user.roles: string[] (vd ["ADMIN"], ["MANAGER"], ["EMPLOYEE"]).
 */
export const getRedirectPathByRoles = (roles) => {
    if (!roles || !Array.isArray(roles) || roles.length === 0) {
        return '/employee';
    }
    const normalizedRoles = roles.map(r => (typeof r === 'string' ? r : r.roleCode || r.role_code || '').toUpperCase());
    if (normalizedRoles.includes('SYSTEM_ADMIN') || normalizedRoles.includes('ADMIN')) {
        return '/system-admin';
    }
    if (normalizedRoles.includes('BUSINESS_ADMIN')) {
        return '/business-admin';
    }
    if (normalizedRoles.includes('MANAGER')) {
        return '/manager';
    }
    if (normalizedRoles.includes('GUARD')) {
        return '/guard';
    }
    if (normalizedRoles.includes('TEACHER')) {
        return '/teacher';
    }
    if (normalizedRoles.includes('STUDENT')) {
        return '/student';
    }
    return '/employee';
};

// [2026-11-23] Đích sau đăng nhập do link mang theo (`/login?next=face` — mã QR "Dùng điện thoại"
// của màn đăng ký FaceID). Lưu sessionStorage để sống qua vòng chuyển hướng SSO UEL.
const POST_LOGIN_NEXT_KEY = 'postLoginNext';
const NEXT_SUFFIX = { face: '/face-register' };
// Link xem live cuộc họp: lưu `live:<chuỗi link>`. Chỉ nhận đúng dạng chuỗi link để không thành lỗ
// hổng chuyển hướng ra trang ngoài.
const LIVE_NEXT = /^live:([A-Za-z0-9_-]{43})$/;

/** Nhớ link live đang mở để đăng nhập xong (kể cả SSO UEL, mã xác thực 2 lớp) quay lại đúng link. */
export const rememberLiveLink = (token) => {
    const next = `live:${token}`;
    try {
        if (LIVE_NEXT.test(next)) sessionStorage.setItem(POST_LOGIN_NEXT_KEY, next);
    } catch { /* ignore */ }
};

/** Ghi nhớ `?next=` hợp lệ của trang đăng nhập (chỉ nhận giá trị trong NEXT_SUFFIX). */
export const rememberPostLoginNext = (search) => {
    try {
        const next = new URLSearchParams(search).get('next');
        if (next && NEXT_SUFFIX[next]) sessionStorage.setItem(POST_LOGIN_NEXT_KEY, next);
    } catch { /* ignore */ }
};

/** Trang sau đăng nhập: trang chủ vai trò, hoặc trang `next` đã ghi nhớ (dùng 1 lần). */
export const getPostLoginPath = (roles) => {
    const home = getRedirectPathByRoles(roles);
    let next = null;
    try {
        next = sessionStorage.getItem(POST_LOGIN_NEXT_KEY);
        sessionStorage.removeItem(POST_LOGIN_NEXT_KEY);
    } catch { /* ignore */ }
    const live = LIVE_NEXT.exec(next || '');
    if (live) return `/live/${live[1]}`;
    // Quản trị không có trang đăng ký FaceID.
    if (next === 'face' && (home === '/system-admin' || home === '/business-admin')) return home;
    return next && NEXT_SUFFIX[next] ? home + NEXT_SUFFIX[next] : home;
};

// ISO F15: tài khoản quản trị phải nhập mã xác thực 2 lớp — giữ challenge trong sessionStorage (không để trên URL).
const MFA_CHALLENGE_KEY = 'mfaChallenge';
export const MFA_PATH = '/login/mfa';

/** data có mfaRequired → lưu challenge, trả đường dẫn trang nhập mã; ngược lại null. */
export const stashMfaChallenge = (data) => {
    if (!data?.mfaRequired || !data.mfaToken) return null;
    try {
        sessionStorage.setItem(MFA_CHALLENGE_KEY, JSON.stringify({
            mfaToken: data.mfaToken,
            setup: data.setup || null,
            expiresAt: Date.now() + (Number(data.expiresIn) || 300) * 1000,
        }));
    } catch { /* ignore */ }
    return MFA_PATH;
};

export const readMfaChallenge = () => {
    try {
        const c = JSON.parse(sessionStorage.getItem(MFA_CHALLENGE_KEY) || 'null');
        return c && c.expiresAt > Date.now() ? c : null;
    } catch {
        return null;
    }
};

export const clearMfaChallenge = () => {
    try { sessionStorage.removeItem(MFA_CHALLENGE_KEY); } catch { /* ignore */ }
};

/** Lưu phiên đăng nhập (data của POST /auth/login hoặc /auth/sso/exchange). Trả đường dẫn trang sau đăng nhập. */
export const saveLoginSession = ({ accessToken, refreshToken, user }) => {
    setTokens(accessToken, refreshToken);
    localStorage.setItem('user', JSON.stringify(user));
    // ISO F14: BiometricConsentGate kiểm tra lại đồng ý sinh trắc sau khi có phiên mới.
    window.dispatchEvent(new Event('auth-session-saved'));
    return getPostLoginPath(user?.roles);
};
