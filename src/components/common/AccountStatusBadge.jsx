import { isAccountExpired } from '../../constants/partnerAccount';

const STATUS = {
    locked: ['Bị khóa', 'bg-red-50 text-red-700'],
    expired: ['Hết hạn', 'bg-orange-50 text-orange-700'],
    inactive: ['Tạm dừng', 'bg-slate-100 text-slate-600'],
    pending_reset: ['Chờ đổi mật khẩu', 'bg-amber-50 text-amber-700'],
    active: ['Hoạt động', 'bg-green-50 text-green-700'],
};

/** Trạng thái tài khoản, dùng chung để mọi trang gọi cùng một tên. */
const AccountStatusBadge = ({ user, className = '' }) => {
    const status = user?.locked ? 'locked' : isAccountExpired(user) ? 'expired' : user?.accountStatus;
    const [label, tone] = STATUS[status] || ['Chưa cung cấp', 'bg-slate-100 text-slate-600'];
    return <span data-ui-text="badge" className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${tone} ${className}`}>{label}</span>;
};

export default AccountStatusBadge;
