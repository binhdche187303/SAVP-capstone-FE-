import { useLocation } from 'react-router-dom';

// Các thẻ trang chủ dùng chung cho nhân viên / giảng viên / trưởng đơn vị: đường dẫn phải theo
// khu vực đang đứng, gắn cứng /employee thì vai trò khác bị đẩy sang /403.
const AREAS = ['/manager', '/teacher', '/employee'];

export default function useAreaBase() {
    const { pathname } = useLocation();
    return AREAS.find((a) => pathname === a || pathname.startsWith(`${a}/`)) || '/employee';
}
