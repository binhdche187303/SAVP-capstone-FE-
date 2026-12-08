import { fireEvent, render, screen } from '@testing-library/react';
import SchoolFooter from './SchoolFooter';

it('mở và đóng thông tin liên hệ', () => {
    render(<SchoolFooter />);
    fireEvent.click(screen.getByRole('button', { name: 'Thông tin liên hệ', exact: true }));
    expect(screen.getByRole('dialog', { name: 'Thông tin liên hệ' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng', exact: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('cuộn lên đầu cả vùng nội dung quản trị và trang', () => {
    const scrollTo = jest.fn();
    const original = window.scrollTo;
    window.scrollTo = jest.fn();
    try {
        const { container } = render(<main style={{ overflowY: 'auto' }}><SchoolFooter /></main>);
        const main = container.querySelector('main');
        Object.defineProperties(main, { scrollHeight: { value: 1200 }, clientHeight: { value: 500 } });
        main.scrollTo = scrollTo;
        fireEvent.click(screen.getByRole('button', { name: 'Lên đầu trang' }));
        expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    } finally { window.scrollTo = original; }
});

it('nút gọi điện và bản đồ có liên kết hoạt động', () => {
    render(<SchoolFooter />);
    expect(screen.getByRole('link', { name: 'Gọi điện (028) 3 7244 555' })).toHaveAttribute('href', 'tel:02837244555');
    expect(screen.getAllByRole('link', { name: 'Sơ đồ đến trường' })).toHaveLength(2);
});

it('mở Messenger UEL và dùng trang hiện tại cho Discord, WhatsApp', () => {
    render(<SchoolFooter />);
    const toggle = screen.getByRole('button', { name: 'Kênh liên hệ' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Messenger' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Messenger' })).toHaveAttribute('href', 'https://m.me/uel.edu.vn');
    expect(screen.getByRole('link', { name: 'Discord' })).toHaveAttribute('href', window.location.href);
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', window.location.href);
    fireEvent.click(toggle);
    expect(screen.queryByRole('link', { name: 'Messenger' })).not.toBeInTheDocument();
});


it('rê chuột vào nút liên lạc hiện ba kênh và rời cụm nút thì thu lại', () => {
    render(<SchoolFooter />);
    const toggle = screen.getByRole('button', { name: 'Kênh liên hệ' });
    fireEvent.mouseEnter(toggle.parentElement);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Messenger' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Discord' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toBeVisible();
    fireEvent.mouseLeave(toggle.parentElement);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Messenger' })).not.toBeInTheDocument();
});
