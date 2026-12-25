import { render, screen } from '@testing-library/react';
import AccountStatusBadge from './AccountStatusBadge';
import { PARTNER_DEPARTMENT_ID } from '../../constants/partnerAccount';

test.each([
    [{ accountStatus: 'active' }, 'Hoạt động'],
    [{ accountStatus: 'locked' }, 'Bị khóa'],
    [{ accountStatus: 'active', locked: true }, 'Bị khóa'],
    [{ accountStatus: 'inactive' }, 'Tạm dừng'],
    [{ accountStatus: 'pending_reset' }, 'Chờ đổi mật khẩu'],
    [{ accountStatus: 'active', departmentId: PARTNER_DEPARTMENT_ID, accountExpiresAt: '2020-01-01' }, 'Hết hạn'],
    [{}, 'Chưa cung cấp'],
    [undefined, 'Chưa cung cấp'],
])('trạng thái tài khoản %j hiện là %s', (user, label) => {
    render(<AccountStatusBadge user={user} />);
    expect(screen.getByText(label)).toBeInTheDocument();
});
