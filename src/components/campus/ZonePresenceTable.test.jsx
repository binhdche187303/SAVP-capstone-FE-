import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ZonePresenceTable from './ZonePresenceTable';
import { getCampusOverview } from '../../service/campusService';

jest.mock('../../service/campusService', () => ({
    getCampusOverview: jest.fn(), getPresenceByDepartment: jest.fn(), getPresentPeopleByDepartment: jest.fn(),
}));

const none = { status: 'no_data', count: null };
const gate0 = { entriesToday: 0, exitsToday: 0, vehicleEntriesToday: 0, vehicleExitsToday: 0 };
const zone = (o) => ({
    zoneId: o.zoneName, zoneType: 'corridor', occupancy: none, lineFlow: null, gateTraffic: gate0, lastDataAt: null,
    cameraStatus: { online: 1, offline: 0, disabled: 0, maintenance: 0 }, cameras: [], ...o,
});
const overview = (zones) => ({ data: { generatedAt: '2026-12-24T03:38:00Z', buildings: [
    { building: 'Cổng trường', floors: [{ floor: 'G', zones: zones.filter(z => z.zoneType === 'gate') }] },
    { building: 'Tòa A', floors: [{ floor: '1', zones: zones.filter(z => z.zoneType !== 'gate') }] },
] } });
const ZONES = [
    zone({ zoneName: 'Cổng 1', zoneType: 'gate', gateTraffic: { ...gate0, exitsToday: 746, vehicleExitsToday: 746 }, lastDataAt: '2026-12-24T03:20:00Z' }),
    zone({ zoneName: 'Cổng 3', zoneType: 'gate', lineFlow: { inToday: 1905, outToday: 1697 }, gateTraffic: { ...gate0, vehicleEntriesToday: 1503, vehicleExitsToday: 220 }, lastDataAt: '2026-12-24T03:38:00Z' }),
    zone({ zoneName: 'Hành lang T1', lineFlow: { inToday: 276, outToday: 286 }, lastDataAt: '2026-12-24T03:38:00Z' }),
    zone({ zoneName: 'Hội trường' }),
];
const show = async (zones) => {
    getCampusOverview.mockResolvedValue(overview(zones));
    render(<MemoryRouter><ZonePresenceTable /></MemoryRouter>);
    await screen.findByText(zones[0].zoneName);
};
const row = (name) => within(screen.getByText(name).closest('tr'));

beforeEach(() => localStorage.clear());

test('camera chỉ đếm lượt qua vạch → không hiện "Đang có mặt" hay tổng người toàn khuôn viên', async () => {
    await show(ZONES);
    expect(screen.queryByText('Đang có mặt')).toBeNull();
    expect(screen.queryByText(/Toàn khuôn viên/)).toBeNull();
    expect(screen.getByText('Lưu lượng theo khu vực')).toBeInTheDocument();
});

test('mỗi khu: lượt người qua vạch và lượt xe tách riêng, khu chưa có số ghi rõ', async () => {
    await show(ZONES);
    expect(row('Cổng 3').getByText('1.905 / 1.697')).toBeInTheDocument();
    expect(row('Cổng 3').getByText('1.503 / 220')).toBeInTheDocument();
    expect(row('Cổng 3').getByText('10:38')).toBeInTheDocument();
    expect(row('Cổng 1').getByText('Chưa có số liệu')).toBeInTheDocument();
    expect(row('Cổng 1').getByText('0 / 746')).toBeInTheDocument();
    expect(row('Hội trường').getByText('Chưa có số liệu')).toBeInTheDocument();
});

test('dòng tòa nhà cộng lượt của các khu; nhãn góc phải chỉ cộng khu cổng', async () => {
    await show(ZONES);
    expect(row('Tòa A').getByText('276 / 286')).toBeInTheDocument();
    expect(row('Cổng trường').getByText('1.503 / 966')).toBeInTheDocument();
    expect(screen.getByText('Qua cổng hôm nay: 1.905 vào / 1.697 ra')).toBeInTheDocument();
});

test('có khu đếm người thật → hiện thêm cột "Đang có mặt" cho khu đó', async () => {
    await show([...ZONES, zone({ zoneName: 'Sảnh B', occupancy: { status: 'ok', count: 12 } })]);
    expect(screen.getByText('Đang có mặt')).toBeInTheDocument();
    expect(row('Sảnh B').getByText('12 người')).toBeInTheDocument();
});
