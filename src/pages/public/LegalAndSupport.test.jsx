import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LegalAndSupport from './LegalAndSupport';

const open = (tab) => render(<MemoryRouter initialEntries={[`/system-admin/legal?tab=${tab}`]}><LegalAndSupport /></MemoryRouter>);

test('trang hỗ trợ không có biểu mẫu gửi đi không tới ai', () => {
    open('support');
    expect(screen.getByRole('heading', { name: 'Liên hệ hỗ trợ' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi yêu cầu hỗ trợ' })).not.toBeInTheDocument();
    expect(screen.getByText(/liên hệ quản trị hệ thống/)).toBeInTheDocument();
});

test('không còn mục tài liệu API ghi địa chỉ máy chủ cũ', () => {
    const { container } = open('overview');
    expect(screen.queryByRole('button', { name: 'Tài liệu API' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hướng dẫn sử dụng' }));
    expect(container).not.toHaveTextContent('Đặt phòng họp thông minh');
});
