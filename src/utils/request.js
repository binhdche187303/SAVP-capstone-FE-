import toast from './toast';
import { backendReady, getApiBaseUrl } from './backendResolver';
import { translateServerMessage } from './serverMessages';

// Giữ nguyên là export mutable (live binding ES module) vì vài file khác (DeviceManagement.jsx,
// sysAdminServices.js, EventSnapshotModal.jsx, ThumbnailImage.jsx, UserAvatar.jsx) import trực
// tiếp API_BASE_URL để dựng URL — reassign ở đây tự động phản ánh sang các nơi đó, không cần sửa.
export let API_BASE_URL = getApiBaseUrl();

const decodeUnicodeEscapes = (obj) => {
    if (obj === null || obj === undefined) return obj;
    if (typeof obj === 'string') {
        if (obj.includes('\\u')) {
            try {
                return obj.replace(/\\u([0-9a-fA-F]{4})/g, (match, grp) => {
                    return String.fromCharCode(parseInt(grp, 16));
                });
            } catch (e) {
                return obj;
            }
        }
        return obj;
    }
    if (Array.isArray(obj)) {
        return obj.map(decodeUnicodeEscapes);
    }
    if (typeof obj === 'object') {
        const decoded = {};
        for (const [key, value] of Object.entries(obj)) {
            decoded[key] = decodeUnicodeEscapes(value);
        }
        return decoded;
    }
    return obj;
};

// Token storage helpers
export const getAccessToken = () => localStorage.getItem('accessToken');
export const getRefreshToken = () => localStorage.getItem('refreshToken');
export const setTokens = (accessToken, refreshToken) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
};
export const clearTokens = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
};

// Chỉ giữ tùy chọn giao diện khi đăng xuất; mọi dữ liệu nghiệp vụ còn trong trình duyệt bị xóa.
// attendanceKiosk.deviceKey: mất khóa này là máy điểm danh không vào lại được link của nó.
const KEEP_ON_LOGOUT = new Set(['attendanceKiosk.deviceKey', 'theme', 'savp.lang', 'rememberedEmail', 'zonePresence.mode', 'rolePermission.roleOrder', 'permissionMatrix.hiddenRoles', 'permissionMatrix.hiddenModules']);
export const clearAppStorage = () => {
    try {
        Object.keys(localStorage).filter((key) => !KEEP_ON_LOGOUT.has(key)).forEach((key) => localStorage.removeItem(key));
        sessionStorage.clear();
    } catch { /* trình duyệt chặn storage */ }
};

/**
 * Xây dựng query string từ object, lọc bỏ các giá trị undefined, null, chuỗi rỗng
 * @param {Object} params - Tham số truy vấn
 * @returns {string} Chuỗi truy vấn đã serialize
 */
export const buildQuery = (params) => {
    if (!params) return '';
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') {
            if (Array.isArray(value)) {
                value.forEach(item => query.append(key, item));
            } else {
                query.append(key, value);
            }
        }
    }
    const qStr = query.toString();
    return qStr ? `?${qStr}` : '';
};

const isPublicEndpoint = (path) => {
    const publicPaths = [
        '/auth/login',
        '/auth/password-reset/request',
        '/auth/password-reset/confirm',
        '/auth/sso/',
        '/public/visitor-'
    ];
    // Normalize path (remove leading/trailing slashes for check)
    const normalizedPath = path.startsWith('/') ? path : '/' + path;
    return publicPaths.some(p => normalizedPath.startsWith(p));
};

const failure = (message, code) => ({ success: false, message, error: { message, code, requestId: null }, requestId: null });

// Yêu cầu đã hủy (rời trang) thì không báo.
const notifyError = (message, { skipToast, signal, method = 'GET' }) => {
    if (!skipToast && !signal?.aborted) toast.requestError(message, { load: method === 'GET' });
};

const expireSession = () => {
    clearTokens();
    window.dispatchEvent(new Event('auth-expired'));
    return failure('Phiên làm việc hết hạn. Vui lòng đăng nhập lại.', 'AUTH_EXPIRED');
};

const OTHER_TAB_WAIT_MS = 2000;

/**
 * Xin phiên mới, trả về access token. Máy chủ chỉ nhận mỗi refresh token một lần: mở nhiều thẻ thì thẻ
 * đến sau bị từ chối, khi đó dùng phiên thẻ kia vừa lưu. Mất mạng hay máy chủ đang khởi động lại thì
 * báo lỗi kết nối, không đăng xuất.
 */
const refreshSession = async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) throw expireSession();
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
    });
    const result = await response.json();
    if (response.ok && result.success) {
        setTokens(result.data.accessToken, result.data.refreshToken);
        return result.data.accessToken;
    }
    if (response.status !== 401 && response.status !== 403) throw new Error('refresh unavailable');
    if ((result.error?.code || result.code) === 'REFRESH_TOKEN_REVOKED') {
        for (const until = Date.now() + OTHER_TAB_WAIT_MS; Date.now() < until;) {
            if (getRefreshToken() && getRefreshToken() !== refreshToken) return getAccessToken();
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
    }
    throw expireSession();
};

let refreshing = null; // lần xin phiên mới đang chạy, dùng chung cho mọi yêu cầu của thẻ này

export const request = async (path, options = {}) => {
    // Chờ 1 lần dò backend CHÍNH lúc app khởi động (đã cache, các lần gọi sau await promise
    // đã resolve nên gần như không tốn thời gian) để chọn đúng domain trước khi bắn request.
    await backendReady;
    API_BASE_URL = getApiBaseUrl();

    const { method = 'GET', body, headers = {}, isPublic: customIsPublic, token: overrideToken } = options;
    const isPublic = customIsPublic !== undefined ? customIsPublic : isPublicEndpoint(path);
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

    const url = `${API_BASE_URL}${path.startsWith('/') ? path : '/' + path}`;

    const defaultHeaders = {
        'Accept': 'application/json',
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
    };

    // overrideToken cho phép trang khách gắn guestToken thay vì accessToken nhân viên
    const token = overrideToken ?? (isPublic ? null : getAccessToken());
    if (token) {
        defaultHeaders['Authorization'] = `Bearer ${token}`;
    }

    const config = {
        method,
        headers: defaultHeaders,
    };
    // signal: cho phép huỷ request (vd. useAuthImage huỷ khi unmount).
    if (options.signal) config.signal = options.signal;

    if (body) {
        config.body = isFormData ? body : JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(url, config);

        if (response.status === 401 && !isPublic) {
            // Yêu cầu khác hoặc thẻ khác đã làm mới phiên rồi thì chỉ cần gọi lại bằng phiên mới.
            let fresh = getAccessToken();
            if (!fresh || fresh === token) {
                refreshing = refreshing || refreshSession().finally(() => { refreshing = null; });
                fresh = await refreshing;
            }
            config.headers['Authorization'] = `Bearer ${fresh}`;
            response = await fetch(url, config);
        }
    } catch (error) {
        const failed = error?.success === false && error.error
            ? error
            : failure('Lỗi mạng: Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại đường truyền.', 'CONNECTION_ERROR');
        notifyError(failed.error.message, options);
        throw failed;
    }

    return handleResponse(response, options);
};

const handleResponse = async (response, options = {}) => {
    const contentType = response.headers.get('Content-Type') || '';
    if (
        contentType.includes('spreadsheetml') ||
        contentType.includes('wordprocessingml') ||
        contentType.includes('excel') ||
        contentType.includes('pdf') ||
        contentType.includes('octet-stream') ||
        contentType.includes('image') ||
        contentType.includes('video')
    ) {
        try {
            const blob = await response.blob();
            return {
                success: true,
                isBlob: true,
                data: blob
            };
        } catch (e) {
            if (!options.signal?.aborted) console.error('Lỗi đọc blob:', e);
        }
    }

    let result;
    try {
        const rawBody = await response.text();
        if (!rawBody.trim()) throw new Error('Empty response body');
        const parsed = JSON.parse(rawBody);
        result = decodeUnicodeEscapes(parsed);
    } catch (e) {
        if (!options.signal?.aborted) {
            console.error('[request] Invalid JSON response', {
                url: response.url,
                status: response.status,
                contentType,
                reason: e?.message,
            });
        }
        const parseError = failure(`Lỗi hệ thống: Phản hồi không hợp lệ từ máy chủ (${response.status})`, 'INVALID_RESPONSE');
        notifyError(parseError.error.message, options);
        throw parseError;
    }

    if (!response.ok || result.success === false) {
        const errorDetail = result.error || {};
        let message = result.message || errorDetail.message || 'Đã xảy ra lỗi hệ thống.';
        // BE trả lỗi 2 dạng: { error: { code, details } } hoặc { code, message, details } (HttpException của NestJS).
        const code = errorDetail.code || result.code || 'UNKNOWN_ERROR';
        let requestId = result.requestId || errorDetail.requestId || 'unknown';

        // Backend chặn vì tài khoản phải đổi mật khẩu → mở hộp thoại bắt buộc (ForcePasswordChangeGate).
        if (response.status === 403 && code === 'MUST_CHANGE_PASSWORD') {
            window.dispatchEvent(new Event('auth-must-change-password'));
        }

        if (typeof message === 'string') {
            if (message.startsWith('Cannot ') && (message.includes('POST') || message.includes('GET') || message.includes('PUT') || message.includes('DELETE') || message.includes('PATCH'))) {
                message = 'Lỗi hệ thống: Đường dẫn không tồn tại hoặc chưa được hỗ trợ.';
            } else if (message === 'Internal Server Error' || response.status >= 500) {
                message = 'Lỗi hệ thống: Máy chủ đang gặp sự cố.';
            } else if (response.status === 404 && message.includes('Not Found')) {
                message = 'Lỗi hệ thống: Không tìm thấy dữ liệu yêu cầu.';
            } else {
                message = translateServerMessage(message);
            }
        }

        if (requestId === 'unknown' || requestId === 'N/A') {
            requestId = null;
        }

        const errorObj = {
            success: false,
            message,
            error: {
                message: message,
                code: code,
                requestId: requestId,
                details: errorDetail.details ?? result.details
            },
            status: response.status,
            requestId: requestId
        };

        notifyError(message, options);

        throw errorObj;
    }

    // Mock API Adapter: json-server returns direct objects/arrays. Wrap them.
    if (result && typeof result.success === 'undefined') {
        return {
            success: true,
            data: result
        };
    }

    return result;
};

export const get = (path, options = {}) => request(path, { ...options, method: 'GET' });
export const post = (path, body, options = {}) => request(path, { ...options, method: 'POST', body });

export const patch = (path, body, options = {}) => {
    let actualPath = path;
    let actualOptions = options;
    if (typeof options === 'string' || typeof options === 'number') {
        actualPath = `${path}/${options}`;
        actualOptions = {};
    }
    return request(actualPath, { ...actualOptions, method: 'PATCH', body });
};

export const put = (path, body, options = {}) => request(path, { ...options, method: 'PUT', body });

export const dele = (path, options = {}) => {
    let actualPath = path;
    let actualOptions = options;
    if (typeof options === 'string' || typeof options === 'number') {
        actualPath = `${path}/${options}`;
        actualOptions = {};
    }
    return request(actualPath, { ...actualOptions, method: 'DELETE' });
};
