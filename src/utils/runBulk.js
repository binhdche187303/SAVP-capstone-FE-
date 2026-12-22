/**
 * Chạy action(item) cho từng item, tối đa `concurrency` việc cùng lúc. Không dừng khi 1 item lỗi.
 * action trả { success:false, message } cũng tính là lỗi. Trả { ok, failed:[{ item, message }] }.
 */
export default async function runBulk(items, action, { concurrency = 4, onProgress } = {}) {
    const queue = [...items];
    const failed = [];
    let done = 0;
    const worker = async () => {
        while (queue.length) {
            const item = queue.shift();
            try {
                const res = await action(item);
                if (res && res.success === false) throw new Error(res.message || res.error?.message);
            } catch (err) {
                failed.push({ item, message: err?.message || 'lỗi' });
            }
            done += 1;
            if (onProgress) onProgress(done);
        }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
    return { ok: items.length - failed.length, failed };
}
