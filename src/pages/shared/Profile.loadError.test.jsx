import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Profile from './Profile';
import { get } from '../../utils/request';

jest.mock('../../utils/request');
jest.mock('./MyPrivacyCard', () => () => null, { virtual: true });

beforeEach(() => {
    localStorage.setItem('user', JSON.stringify({ id: 'u1', fullName: 'Nhân viên thử', roles: ['SYSTEM_ADMIN'] }));
    window.history.replaceState(null, '', '/system-admin/profile');
});
afterEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/'); });

test('không tải được hồ sơ: báo lý do, không ghi nhầm là tài khoản bị khóa', async () => {
    get.mockRejectedValue({ success: false, status: 500, error: { message: 'Máy chủ đang gặp sự cố.' } });
    render(<MemoryRouter><Profile /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ đang gặp sự cố.');
    expect(screen.queryByText('Bị khóa')).not.toBeInTheDocument();
});
