import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RoomUsageAnalytics from './RoomUsageAnalytics';
import { getRoomAnalytics, getNoShowStats, getRoomUtilizationRate, getRooms } from '../../service/businessAdminServices';
import fetchAllPages from '../../utils/fetchAllPages';

jest.mock('../../service/businessAdminServices', () => ({
    getRoomAnalytics: jest.fn(), getNoShowStats: jest.fn(),
    getRoomUtilizationRate: jest.fn(), getRooms: jest.fn(),
}));
jest.mock('../../utils/fetchAllPages', () => ({ __esModule: true, default: jest.fn() }));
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
