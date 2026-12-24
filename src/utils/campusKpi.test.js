import { campusKpi, alertsSub, gateVehicleSub, vehicleControlSub, zoneFlowText } from './campusKpi';

const summary = {
    gateTrafficToday: { entriesToday: 1835, exitsToday: 1629, vehicleEntriesToday: 1833, vehicleExitsToday: 1629 },
    securityAlertsBySeverity: { low: 1, medium: 1200, high: 2, critical: 0 },
    zoneOccupancy: { zonesWithDataCount: 11, totalZoneCount: 13 },
    vehicleControlToday: { cars: 3, blocklist: 1, watchlist: 2, listed: 12 },
};

test('lượt qua cổng chỉ đếm xe, không trộn lượt nhận diện khuôn mặt', () => {
    const kpi = campusKpi(summary);
    expect(kpi.gateVehicles).toBe(3462);
    expect(gateVehicleSub(kpi)).toBe('Vào 1.833 · Ra 1.629');
    expect(kpi).toMatchObject({ zonesActive: 11, zonesTotal: 13, alertsToday: 1203 });
});

test('xe kiểm soát: tách chặn / theo dõi, và nói rõ khi hôm nay không thấy xe nào', () => {
    expect(vehicleControlSub(campusKpi(summary))).toBe('Chặn: 1 · Theo dõi: 2');
    expect(vehicleControlSub(campusKpi({ vehicleControlToday: { cars: 0, blocklist: 0, watchlist: 0, listed: 12 } })))
        .toBe('Chưa thấy xe nào trong 12 biển');
    expect(vehicleControlSub(campusKpi({}))).toBe('Danh sách đang trống');
});

test('cảnh báo: số tồn đọng kèm số mới hôm nay', () => {
    expect(alertsSub(campusKpi(summary))).toBe('Mới hôm nay: 1.203');
    expect(alertsSub(campusKpi({}))).toBe('Mới hôm nay: 0');
});

test('bản đồ: chỉ ghi "đang có mặt" khi có số đếm người thật', () => {
    const none = { status: 'no_data', count: null };
    expect(zoneFlowText({ occupancy: { status: 'ok', count: 12 }, lineFlow: null })).toBe('Đang có mặt: 12 người');
    expect(zoneFlowText({ occupancy: none, lineFlow: { inToday: 1645, outToday: 107 } })).toBe('Qua vạch hôm nay: 1.645 vào / 107 ra');
    expect(zoneFlowText({ occupancy: none, lineFlow: null })).toBe('Hôm nay chưa có số liệu');
});
