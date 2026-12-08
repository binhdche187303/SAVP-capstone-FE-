// Kiểm tra từng ô của form khách đăng ký — trả về { tênÔ: thông báo } để báo lỗi ngay dưới ô,
// tất cả ô sai cùng lúc. Quy tắc bám theo backend (visitors/domain/visit-validators.ts,
// phone.util.ts, anpr/utils/plate-format.ts): FE chặn sớm, backend vẫn kiểm tra lại.

const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MARKUP = /[<>]/;
const ID_NUMBER = /^[A-Za-z0-9]+$/;
const PLATE_ALLOWED_CHARS = /^[A-Za-z0-9 .-]+$/;

/** Ô thuộc từng bước — thứ tự = thứ tự hiển thị (để focus ô sai đầu tiên). */
export const STEP_FIELDS = {
    0: ['fullName', 'phone', 'email', 'idNumber', 'organization'],
    1: ['host', 'purpose', 'scheduledFrom', 'scheduledTo', 'plateNumber'],
};

/** Như normalizeVnPhone ở backend: bỏ dấu cách/chấm/gạch, +84 / 84 → 0. */
export const normalizeVnPhone = (raw) => {
    let digits = String(raw ?? '').replace(/[^\d+]/g, '');
    if (digits.startsWith('+84')) digits = `0${digits.slice(3)}`;
    else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
    return digits.replace(/\D/g, '');
};

const fullNameError = (value) => {
    const v = String(value ?? '').trim();
    if (!v) return 'Vui lòng nhập họ tên khách';
    if (MARKUP.test(v)) return 'Họ tên khách không được chứa ký tự < hoặc >';
    if (v.length > 150) return 'Họ tên tối đa 150 ký tự';
    return null;
};

const phoneError = (value) => {
    if (!String(value ?? '').trim()) return 'Vui lòng nhập số điện thoại';
    if (!/^0\d{9}$/.test(normalizeVnPhone(value))) return 'Số điện thoại không hợp lệ — cần 10 chữ số, bắt đầu bằng 0 (ví dụ: 0912345678)';
    return null;
};

const emailError = (value) => {
    const v = String(value ?? '').trim();
    if (!v) return 'Vui lòng nhập email để nhận kết quả duyệt';
    if (!EMAIL.test(v) || v.length > 255) return 'Email không đúng định dạng (ví dụ: ten@gmail.com)';
    return null;
};

const idNumberError = (value) => {
    const v = String(value ?? '').trim();
    if (!v) return null;
    if (!ID_NUMBER.test(v)) return 'Số CCCD / hộ chiếu chỉ gồm chữ và số, không dấu, không khoảng trắng';
    if (v.length < 6 || v.length > 20) return 'Số CCCD / hộ chiếu dài 6–20 ký tự';
    return null;
};

const organizationError = (value) => {
    const v = String(value ?? '');
    if (MARKUP.test(v)) return 'Tên đơn vị không được chứa ký tự < hoặc >';
    if (v.trim().length > 200) return 'Tên đơn vị tối đa 200 ký tự';
    return null;
};

const plateError = (value) => {
    const v = String(value ?? '').trim();
    if (!v) return null;
    if (!PLATE_ALLOWED_CHARS.test(v)) return 'Biển số chỉ được chứa chữ, số, dấu cách, dấu gạch ngang (-) hoặc dấu chấm (.)';
    const plate = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const digits = plate.replace(/[^0-9]/g, '').length;
    if (plate.length < 5 || plate.length > 10 || !/[A-Z]/.test(plate) || digits < 4) {
        return 'Biển số không đúng định dạng (ví dụ: 30F-256.58)';
    }
    return null;
};

const scheduleErrors = ({ scheduledFrom, scheduledTo } = {}, now) => {
    const from = new Date(scheduledFrom).getTime();
    const to = new Date(scheduledTo).getTime();
    const errors = {};
    if (Number.isNaN(from) || from < now - 5 * 60 * 1000) errors.scheduledFrom = 'Thời gian bắt đầu không được ở quá khứ';
    if (Number.isNaN(to) || (!Number.isNaN(from) && to <= from)) errors.scheduledTo = 'Thời gian kết thúc phải sau thời gian bắt đầu';
    else if (!Number.isNaN(from) && to - from > 7 * DAY_MS) errors.scheduledTo = 'Khung giờ hẹn tối đa 7 ngày';
    return errors;
};

/** Lỗi của mọi ô ở bước `step` (0 = thông tin khách, 1 = chuyến thăm). Ô hợp lệ không có trong kết quả. */
export const validateVisitorFields = (step, form, now = Date.now()) => {
    const v = form.visitor || {};
    let errors = {};
    if (step === 0) {
        errors = {
            fullName: fullNameError(v.fullName),
            phone: phoneError(v.phone),
            email: emailError(v.email),
            idNumber: idNumberError(v.idNumber),
            organization: organizationError(v.organization),
        };
    } else if (step === 1) {
        errors = {
            host: form.host ? null : 'Vui lòng chọn người cần gặp',
            purpose: form.purpose ? null : 'Vui lòng chọn mục đích',
            ...scheduleErrors(form.schedule, now),
            plateNumber: plateError(v.plateNumber),
        };
    }
    return Object.fromEntries(Object.entries(errors).filter(([, msg]) => msg));
};
