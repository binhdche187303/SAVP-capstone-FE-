const sameTime = (a, b) => !!a && !!b && new Date(a).getTime() === new Date(b).getTime();

/**
 * Các lượt xuất hiện còn chi tiết của một cảnh báo an ninh, lượt đầu tiên đứng đầu.
 * BE giữ lượt đầu ở source_event_id / triggered_at, chỉ các lượt sau mới vào payload_json.occurrences
 * (tối đa 50 lượt mới nhất). Cảnh báo xe truyền thêm `fetched` là toàn bộ lượt lấy từ sự kiện camera. `missing` là số lượt đã đếm nhưng không còn ảnh và giờ riêng.
 */
export const alertSightings = (alert, fetched = []) => {
    const later = alert?.payload_json?.occurrences || [];
    const id = alert?.source_event_id || null;
    const at = alert?.triggered_at || null;
    const hasFirst = later.some((o) => (id && o.sourceEventId === id) || sameTime(o.occurredAt, at));
    const stored = hasFirst || (!id && !at)
        ? later
        : [{ sourceEventId: id, occurredAt: at, userId: alert.payload_json?.userId ?? null }, ...later];
    const items = fetched.length > stored.length ? fetched : stored;
    const count = alert?.occurrence_count ?? alert?.occurrenceCount ?? 0;
    return { items, missing: Math.max(0, count - items.length) };
};
