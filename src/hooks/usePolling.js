import { useEffect, useRef } from 'react';

/**
 * Tự làm mới dữ liệu: chờ lượt trước xong rồi mới hẹn lượt sau, nên máy chủ chậm cũng không bị dồn
 * yêu cầu. Thẻ trình duyệt bị ẩn thì ngừng hỏi, mở lại thì tải ngay. `run` luôn là hàm mới nhất.
 */
export const usePolling = (run, delayMs, enabled = true) => {
    const latest = useRef(run);
    latest.current = run;
    useEffect(() => {
        if (!enabled) return undefined;
        let timer = null;
        let running = false;
        let stopped = false;
        const tick = async () => {
            clearTimeout(timer);
            if (running || stopped) return;
            if (!document.hidden) {
                running = true;
                try { await latest.current(); } catch { /* lượt sau thử lại */ }
                running = false;
            }
            if (!stopped) timer = setTimeout(tick, delayMs);
        };
        const onVisible = () => { if (!document.hidden) tick(); };
        timer = setTimeout(tick, delayMs);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            stopped = true;
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [delayMs, enabled]);
};
