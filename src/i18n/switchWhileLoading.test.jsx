// Tệp riêng: chỉ lần tải từ điển đầu tiên của trang mới gặp lỗi này.
import { act, fireEvent, render, screen } from '@testing-library/react';
import './index';
import LanguageSwitcher from './LanguageSwitcher';

test('bấm EN nhiều lần khi từ điển chưa tải xong: về VI vẫn trả lại đủ tiếng Việt', async () => {
    const settle = () => act(() => new Promise((r) => { setTimeout(r, 300); }));
    render(<><LanguageSwitcher /><p>Đang có mặt</p></>);
    const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
    click('EN'); click('EN'); click('VI'); click('EN');
    await settle();
    expect(screen.queryByText('Đang có mặt')).toBeNull();
    click('VI');
    await settle();
    expect(screen.getByText('Đang có mặt')).toBeInTheDocument();
});
