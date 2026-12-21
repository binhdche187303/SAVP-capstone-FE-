import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import GatePresenceManagement from './GatePresenceManagement';
import { getCampusPresence } from '../../service/campusService';

jest.mock('../../service/campusService', () => ({ getCampusPresence: jest.fn() }));

const RESPONSE = {
    success: true,
    data: {
        summary: { present: 1, arrivals: 2, people: 2, totalMinutes: 300 },
        rows: [
            { userId: 'u1', fullName: 'Nguyễn Văn A', employeeCode: '01', roleName: 'Giảng viên', firstSeen: '2026-12-21T01:00:00Z', lastSeen: '2026-12-21T05:00:00Z', lastLocation: 'Tòa A – Thang máy giữa', lastSource: 'face', lastDirection: null, plateNumber: null, sightings: 30, days: 1, minutes: 240, isPresent: true },
            { userId: 'u2', fullName: 'Trần Thị B', employeeCode: '02', roleName: null, firstSeen: '2026-12-21T02:00:00Z', lastSeen: '2026-12-21T03:00:00Z', lastLocation: 'Cổng 2', lastSource: 'gate', lastDirection: 'leave', plateNumber: '59A12345', sightings: 3, days: 1, minutes: 60, isPresent: false },
        ],
    },
};

const renderPage = () => render(
    <MemoryRouter initialEntries={['/system-admin/gate-presence']}>
        <Routes>
            <Route path="/system-admin/gate-presence" element={<GatePresenceManagement />} />
        </Routes>
    </MemoryRouter>,
);

beforeEach(() => {
    jest.clearAllMocks();
    getCampusPresence.mockResolvedValue(RESPONSE);
});

test('hiện tối đa 4 card chuẩn có màu, icon và giữ thao tác làm mới', async () => {
    renderPage();
    await waitFor(() => expect(getCampusPresence).toHaveBeenCalledTimes(1));

    const stats = screen.getByRole('group', { name: 'Thống kê hiện diện khuôn viên' });
    expect(stats.querySelectorAll('[data-stat-card="standard"]')).toHaveLength(4);
    ['Đang có mặt', 'Lượt đến trường', 'Người có dữ liệu hiện diện', 'Tổng thời gian quy đổi'].forEach((label) => {
        expect(within(stats).getByRole('group', { name: label }).querySelector('svg')).toBeInTheDocument();
    });
    expect(stats.querySelector('[data-tone="blue"]')).toBeInTheDocument();
    expect(stats.querySelector('[data-tone="success"]')).toBeInTheDocument();
    expect(stats.querySelector('[data-tone="warning"]')).toBeInTheDocument();
    expect(stats.querySelector('[data-tone="slate"]')).toBeInTheDocument();
    expect(within(stats).queryByRole('group', { name: 'Khác' })).not.toBeInTheDocument();

    const refresh = screen.getByRole('button', { name: 'Làm mới' });
    await waitFor(() => expect(refresh).toBeEnabled());
    fireEvent.click(refresh);
    await waitFor(() => expect(getCampusPresence).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(refresh).toBeEnabled());
});

test('hiện người theo mọi camera: trạng thái, nơi thấy cuối, biển số', async () => {
    renderPage();
    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(getCampusPresence).toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(String), to: expect.any(String) }), { skipToast: true });
    expect(screen.getByText('Tòa A – Thang máy giữa')).toBeInTheDocument();
    expect(screen.getByText('Đã ra cổng')).toBeInTheDocument();
    expect(screen.getByText('59A12345')).toBeInTheDocument();
});
