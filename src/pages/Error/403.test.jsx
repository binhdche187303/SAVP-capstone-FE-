import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Error403 from './403';

beforeEach(() => { localStorage.setItem('accessToken', 'a'); localStorage.setItem('user', '{"roles":["EMPLOYEE"]}'); });
afterEach(() => localStorage.clear());

test('có nút về trang chủ, không bắt đăng nhập lại mới thoát được', () => {
    render(<MemoryRouter><Error403 /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
    expect(localStorage.getItem('accessToken')).toBe('a');
});

test('đăng nhập bằng tài khoản khác: xóa phiên cũ, nếu không trang đăng nhập tự đưa về lại', () => {
    render(<MemoryRouter><Error403 /></MemoryRouter>);
    fireEvent.click(screen.getByRole('link', { name: 'Đăng nhập tài khoản khác' }));
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
});
