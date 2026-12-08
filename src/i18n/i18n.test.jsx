import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from './index';
import Tr from './Tr';
import LanguageSwitcher from './LanguageSwitcher';

afterEach(() => act(() => { i18n.changeLanguage('vi'); }));

test('mặc định tiếng Việt; bấm EN thì đổi chữ, lưu lựa chọn và đặt <html lang>', () => {
    render(<><LanguageSwitcher /><span><Tr>Trang chủ</Tr></span><span><Tr>Đăng xuất</Tr></span></>);
    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'VI' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Sign out')).toBeInTheDocument();
    expect(localStorage.getItem('savp.lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');

    fireEvent.click(screen.getByRole('button', { name: 'VI' }));
    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
});

test('câu chưa có bản dịch vẫn hiện tiếng Việt (không vỡ trang), kể cả câu có dấu : và .', () => {
    act(() => { i18n.changeLanguage('en'); });
    render(<><span><Tr>Câu chưa dịch: ví dụ 1.2</Tr></span><span><Tr>Mật khẩu:</Tr></span></>);
    expect(screen.getByText('Câu chưa dịch: ví dụ 1.2')).toBeInTheDocument();
    expect(screen.getByText('Password:')).toBeInTheDocument();
});
