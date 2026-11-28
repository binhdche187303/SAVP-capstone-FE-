/**
 * Tải HẾT mọi trang của một API danh sách có phân trang (BE giới hạn `limit` ≤ 100).
 *
 * Dùng cho danh sách nguồn của ô lọc / dropdown (camera, phòng, khu vực, phòng ban…): trước đây chỉ gọi
 * `limit: 100` nên khi có hơn 100 dòng, các dòng sau biến mất khỏi ô lọc mà không báo gì.
 *
 * Trả về đúng dạng response của API (`{ success, data: [...], meta }`) với `data` là toàn bộ các dòng,
 * nên chỗ gọi cũ chỉ cần đổi `getX({ limit: 100 })` → `fetchAllPages(getX)`.
 *
 * @param {(params: object) => Promise<object>} fetchPage  hàm service, vd `getDevices`
 * @param {object} params  bộ lọc thêm (không cần page / limit)
 * @param {{ pageSize?: number, maxPages?: number }} options
 */
export default async function fetchAllPages(fetchPage, params = {}, { pageSize = 100, maxPages = 100 } = {}) {
    const first = await fetchPage({ ...params, page: 1, limit: pageSize });
    if (!first?.success || !Array.isArray(first.data)) return first;

    const items = [...first.data];
    const totalPages = Number(first.meta?.totalPages) || 0;
    const total = Number(first.meta?.total) || 0;
    const lastPage = Math.min(maxPages, totalPages || (total ? Math.ceil(total / pageSize) : 1));

    for (let page = 2; page <= lastPage; page += 1) {
        const res = await fetchPage({ ...params, page, limit: pageSize });
        if (!res?.success || !Array.isArray(res.data) || res.data.length === 0) break;
        items.push(...res.data);
    }

    return { ...first, data: items, meta: { ...first.meta, page: 1, limit: items.length, totalPages: 1 } };
}
