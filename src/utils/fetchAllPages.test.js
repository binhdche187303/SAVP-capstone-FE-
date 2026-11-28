import fetchAllPages from './fetchAllPages';

const pageOf = (total, size = 100) => jest.fn(async ({ page, limit }) => {
    const start = (page - 1) * limit;
    const data = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => ({ id: start + i + 1 }));
    return { success: true, data, meta: { page, limit, total, totalPages: Math.ceil(total / size) } };
});

test('tải đủ mọi trang (131 dòng = 2 trang), giữ bộ lọc, trả đúng dạng response', async () => {
    const fn = pageOf(131);
    const res = await fetchAllPages(fn, { status: 'active' });
    expect(res.success).toBe(true);
    expect(res.data).toHaveLength(131);
    expect(res.data.at(-1)).toEqual({ id: 131 });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith({ status: 'active', page: 2, limit: 100 });
});

test('chỉ 1 trang → gọi 1 lần; lỗi trang đầu → trả nguyên response lỗi', async () => {
    const one = pageOf(5);
    expect((await fetchAllPages(one)).data).toHaveLength(5);
    expect(one).toHaveBeenCalledTimes(1);
    const failed = { success: false, message: 'Lỗi' };
    expect(await fetchAllPages(jest.fn(async () => failed))).toBe(failed);
});
