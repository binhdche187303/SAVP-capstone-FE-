// Phòng ban đồng bộ từ UEL dùng luôn mã gốc của UEL (UUID) làm department_code — BE dựa vào mã này để
// khớp phòng ban mỗi lần đồng bộ lại, nên KHÔNG được đổi. Mã đó vô nghĩa với người dùng → không hiển thị.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** true = mã phòng ban là mã UEL (UUID), không cho sửa và không hiển thị. */
export const isUelDepartmentCode = (code) => UUID_RE.test(String(code || '').trim());

/** Mã để hiển thị: mã tự đặt (IT, HR…) giữ nguyên; mã UEL / trống → ''. */
export const displayDepartmentCode = (code) => (isUelDepartmentCode(code) ? '' : String(code || '').trim());
