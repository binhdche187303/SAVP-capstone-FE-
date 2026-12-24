import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MyMeetingHistoryDetail from './MyMeetingHistoryDetail';
import { get } from '../../utils/request';
import { downloadReport } from '../../utils/exportExcel';
jest.mock('../../utils/exportExcel', () => ({ ...jest.requireActual('../../utils/exportExcel'), downloadReport: jest.fn() }));
jest.mock('../../utils/request', () => ({ get: jest.fn() }));
const person = { userId: 'self', fullName: 'Nguyễn An', category: 'present', points: 0, accessEvents: [] };
const meeting = { title: 'Cuộc họp cá nhân', startTime: '2026-12-01T07:00:00Z', endTime: '2026-12-01T09:00:00Z', attendanceEnabled: true };
beforeEach(() => jest.clearAllMocks());
test.each(['employee', 'teacher', 'manager'])('%s uses the scoped history endpoint and shared attendance/history table', async area => {
    // Chủ trì/tổ chức (canViewAll) mới có ô tìm người tham dự; người tham dự thường chỉ thấy bản thân.
    get.mockResolvedValue({ data: { meeting, items: [person], canViewAll: area === 'manager' } });
    render(<MemoryRouter initialEntries={[`/${area}/meeting-history/m1`]}><Routes><Route path={`/${area}/meeting-history/:id`} element={<MyMeetingHistoryDetail />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('region', { name: 'Lịch sử · Nguyễn An' })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/attendance/penalty-report/my-meetings/m1', { skipToast: true });
    expect(screen.queryByRole('button', { name: 'Xem', exact: true })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Lịch sử · Nguyễn An' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Nhật ký ra/vào · Nguyễn An' })).toBeInTheDocument();
    // Giống chi tiết báo cáo điểm chuyên cần: bảng tình trạng + lịch sử ra/vào (ảnh, camera).
    expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual(
        ['Nhân sự', 'Vào lần đầu', 'Ra lần cuối', 'Tình trạng', 'Lý do / ghi chú', 'Điểm', 'Thời gian', 'Hướng', 'Ảnh', 'Camera']);
    expect(screen.getByText('Có mặt')).toBeInTheDocument();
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

test.each([['employee', 1], ['teacher', 1], ['manager', 3]])('%s: bảng tình trạng như báo cáo + lịch sử ra/vào có phân trang (%i người)', async (area, count) => {
    const events = Array.from({ length: 12 }, (_, index) => ({ id: `event-${index}`, eventTime: new Date(Date.UTC(2026, 11, 1, 1, index * 10)).toISOString(), direction: index % 2 ? 'leave' : 'enter', source: 'camera' }));
    const items = [{ ...person, fullName: 'Tôi', category: 'late', lateMinutes: 11, points: -1, accessEvents: events },
        { ...person, userId: 'colleague-1', fullName: 'Nguyễn Bình', accessEvents: events.slice(0, 4) },
        { ...person, userId: 'colleague-2', fullName: 'Trần Dũng', category: 'absent', points: -2, accessEvents: [] }];
    get.mockResolvedValue({ data: { meeting, items: items.slice(0, count), canViewAll: count > 1 } });
    render(<MemoryRouter initialEntries={[`/${area}/meeting-history/m1`]}><Routes><Route path={`/${area}/meeting-history/:id`} element={<MyMeetingHistoryDetail />} /></Routes></MemoryRouter>);
    expect(await screen.findByText('Đi trễ (11p)')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Điểm', exact: true })).toBeInTheDocument();
    expect(screen.getByText('-1')).toBeInTheDocument();
    if (area === 'manager') {
        // Nhiều người: mỗi người 1 dòng, bấm "Xem" để mở lịch sử của đúng người đó.
        expect(screen.queryByRole('region', { name: 'Lịch sử · Tôi' })).not.toBeInTheDocument();
        expect(screen.getByText('Vắng mặt')).toBeInTheDocument();
        fireEvent.click(screen.getAllByRole('button', { name: 'Xem', exact: true })[0]);
    } else {
        expect(screen.queryByText('Nguyễn Bình')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Xem', exact: true })).not.toBeInTheDocument();
    }
    const ownHistory = await screen.findByRole('region', { name: /^Lịch sử/ });
    expect(within(ownHistory).getByText('Hiển thị 1–10 / 12 lượt ra/vào')).toBeInTheDocument();
    fireEvent.click(within(ownHistory).getByRole('button', { name: 'Sau', exact: true }));
    expect(within(ownHistory).getByText('Hiển thị 11–12 / 12 lượt ra/vào')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/attendance/penalty-report/my-meetings/m1', { skipToast: true });
    expect(screen.getByRole('link', { name: 'Lịch sử cuộc họp' })).toHaveAttribute('href', `/${area}/meeting-history`);
});

test('người tham dự thường chỉ thấy ghi nhận của mình, kể cả lượt camera không rõ hướng', async () => {
    const events = [{ id: 'e1', eventTime: '2026-12-01T06:50:00Z', direction: 'seen', source: 'camera', deviceName: 'T1-5' }];
    get.mockResolvedValue({ data: { meeting, items: [{ ...person, accessEvents: events }], canViewAll: false } });
    render(<MemoryRouter initialEntries={['/employee/meeting-history/m1']}><Routes><Route path="/employee/meeting-history/:id" element={<MyMeetingHistoryDetail />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Ghi nhận của bạn' })).toBeInTheDocument();
    expect(screen.getByText('Ghi nhận', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Họ tên, email hoặc mã nhân viên...')).not.toBeInTheDocument();
});

const exportNow = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xuất file' }));
};

test('xuất Excel những người đang hiện trên màn hình', async () => {
    get.mockResolvedValue({ data: { meeting, items: [person, { ...person, userId: 'b', fullName: 'Trần Bình' }], canViewAll: true } });
    render(<MemoryRouter initialEntries={['/teacher/meeting-history/m1']}><Routes><Route path="/teacher/meeting-history/:id" element={<MyMeetingHistoryDetail />} /></Routes></MemoryRouter>);
    fireEvent.change(await screen.findByPlaceholderText('Họ tên, email hoặc mã nhân viên...'), { target: { value: 'Bình' } });
    exportNow();
    await screen.findByText('Trần Bình');
    expect(downloadReport).toHaveBeenCalledTimes(1);
    expect(downloadReport.mock.calls[0][0].sheets[0].rows.map(r => r.name)).toEqual(['Trần Bình']);
});
