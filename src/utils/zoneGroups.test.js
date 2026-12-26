import { floorKeyLabel, floorLabel, groupZones } from './zoneGroups';

test('gom khu vực theo tòa nhà → tầng, khu thiếu vị trí xếp cuối', () => {
    const groups = groupZones([
        { id: '1', zone_name: 'Phòng IT', building: 'Campus - G', floor: 'Tầng 1' },
        { id: '2', zone_name: 'Cong chinh', building: 'Campus', floor: null },
        { id: '3', zone_name: 'Thang máy', building: 'Campus - G', floor: 'Tầng 1' },
        { id: '4', zone_name: 'Kho', building: null, floor: '2' },
        { id: '5', zone_name: 'A10', building: 'Campus - G', floor: '10' },
        { id: '6', zone_name: 'A2', building: 'Campus - G', floor: '2' },
    ]);
    expect(groups.map(g => [g.label, g.count])).toEqual([['Campus', 1], ['Campus - G', 4], ['Chưa có tòa nhà', 1]]);
    const g = groups[1];
    expect(g.floors.map(f => f.label)).toEqual(['Tầng 1', 'Tầng 2', 'Tầng 10']);
    expect(g.floors[0].zones.map(z => z.zone_name)).toEqual(['Phòng IT', 'Thang máy']);
    expect(groups[0].floors[0].label).toBe('Chưa có tầng');
    expect(groups[2].floors[0].label).toBe('Tầng 2');
});

test('nhãn tầng: chỉ thêm chữ "Tầng" cho mã tầng, tên như "Thang máy" giữ nguyên', () => {
    expect(['1', 'G', 'B1', 'Hầm', '1 và 2'].map(floorLabel)).toEqual(['Tầng 1', 'Tầng G', 'Tầng B1', 'Tầng Hầm', 'Tầng 1 và 2']);
    expect(['Thang máy', ' Sân thượng ', 'Tầng 3', 'Lầu 2'].map(floorLabel)).toEqual(['Thang máy', 'Sân thượng', 'Tầng 3', 'Lầu 2']);
    expect(floorLabel(3)).toBe('Tầng 3');
    expect(floorLabel(null)).toBe('Chưa có tầng');
});

test('gợi ý tòa nhà/tầng: không trùng, sắp theo số, tầng lọc theo tòa nhà đang nhập', () => {
    const { zoneLocationOptions } = require('./zoneGroups');
    const zones = [
        { building: 'Campus - G', floor: 'Tầng 1' }, { building: 'Campus - G', floor: 'Tầng 10' },
        { building: 'Campus - G', floor: 'Tầng 2' }, { building: 'Campus', floor: 'G' },
        { building: ' Campus ', floor: null }, { building: null, floor: 'Hầm' },
    ];
    expect(zoneLocationOptions(zones).buildings).toEqual(['Campus', 'Campus - G']);
    expect(zoneLocationOptions(zones, 'campus - g').floors).toEqual(['Tầng 1', 'Tầng 2', 'Tầng 10']);
    expect(zoneLocationOptions(zones, 'Tòa mới').floors).toEqual(['G', 'Hầm', 'Tầng 1', 'Tầng 2', 'Tầng 10']);
});

test('tên một từ không phải mã tầng ("Cổng") giữ nguyên, không thành "Tầng Cổng"', () => {
    expect(['Cổng', 'Sân', 'Lobby'].map(floorLabel)).toEqual(['Cổng', 'Sân', 'Lobby']);
    expect(['G', 'g', '12', '3A', 'B2', 'trệt', 'Lửng'].map(floorLabel)).toEqual(['Tầng G', 'Tầng g', 'Tầng 12', 'Tầng 3A', 'Tầng B2', 'Tầng trệt', 'Tầng Lửng']);
});

test('nhãn của khóa mặt bằng "Tòa - Tầng X" theo cùng quy tắc', () => {
    expect(floorKeyLabel('Khuôn viên - Tầng CỔNG')).toBe('Khuôn viên - CỔNG');
    expect(floorKeyLabel('Campus - G - Tầng 1')).toBe('Campus - G - Tầng 1');
    expect(floorKeyLabel('Tên khác')).toBe('Tên khác');
});
