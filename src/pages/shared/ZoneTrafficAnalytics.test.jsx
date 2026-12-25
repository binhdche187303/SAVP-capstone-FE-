import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ZoneTrafficAnalytics from './ZoneTrafficAnalytics';
import { getZoneTraffic } from '../../service/campusService';
import { getZones } from '../../service/zoneServices';
import { getCameraGroups } from '../../service/cameraGroupServices';
import { downloadReport } from '../../utils/exportExcel';

jest.mock('../../utils/exportExcel', () => ({ ...jest.requireActual('../../utils/exportExcel'), downloadReport: jest.fn() }));
jest.mock('../../components/report/ExportMenu', () => ({ onExport }) => <button type="button" onClick={() => onExport('xlsx')}>Xuất thử</button>);
jest.mock('../../service/campusService', () => ({ getZoneTraffic: jest.fn() }));
jest.mock('../../service/zoneServices', () => ({ getZones: jest.fn() }));
jest.mock('../../service/cameraGroupServices', () => ({ getCameraGroups: jest.fn() }));
jest.mock('recharts', () => ({
    ResponsiveContainer: ({ children }) => <div>{children}</div>,
    LineChart: ({ children }) => <div>{children}</div>,
    Line: ({ dataKey, hide }) => <span data-testid={`line-${dataKey}`} data-hidden={String(Boolean(hide))} />,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
}));

const TRAFFIC = {
    success: true,
    data: {
        heatmap: [
            { zoneId: 'zone-a', zoneName: 'Sảnh A', building: 'A', floor: '1', avgOccupancy: 12, peakOccupancy: 20, totalCount: 120, relativeDensity: 1, peakAt: '2026-11-23T08:00:00.000Z' },
            { zoneId: 'zone-b', zoneName: 'Sảnh B', building: 'B', floor: '1', avgOccupancy: 7, peakOccupancy: 10, totalCount: 70, relativeDensity: 0.5, peakAt: '2026-11-23T08:00:00.000Z' },
        ],
        series: [
            { zoneId: 'zone-a', hourBucket: '2026-11-23T08:00:00.000Z', avgOccupancy: 12, totalCount: 120 },
            { zoneId: 'zone-b', hourBucket: '2026-11-23T08:00:00.000Z', avgOccupancy: 7, totalCount: 70 },
        ],
    },
};

beforeEach(() => {
    jest.clearAllMocks();
    getZoneTraffic.mockResolvedValue(TRAFFIC);
    getZones.mockResolvedValue({ success: true, data: [] });
    getCameraGroups.mockResolvedValue({ data: [] });
});

test('hiện tối đa 4 card chuẩn và giữ thao tác chọn khu vực trên biểu đồ', async () => {
    render(
        <MemoryRouter initialEntries={['/system-admin/zone-traffic']}>
            <Routes>
                <Route path="/system-admin/zone-traffic" element={<ZoneTrafficAnalytics />} />
            </Routes>
        </MemoryRouter>,
    );

    const zoneButton = await screen.findByRole('button', { name: 'Sảnh A' });
    const stats = screen.getByRole('group', { name: 'Thống kê lưu lượng khu vực' });
    expect(stats.querySelectorAll('[data-stat-card="standard"]')).toHaveLength(4);
    ['Khu vực có dữ liệu', 'Tổng lượt qua', 'Khu đông nhất', 'Giờ cao điểm'].forEach((label) => {
        expect(within(stats).getByRole('group', { name: label }).querySelector('svg')).toBeInTheDocument();
    });
    expect(within(stats).queryByRole('group', { name: 'Khác' })).not.toBeInTheDocument();

    fireEvent.click(zoneButton);
    expect(zoneButton).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.getByTestId('line-zone-b')).toHaveAttribute('data-hidden', 'true'));
});

const renderTraffic = async () => {
    getZones.mockResolvedValue({ success: true, meta: { totalPages: 1 }, data: [
        { id: 'z-a1', building: 'A', floor: '1' }, { id: 'z-a2', building: 'A', floor: '2' }, { id: 'z-b1', building: 'B', floor: '1' },
    ] });
    getCameraGroups.mockResolvedValue({ data: [
        { id: 'g-a1', group_name: 'Tòa A tầng 1', zone_ids: ['z-a1'] }, { id: 'g-b', group_name: 'Tòa B', zone_ids: ['z-b1'] },
        { id: 'g-new', group_name: 'Chưa gán khu', zone_ids: [] },
    ] });
    render(<MemoryRouter initialEntries={['/system-admin/zone-traffic']}><ZoneTrafficAnalytics /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Sảnh A' });
};
const filterButton = (label) => screen.getByText(label, { selector: 'label' }).parentElement.querySelector('[role="combobox"]');
const optionsOf = (label) => { fireEvent.click(filterButton(label)); return within(screen.getByRole('listbox')).getAllByRole('option').map(item => item.value); };
const pick = (value) => fireEvent.click(screen.getAllByRole('option').find(item => item.value === value));
const close = () => fireEvent.keyDown(document, { key: 'Escape' });

test('chọn nhiều tòa nhà cùng lúc vẫn tải được số liệu', async () => {
    await renderTraffic();
    optionsOf('Tòa nhà');
    pick('A'); pick('B');
    close();
    await waitFor(() => expect(getZoneTraffic).toHaveBeenLastCalledWith(expect.objectContaining({ building: ['A', 'B'] })));
    expect(screen.queryByText(/trim is not a function/)).not.toBeInTheDocument();
});

test('nhóm camera đi theo tòa nhà và tầng; nhóm chưa rõ khu vực vẫn hiện', async () => {
    await renderTraffic();
    expect(optionsOf('Nhóm camera')).toEqual(['g-a1', 'g-b', 'g-new']);
    pick('g-b');
    close();
    optionsOf('Tòa nhà');
    pick('A');
    close();
    await waitFor(() => expect(getZoneTraffic).toHaveBeenLastCalledWith(expect.objectContaining({ building: 'A', groupId: '' })));
    expect(optionsOf('Nhóm camera')).toEqual(['g-a1', 'g-new']);
    close();
    optionsOf('Tầng');
    pick('2');
    close();
    expect(optionsOf('Nhóm camera')).toEqual(['g-new']);
});

test('tệp xuất ghi đủ các tòa nhà, tầng và nhóm camera đang chọn', async () => {
    await renderTraffic();
    optionsOf('Tòa nhà');
    pick('A'); pick('B');
    close();
    optionsOf('Tầng');
    pick('1'); pick('2');
    close();
    optionsOf('Nhóm camera');
    pick('g-a1'); pick('g-b');
    close();
    await waitFor(() => expect(getZoneTraffic).toHaveBeenLastCalledWith(expect.objectContaining({ groupId: ['g-a1', 'g-b'] })));
    fireEvent.click(screen.getByText('Xuất thử'));
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    const { info, sheets } = downloadReport.mock.calls[0][0];
    expect(info).toContainEqual(['Tòa nhà', 'A, B']);
    expect(info).toContainEqual(['Tầng', 'Tầng 1, Tầng 2']);
    expect(info).toContainEqual(['Nhóm camera', 'Tòa A tầng 1, Tòa B']);
    expect(sheets[2].rows[0].group).toBe('Tòa A tầng 1, Tòa B');
});

test('mặc định xem lưu lượng hôm nay', async () => {
    await renderTraffic();
    expect(screen.getByLabelText('Bộ lọc nhanh')).toHaveValue('day');
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    expect(getZoneTraffic.mock.calls[0][0].from).toBe(start.toISOString());
});
