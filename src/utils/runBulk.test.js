import runBulk from './runBulk';

test('runBulk chạy hết, gom lỗi (kể cả success:false) và báo tiến độ', async () => {
    const progress = [];
    const res = await runBulk([1, 2, 3, 4, 5], async (n) => {
        if (n === 2) throw new Error('hỏng');
        if (n === 4) return { success: false, message: 'không được' };
        return { success: true };
    }, { concurrency: 2, onProgress: (d) => progress.push(d) });
    expect(res.ok).toBe(3);
    expect(res.failed.map((f) => [f.item, f.message])).toEqual([[2, 'hỏng'], [4, 'không được']]);
    expect(progress[progress.length - 1]).toBe(5);
});
