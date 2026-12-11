import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MyMeetingHistoryDetail from './MyMeetingHistoryDetail';
import { get } from '../../utils/request';
jest.mock('../../utils/request', () => ({ get: jest.fn() }));
const person = { userId: 'self', fullName: 'Nguyễn An', category: 'present', points: 0, accessEvents: [] };
const meeting = { title: 'Cuộc họp cá nhân', startTime: '2026-12-01T07:00:00Z', endTime: '2026-12-01T09:00:00Z', attendanceEnabled: true };
beforeEach(() => jest.clearAllMocks());
test.each(['employee', 'teacher', 'manager'])('%s uses the scoped history endpoint and shared attendance/history table', async area => {
    get.mockResolvedValue({ data: { meeting, items: [person] } });
    render(<MemoryRouter initialEntries={[`/${area}/meeting-history/m1`]}><Routes><Route path={`/${area}/meeting-history/:id`} element={<MyMeetingHistoryDetail />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('region', { name: 'Lịch sử · Nguyễn An' })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/attendance/penalty-report/my-meetings/m1', { skipToast: true });
    expect(screen.queryByRole('button', { name: 'Xem', exact: true })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Lịch sử · Nguyễn An' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Nhật ký ra/vào · Nguyễn An' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual(['Thời gian', 'Hướng', 'Ảnh', 'Camera']);
    expect(screen.queryByText('Vào lần đầu')).not.toBeInTheDocument();
    expect(screen.queryByText('Ra lần cuối')).not.toBeInTheDocument();
    if (area === 'manager') expect(screen.getByPlaceholderText('Họ tên, email hoặc mã nhân viên...')).toBeInTheDocument();
    else expect(screen.queryByPlaceholderText('Họ tên, email hoặc mã nhân viên...')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lịch sử cuộc họp' })).toHaveAttribute('href', `/${area}/meeting-history`);
    expect(screen.queryByRole('link', { name: 'Mở cuộc họp' })).not.toBeInTheDocument();
});
test('does not render participant information when access is denied', async () => {
    get.mockRejectedValue(new Error('Không tìm thấy cuộc họp trong lịch sử của bạn'));
    render(<MemoryRouter initialEntries={['/employee/meeting-history/other']}><Routes><Route path="/employee/meeting-history/:id" element={<MyMeetingHistoryDetail />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy cuộc họp');
    expect(screen.queryByText('Nguyễn An')).not.toBeInTheDocument();
});

test.each([['employee', 1], ['teacher', 1], ['manager', 3]])('%s hiển thị lịch sử, phân trang và đóng/mở độc lập cho %i người', async (area, count) => {
    const events = Array.from({ length: 12 }, (_, index) => ({ id: `event-${index}`, eventTime: new Date(Date.UTC(2026, 11, 1, 1, index * 10)).toISOString(), direction: index % 2 ? 'leave' : 'enter', source: 'camera' }));
    const items = [{ ...person, fullName: 'Tôi', accessEvents: events },
        { ...person, userId: 'colleague-1', fullName: 'Nguyễn Bình', accessEvents: events.slice(0, 4) },
        { ...person, userId: 'colleague-2', fullName: 'Trần Dũng', accessEvents: [] }];
    get.mockResolvedValue({ data: { meeting, items: items.slice(0, count) } });
    render(<MemoryRouter initialEntries={[`/${area}/meeting-history/m1`]}><Routes><Route path={`/${area}/meeting-history/:id`} element={<MyMeetingHistoryDetail />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('region', { name: 'Lịch sử · Tôi' })).toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: /^Lịch sử ·/ })).toHaveLength(count);
    expect(screen.queryByRole('button', { name: 'Thu gọn' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xem', exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Điểm', exact: true })).not.toBeInTheDocument();
    const ownHistory = screen.getByRole('region', { name: 'Lịch sử · Tôi' });
    if (area === 'manager') {
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        const expandButtons = screen.getAllByRole('button', { name: /^Mở rộng lịch sử/ });
        expect(expandButtons).toHaveLength(3);
        expandButtons.forEach(button => {
            expect(button).toHaveAttribute('aria-expanded', 'false');
            fireEvent.click(button);
        });
    }
    expect(within(ownHistory).getAllByRole('row')).toHaveLength(11);
    expect(within(ownHistory).getAllByText('Vào', { exact: true })).toHaveLength(5);
    expect(within(ownHistory).getAllByText('Ra', { exact: true })).toHaveLength(5);
    expect(within(ownHistory).getByText('Hiển thị 1–10 / 12 lượt ra/vào')).toBeInTheDocument();
    fireEvent.click(within(ownHistory).getByRole('button', { name: 'Sau', exact: true }));
    expect(within(ownHistory).getAllByRole('row')).toHaveLength(3);
    expect(within(ownHistory).getByText('Hiển thị 11–12 / 12 lượt ra/vào')).toBeInTheDocument();
    if (area === 'manager') {
        const colleague = screen.getByRole('region', { name: 'Lịch sử · Nguyễn Bình' });
        expect(within(colleague).getAllByRole('row')).toHaveLength(5);
        expect(within(colleague).queryByRole('navigation', { name: 'Phân trang' })).not.toBeInTheDocument();
        expect(within(colleague).queryByText('Hiển thị 1–4 / 4 lượt ra/vào')).not.toBeInTheDocument();
        const collapse = within(ownHistory).getByRole('button', { name: 'Thu gọn lịch sử Tôi' });
        expect(collapse).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(collapse);
        expect(within(ownHistory).queryByRole('table')).not.toBeInTheDocument();
        expect(within(colleague).getByRole('table')).toBeInTheDocument();
        const expand = within(ownHistory).getByRole('button', { name: 'Mở rộng lịch sử Tôi' });
        expect(expand).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(expand);
        expect(within(ownHistory).getByText('Hiển thị 11–12 / 12 lượt ra/vào')).toBeInTheDocument();
    }
    fireEvent.click(within(ownHistory).getByRole('button', { name: 'Trước', exact: true }));
    expect(within(ownHistory).getAllByRole('row')).toHaveLength(11);
    expect(within(ownHistory).queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getAllByRole('table')).toHaveLength(count);
    if (count > 1) expect(screen.getByRole('heading', { name: 'Nguyễn Bình' })).toBeInTheDocument();
    if (area === 'manager') expect(screen.getByRole('region', { name: 'Lịch sử · Nguyễn Bình' })).toBeInTheDocument();
    else {
        expect(screen.queryByText('Nguyễn Bình')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^(Thu gọn|Mở rộng) lịch sử/ })).not.toBeInTheDocument();
    }
    expect(get).toHaveBeenCalledWith('/attendance/penalty-report/my-meetings/m1', { skipToast: true });
    expect(screen.getByRole('link', { name: 'Lịch sử cuộc họp' })).toHaveAttribute('href', `/${area}/meeting-history`);
});
