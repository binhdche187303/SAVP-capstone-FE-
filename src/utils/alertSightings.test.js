import { alertSightings } from './alertSightings';

const occ = (i) => ({ sourceEventId: `e${i}`, occurredAt: `2026-12-18T0${i}:00:00.000Z` });

test('lượt đầu tiên nằm ngoài occurrences vẫn được đưa vào danh sách', () => {
    const { items, missing } = alertSightings({
        source_event_id: 'e1', triggered_at: '2026-12-18T01:00:00Z', occurrence_count: 3,
        payload_json: { plateNumber: '51A', occurrences: [occ(2), occ(3)] },
    });
    expect(items.map((o) => o.sourceEventId)).toEqual(['e1', 'e2', 'e3']);
    expect(items[0].occurredAt).toBe('2026-12-18T01:00:00Z');
    expect(missing).toBe(0);
});

test('không lặp lượt đầu khi occurrences đã có nó (cảnh báo người lạ)', () => {
    const { items, missing } = alertSightings({
        source_event_id: 'e1', triggered_at: '2026-12-18T01:00:00Z', occurrence_count: 2,
        payload_json: { occurrences: [occ(1), occ(2)] },
    });
    expect(items).toHaveLength(2);
    expect(missing).toBe(0);
});

test('đếm nhiều hơn số lượt còn chi tiết thì báo phần còn thiếu', () => {
    const { items, missing } = alertSightings({
        source_event_id: 'e1', triggered_at: '2026-12-18T01:00:00Z', occurrence_count: 22,
        payload_json: { occurrences: [occ(2), occ(3)] },
    });
    expect(items).toHaveLength(3);
    expect(missing).toBe(19);
});

test('có danh sách lấy từ sự kiện camera thì dùng danh sách đầy đủ đó', () => {
    const alert = { source_event_id: 'e1', triggered_at: '2026-12-18T01:00:00Z', occurrence_count: 4, payload_json: { occurrences: [occ(2)] } };
    const { items, missing } = alertSightings(alert, [occ(1), occ(2), occ(3), occ(4)]);
    expect(items).toHaveLength(4);
    expect(missing).toBe(0);
    expect(alertSightings(alert, []).items).toHaveLength(2);
});

test('cảnh báo rỗng không lỗi', () => {
    expect(alertSightings(null)).toEqual({ items: [], missing: 0 });
});
