import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ZoneTimelineCard } from './ZoneManagement';
import { getZonePresenceTimeline } from '../../service/sysAdminServices';

jest.mock('../../service/sysAdminServices', () => ({
    ...jest.requireActual('../../service/sysAdminServices'),
    getZonePresenceTimeline: jest.fn(),
}));

// Thư viện bản đồ là ESM, jest không đọc được; thẻ này không dùng bản đồ.
jest.mock('../../components/anpr/CameraMapModal', () => () => null);
jest.mock('../../components/campus/ZoneLocationPicker', () => ({ __esModule: true, default: () => null, parseZoneCoordinates: () => null }));

const hourly = (at8) => Array.from({ length: 24 }, (_, hour) => ({ hour, appear: hour === 8 ? at8 : 0 }));
const DATA = {
    statusCounts: { all: 45, matched: 15, stranger: 30 },
    summary: { total: 45, hourly: hourly(45) },
    events: [
        { eventTime: '2026-12-24T01:00:00.000Z', eventType: 'appear', userId: 'u1', isStranger: false },
        { eventTime: '2026-12-24T01:05:00.000Z', eventType: 'appear', userId: null, isStranger: true },
    ],
};
const EMPTY = { statusCounts: { all: 0, matched: 0, stranger: 0 }, summary: { total: 0, hourly: hourly(0) }, events: [] };

beforeEach(() => getZonePresenceTimeline.mockReset());

test('có dữ liệu: nút lọc, biểu đồ và danh sách, tất cả = người quen + người lạ', async () => {
    getZonePresenceTimeline.mockResolvedValue({ success: true, data: DATA });
    render(<ZoneTimelineCard zoneId="cong-2" />);

    expect(await screen.findByText('2 lượt gần nhất (tổng 45)')).toBeInTheDocument();
    expect(screen.getByText('Số lượt xuất hiện theo giờ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tất cả 45' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Người quen 15' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Người lạ 30' })).toBeInTheDocument();
    // Mới nhất lên đầu, có cả ngày vì khoảng xem có thể dài.
    const rows = screen.getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(rows[0]).toMatch(/^(?=.*08:05:00)(?=.*24.12).*Người lạ/);
    expect(rows[1]).toContain('Người quen');
});

test('không có lượt nào: mọi loại khu vực hiện cùng một câu, không nhắc loại khu vực', async () => {
    getZonePresenceTimeline.mockResolvedValue({ success: true, data: EMPTY });
    render(<ZoneTimelineCard zoneId="cong-1" />);
    expect(await screen.findByText('Chưa có lượt nào trong khoảng thời gian này.')).toBeInTheDocument();
    expect(screen.queryByText(/không thuộc loại/)).not.toBeInTheDocument();
});

test('đổi bộ lọc thì tải lại ngay, kết quả cũ về muộn không đè lên', async () => {
    let lateAll;
    getZonePresenceTimeline.mockImplementation((_id, params) => params.status
        ? Promise.resolve({ success: true, data: { ...DATA, summary: { total: 30, hourly: hourly(30) } } })
        : new Promise((resolve) => { lateAll = resolve; }));
    render(<ZoneTimelineCard zoneId="cong-2" />);
    await waitFor(() => expect(lateAll).toBeDefined());

    fireEvent.click(screen.getByRole('button', { name: /^Người lạ/ }));
    expect(await screen.findByText('2 lượt gần nhất (tổng 30)')).toBeInTheDocument();
    expect(getZonePresenceTimeline).toHaveBeenLastCalledWith('cong-2', expect.objectContaining({ status: 'stranger' }));

    lateAll({ success: true, data: DATA });
    await Promise.resolve();
    expect(screen.queryByText('2 lượt gần nhất (tổng 45)')).not.toBeInTheDocument();
});
