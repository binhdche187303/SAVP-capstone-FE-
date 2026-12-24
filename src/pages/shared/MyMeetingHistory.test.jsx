import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { downloadReport } from '../../utils/exportExcel';
import MyMeetingHistory from './MyMeetingHistory';
import { getMyMeetingHistory } from '../../service/employeeServices';

jest.mock('../../utils/exportExcel', () => ({ ...jest.requireActual('../../utils/exportExcel'), downloadReport: jest.fn() }));
jest.mock('../../service/employeeServices', () => ({ getMyMeetingHistory: jest.fn() }));
const item = { meetingId: 'my-meeting', title: 'Cuộc họp của tôi', startTime: '2026-12-01T07:00:00Z', endTime: '2026-12-01T09:00:00Z', room: { roomName: 'A.102' }, organizerName: 'Nguyễn An', status: 'completed' };
beforeEach(() => { jest.clearAllMocks(); getMyMeetingHistory.mockResolvedValue({ data: { items: [item], total: 11, totalPages: 2 } }); });

test.each(['manager', 'teacher', 'employee'])('%s mở đúng chi tiết, dùng API cá nhân và có phân trang', async role => {
    render(<MemoryRouter initialEntries={[`/${role}/meeting-history`]}><MyMeetingHistory /></MemoryRouter>);
    expect(await screen.findByText('Cuộc họp của tôi')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem ghi nhận' })).toHaveAttribute('href', `/${role}/meeting-history/my-meeting`);
    expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ status: ['in_progress', 'completed', 'cancelled'], includeRooms: true, page: 1, limit: 10 }), { skipToast: true });
    fireEvent.click(screen.getByRole('button', { name: 'Sau' }));
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.anything()));
});

test('tìm kiếm từ BE, đổi bộ lọc về trang đầu và dùng ranh giới ngày Việt Nam', async () => {
    render(<MemoryRouter initialEntries={['/employee/meeting-history']}><MyMeetingHistory /></MemoryRouter>);
    await screen.findByText('Cuộc họp của tôi');
    fireEvent.click(screen.getByRole('button', { name: 'Sau' }));
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.anything()));
    fireEvent.change(screen.getByPlaceholderText('Tên hoặc mã cuộc họp...'), { target: { value: 'MT-01' } });
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'MT-01', page: 1 }), expect.anything()));
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-01' } });
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2026-12-01T00:00:00+07:00' }), expect.anything()));
});

test('không giữ danh sách cũ khi tải lỗi', async () => {
    render(<MemoryRouter initialEntries={['/manager/meeting-history']}><MyMeetingHistory /></MemoryRouter>);
    await screen.findByText('Cuộc họp của tôi');
    getMyMeetingHistory.mockRejectedValue(new Error('Không tải được lịch sử.'));
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được lịch sử.');
    expect(screen.queryByText('Cuộc họp của tôi')).not.toBeInTheDocument();
});


test('bộ lọc chung: chọn phòng, trạng thái, tháng và xóa bộ lọc', async () => {
    getMyMeetingHistory.mockResolvedValue({ data: { items: [{ ...item, status: 'cancelled' }], rooms: [{ id: 'room-1', roomName: 'A.102' }], total: 1, totalPages: 1 } });
    render(<MemoryRouter initialEntries={['/teacher/meeting-history']}><MyMeetingHistory /></MemoryRouter>);
    await screen.findByText('Cuộc họp của tôi');
    fireEvent.change(screen.getByLabelText('Phòng'), { target: { value: 'room-1' } });
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ roomId: 'room-1', page: 1 }), expect.anything()));
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'cancelled' } });
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ status: ['cancelled'] }), expect.anything()));
    fireEvent.click(screen.getByRole('button', { name: 'Tháng', exact: true }));
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ from: expect.stringMatching(/T00:00:00\+07:00$/), to: expect.stringMatching(/T23:59:59.999\+07:00$/) }), expect.anything()));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ roomId: undefined, from: undefined, to: undefined, status: ['in_progress', 'completed', 'cancelled'] }), expect.anything()));
});

const exportNow = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xuất file' }));
};

test('xuất Excel mọi trang theo bộ lọc đang chọn', async () => {
    getMyMeetingHistory.mockImplementation(async ({ page, limit }) => ({ data: { items: Array.from({ length: Math.min(limit, 120 - (page - 1) * limit) }, (_, i) => ({ ...item, meetingId: `m${(page - 1) * limit + i}` })), total: 120, totalPages: Math.ceil(120 / limit) } }));
    render(<MemoryRouter initialEntries={['/teacher/meeting-history']}><MyMeetingHistory /></MemoryRouter>);
    await screen.findAllByText('Cuộc họp của tôi');
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-01' } });
    await waitFor(() => expect(getMyMeetingHistory).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2026-12-01T00:00:00+07:00' }), expect.anything()));
    await screen.findAllByText('Cuộc họp của tôi');
    exportNow();
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    expect(getMyMeetingHistory).toHaveBeenCalledWith(expect.objectContaining({ page: 2, limit: 100, from: '2026-12-01T00:00:00+07:00' }), expect.anything());
    expect(downloadReport.mock.calls[0][0].sheets[0].rows).toHaveLength(120);
});
