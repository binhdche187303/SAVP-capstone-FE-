import { filterValue, matchesFilter, camerasInZones } from './filterSelection';
import { buildQuery } from './request';

test('combines OR selections within each field using AND across different fields', () => {
    const rows = [{ status: 'new', severity: 'high' }, { status: 'resolved', severity: 'high' }, { status: 'acknowledged', severity: 'high' }, { status: 'new', severity: 'low' }];
    expect(rows.filter(row => matchesFilter(['new', 'resolved'], row.status) && matchesFilter(['high', 'medium'], row.severity))).toEqual(rows.slice(0, 2));
    expect(filterValue([])).toBe('');
    expect(filterValue(['new'])).toBe('new');
});
test('serializes multiple selections without converting them into a comma-separated single value', () => {
    const query = new URLSearchParams(buildQuery({ status: ['new', 'resolved'], severity: ['high', 'medium'], page: 2 }));
    expect(query.getAll('status')).toEqual(['new', 'resolved']);
    expect(query.getAll('severity')).toEqual(['high', 'medium']);
    expect(query.get('page')).toBe('2');
});

test('camera của khu vực: theo khu vực đã chọn, chưa có dữ liệu khu vực thì giữ đủ', () => {
    const names = ['Gate1-3', 'Gate2-1', 'Kho'];
    const zoneIds = { 'Gate1-3': ['z1'], 'Gate2-1': ['z2'] };
    expect(camerasInZones(names, zoneIds, '')).toEqual(names);
    expect(camerasInZones(names, zoneIds, 'z2')).toEqual(['Gate2-1']);
    expect(camerasInZones(names, zoneIds, ['z1', 'z2'])).toEqual(['Gate1-3', 'Gate2-1']);
    expect(camerasInZones(names, undefined, 'z2')).toEqual(names);
});
