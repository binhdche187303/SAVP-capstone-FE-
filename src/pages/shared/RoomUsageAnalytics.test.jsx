import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RoomUsageAnalytics from './RoomUsageAnalytics';
import { getRoomAnalytics, getNoShowStats, getRoomUtilizationRate, getRooms } from '../../service/businessAdminServices';
import fetchAllPages from '../../utils/fetchAllPages';
import { get } from '../../utils/request';

jest.mock('../../service/businessAdminServices', () => ({
    getRoomAnalytics: jest.fn(), getNoShowStats: jest.fn(),
    getRoomUtilizationRate: jest.fn(), getRooms: jest.fn(),
}));
jest.mock('../../utils/fetchAllPages', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../../utils/request', () => ({ ...jest.requireActual('../../utils/request'), get: jest.fn() }));
jest.mock('recharts', () => ({ ...jest.requireActual('recharts'), ResponsiveContainer: () => null }));

test('building choices and all analytics remain limited to meeting rooms after filtering', async () => {
    fetchAllPages.mockResolvedValue({ success: true, data: [{ siteName: 'Cơ sở chính' }] });
    getRoomAnalytics.mockResolvedValue({ success: true, data: { rooms: [], trend: [] } });
    getNoShowStats.mockResolvedValue({ success: true, data: null });
    getRoomUtilizationRate.mockResolvedValue({ success: true, data: null });
    render(<MemoryRouter initialEntries={['/business-admin/room-analytics']}><RoomUsageAnalytics /></MemoryRouter>);

    await screen.findByText('Không có dữ liệu phòng trong kỳ này');
    expect(fetchAllPages).toHaveBeenCalledWith(getRooms, { roomType: 'meeting_room' });
    for (const api of [getRoomAnalytics, getNoShowStats, getRoomUtilizationRate]) {
        expect(api).toHaveBeenLastCalledWith(expect.objectContaining({ roomType: 'meeting_room', preset: 'month' }));
    }

    fireEvent.click(screen.getByRole('combobox', { name: 'Tất cả tòa nhà' }));
    const building = await screen.findByRole('option', { name: 'Cơ sở chính' });
    await act(async () => { fireEvent.click(building); });
    await waitFor(() => {
        for (const api of [getRoomAnalytics, getNoShowStats, getRoomUtilizationRate]) {
            expect(api).toHaveBeenLastCalledWith(expect.objectContaining({ roomType: 'meeting_room', siteName: 'Cơ sở chính' }));
        }
    });
});

test('chi tiết phòng: ghi rõ ngày, chỉ báo "Không diễn ra" khi giờ họp đã qua mà không có ai', async () => {
    const at = (hours) => new Date(Date.now() + hours * 3600e3).toISOString();
    const meeting = (meetingId, title, status, start, end, extra = {}) => ({ meetingId, title, organizerName: 'Nguyễn Văn A', status, reservedStartTime: start, reservedEndTime: end, actualStartTime: null, actualEndTime: null, ...extra });
    fetchAllPages.mockResolvedValue({ success: true, data: [] });
    getRoomAnalytics.mockResolvedValue({ success: true, data: { rooms: [{ roomId: 'r1', roomName: 'Phòng họp A102', bookedHours: 2 }], trend: [] } });
    getNoShowStats.mockResolvedValue({ success: true, data: null });
    getRoomUtilizationRate.mockResolvedValue({ success: true, data: null });
    get.mockResolvedValue({ success: true, data: {
        room: { roomName: 'Phòng họp A102' }, heatmap: [],
        meetings: [
            meeting('m1', 'Họp đã xong', 'completed', '2026-12-23T08:00:00+07:00', '2026-12-23T09:30:00+07:00', { actualStartTime: '2026-12-23T08:05:00+07:00', actualEndTime: '2026-12-23T09:20:00+07:00' }),
            meeting('m2', 'Tập huấn nhiều ngày', 'completed', '2026-12-21T08:00:00+07:00', '2026-12-22T17:00:00+07:00'),
            meeting('m3', 'Họp đang chạy', 'in_progress', at(-1), at(1)),
            meeting('m4', 'Họp sắp tới', 'scheduled', at(24), at(25)),
        ],
    } });
    render(<MemoryRouter initialEntries={['/business-admin/room-analytics']}><RoomUsageAnalytics /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Phòng họp A102'));

    const cells = async (title) => [...(await screen.findByText(title)).closest('tr').querySelectorAll('td')].map((td) => td.textContent);
    expect((await cells('Họp đã xong')).slice(2)).toEqual(['08:00 – 09:30 · 23/12/2026', '08:05 – 09:20']);
    expect((await cells('Tập huấn nhiều ngày')).slice(2)).toEqual(['08:00 21/12 – 17:00 22/12', 'Không diễn ra']);
    expect((await cells('Họp đang chạy'))[3]).toBe('Đang diễn ra');
    expect((await cells('Họp sắp tới'))[3]).toBe('Chưa diễn ra');
});
