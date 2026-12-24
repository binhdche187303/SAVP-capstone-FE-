import { changeFilter } from '../../testUtils/filterSelection';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MeetingAttendanceAdmin from './MeetingAttendanceAdmin';
import { getMeetings, getDepartments } from '../../service/businessAdminServices';

jest.mock('../../service/businessAdminServices', () => ({ getMeetings: jest.fn(), getDepartments: jest.fn() }));
jest.mock('../../components/meeting/MeetingPresenceIVSS', () => () => <div>Chi tiết chuyên cần</div>);

beforeEach(() => {
    jest.clearAllMocks();
    getDepartments.mockResolvedValue({ success: true, data: [] });
    getMeetings.mockImplementation(async ({ status, page = 1, limit }) => {
        const total = status === 'in_progress' ? 25 : status === 'scheduled' ? 2 : 4;
        const start = (page - 1) * limit;
        return { success: true, data: { items: Array.from({ length: Math.min(limit, Math.max(0, total - start)) }, (_, index) => ({
            id: `${status}-${start + index}`, title: `Cuộc họp ${status} ${start + index + 1}`,
            startTime: '2026-11-14T08:00:00+07:00', endTime: '2026-11-14T09:00:00+07:00',
        })), meta: { total, totalPages: Math.ceil(total / limit), limit } } };
    });
});

const renderPage = () => render(<MemoryRouter initialEntries={['/business-admin/meeting-attendance']}><MeetingAttendanceAdmin /></MemoryRouter>);

test('mặc định mở cuộc họp đang diễn ra; có tab sắp diễn ra; đổi trạng thái về trang 1', async () => {
    renderPage();
    const cards = within(screen.getByRole('group', { name: 'Trạng thái cuộc họp' }));
    await cards.findByRole('button', { name: 'Đang diễn ra 25' });
    expect(cards.getByRole('button', { name: 'Đang diễn ra 25' })).toHaveAttribute('aria-pressed', 'true');
    expect(await cards.findByRole('button', { name: 'Sắp diễn ra 2' })).toHaveAttribute('aria-pressed', 'false');
    expect(cards.getByRole('button', { name: 'Đã kết thúc 4' })).toHaveAttribute('aria-pressed', 'false');
    await screen.findByText('Hiển thị 1–10 / 25 cuộc họp');
    fireEvent.click(screen.getByRole('button', { name: 'Sau', exact: true }));
    await screen.findByText('Hiển thị 11–20 / 25 cuộc họp');
    fireEvent.click(cards.getByRole('button', { name: 'Sắp diễn ra 2' }));
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Phân trang' })).not.toBeInTheDocument());
    expect(getMeetings).toHaveBeenCalledWith(expect.objectContaining({ status: 'scheduled', page: 1, limit: 10 }));
    expect(cards.getByRole('button', { name: 'Sắp diễn ra 2' })).toHaveAttribute('aria-pressed', 'true');
});

test('vào trang mặc định xem trong ngày hôm nay', async () => {
    renderPage();
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    expect(screen.getByRole('button', { name: 'Ngày', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(getMeetings).toHaveBeenCalledWith(expect.objectContaining({ limit: 10, from: `${today}T00:00:00+07:00`, to: `${today}T23:59:59+07:00` })));
    await screen.findByText('Hiển thị 1–10 / 25 cuộc họp');
});

test('ba thẻ trạng thái nằm một hàng, không còn hai dòng mô tả', async () => {
    renderPage();
    const group = screen.getByRole('group', { name: 'Trạng thái cuộc họp' });
    await within(group).findByRole('button', { name: 'Đang diễn ra 25' });
    expect(group).toHaveAttribute('data-stat-columns', '3');
    expect(group.parentElement).toHaveClass('meeting-attendance-status');
    expect(screen.queryByText(/Xem thời lượng tham dự thực tế/)).toBeNull();
    expect(screen.queryByText(/Chế độ giám sát/)).toBeNull();
});

test('both totals follow the same date range as the list', async () => {
    renderPage();
    await screen.findByText('Hiển thị 1–10 / 25 cuộc họp');
    getMeetings.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Năm', exact: true }));
    const from = `${new Date().getFullYear()}-01-01T00:00:00+07:00`;
    for (const status of ['in_progress', 'scheduled', 'completed']) {
        await waitFor(() => expect(getMeetings).toHaveBeenCalledWith(expect.objectContaining({ status, limit: 1, from })));
    }
});

test('department and search filter automatically; clearing resets dates, criteria and page', async () => {
    const departmentId = '11111111-1111-4111-8111-111111111111';
    getDepartments.mockResolvedValue({ success: true, data: [{ id: departmentId, name: 'Phòng Công nghệ' }] });
    renderPage();
    fireEvent.click(screen.getByRole('combobox'));
    await screen.findByRole('option', { name: 'Phòng Công nghệ' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await screen.findByText('Hiển thị 1–10 / 25 cuộc họp');
    changeFilter(screen.getByPlaceholderText('Tên cuộc họp...'), { target: { value: 'Kế hoạch' } });
    changeFilter(screen.getByRole('combobox'), { target: { value: departmentId } });
    await waitFor(() => expect(getMeetings).toHaveBeenCalledWith(expect.objectContaining({ departmentId, search: 'Kế hoạch', limit: 10, page: 1 })));
    for (const status of ['in_progress', 'scheduled', 'completed']) {
        await waitFor(() => expect(getMeetings).toHaveBeenCalledWith(expect.objectContaining({ departmentId, search: 'Kế hoạch', status, limit: 1 })));
    }
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sau', exact: true })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Sau', exact: true }));
    await screen.findByText('Hiển thị 11–20 / 25 cuộc họp');
    getMeetings.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    await screen.findByText('Hiển thị 1–10 / 25 cuộc họp');
    expect(screen.queryByRole('button', { name: 'Áp dụng' })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Tên cuộc họp...')).toHaveValue('');
    expect(screen.getByRole('combobox')).toHaveTextContent('Tất cả phòng ban');
    expect(getMeetings).toHaveBeenCalledWith({ status: 'in_progress', page: 1, limit: 10 });
    expect(getMeetings).toHaveBeenCalledWith({ status: 'scheduled', page: 1, limit: 1 });
});

test('nhãn trạng thái theo đúng trạng thái của từng cuộc họp', async () => {
    getMeetings.mockImplementation(async ({ limit }) => ({ success: true, data: {
        items: limit === 1 ? [] : [{ id: 'm1', title: 'Họp giao ban', status: 'completed', startTime: '2026-11-14T08:00:00+07:00', endTime: '2026-11-14T09:00:00+07:00' }],
        meta: { total: 1, totalPages: 1, limit },
    } }));
    renderPage();
    await screen.findByText('Họp giao ban');
    const row = screen.getByText('Họp giao ban').closest('div.bg-white, li, article') || document.body;
    expect(within(row).getAllByText('Đã kết thúc').length).toBeGreaterThan(0);
});
