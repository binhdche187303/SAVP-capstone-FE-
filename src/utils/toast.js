const TOAST_EVENT = 'app:toast';

const emit = (message, type = 'info', extra = {}) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { id, message, type, ...extra } }));
};

const toast = {
    success: (msg) => emit(msg, 'success'),
    error:   (msg) => emit(msg, 'error'),
    warning: (msg) => emit(msg, 'warning'),
    info:    (msg) => emit(msg, 'info'),
    // Dành cho utils/request: hộp dự phòng, ToastContainer chỉ bật khi trang không tự báo lỗi.
    requestError: (msg, { load = false } = {}) => emit(msg, 'error', { request: true, load }),
};

export { TOAST_EVENT };
export default toast;
