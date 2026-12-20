import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MyMeetingAttendance from './MyMeetingAttendance';
import { getMyMeetingHistory } from '../../service/employeeServices';

jest.mock('../../service/employeeServices', () => ({ getMyMeetingHistory: jest.fn() }));

test('trạng thái lấy từ myAttendance (bản ghi điểm danh) và có link xem ảnh ghi nhận', async () => {
    getMyMeetingHistory.mockResolvedValue({ success: true, data: { items: [
        { meetingId: 'm1', title: 'Họp A102', startTime: '2026-12-18T10:45:00Z', endTime: '2026-12-18T11:00:00Z', room: { roomName: 'Phòng họp A102' },
            myAttendance: { category: 'present', checkInTime: '2026-12-18T10:40:00Z', checkOutTime: '2026-12-18T11:02:00Z', lateMinutes: null } },
        { meetingId: 'm2', title: 'Họp A114', startTime: '2026-12-18T10:45:00Z', endTime: '2026-12-18T11:00:00Z',
            myAttendance: { category: 'absent', checkInTime: null, checkOutTime: null, lateMinutes: null } },
    ], total: 2, totalPages: 1 } });
    render(<MemoryRouter initialEntries={['/employee/schedule?tab=attendance']}><MyMeetingAttendance /></MemoryRouter>);
    expect(await screen.findByText('Họp A102')).toBeInTheDocument();
    expect(screen.getByText(/Có mặt/)).toBeInTheDocument();
    expect(screen.getByText(/Vắng/)).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Xem ghi nhận/ });
    expect(links[0]).toHaveAttribute('href', '/employee/meeting-history/m1');
    expect(screen.getByText('17:40')).toBeInTheDocument();
});
