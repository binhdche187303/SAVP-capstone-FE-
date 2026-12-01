import { Navigate, useParams } from 'react-router-dom';

/** Vai trò có trang chi tiết cuộc họp `<prefix>/meeting/:id`, theo thứ tự ưu tiên. */
const MEETING_PAGE_PREFIX = [
    ['BUSINESS_ADMIN', '/business-admin'],
    ['MANAGER', '/manager'],
    ['TEACHER', '/teacher'],
    ['EMPLOYEE', '/employee'],
];

/**
 * Link chung `/meetings/:id` (VPĐT nhúng reportUrl) → trang chi tiết cuộc họp theo vai trò.
 * Chưa đăng nhập ⇒ về /login; vai trò không có trang họp (vd chỉ SYSTEM_ADMIN/STUDENT) ⇒ trang chủ của vai trò.
 */
export default function MeetingLinkRedirect() {
    const { id } = useParams();
    let user = null;
    try {
        user = JSON.parse(localStorage.getItem('user') || 'null');
    } catch { /* ignore */ }
    if (!user) return <Navigate to="/login" replace />;
    const roles = (user.roles || []).map((r) => (typeof r === 'string' ? r : r.roleCode || r.role_code || '').toUpperCase());
    const hit = MEETING_PAGE_PREFIX.find(([role]) => roles.includes(role));
    if (hit) return <Navigate to={`${hit[1]}/meeting/${id}`} replace />;
    if (roles.includes('SYSTEM_ADMIN') || roles.includes('ADMIN') || roles.includes('GUARD') || roles.includes('STUDENT')) {
        return <Navigate to={roles.includes('STUDENT') ? '/student' : roles.includes('GUARD') ? '/guard' : '/system-admin'} replace />;
    }
    return <Navigate to={`/employee/meeting/${id}`} replace />;
}
