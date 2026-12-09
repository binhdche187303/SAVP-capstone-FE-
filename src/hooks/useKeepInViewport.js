import { useLayoutEffect } from 'react';

/**
 * Giữ một bảng nổi (dropdown/popover định vị absolute) nằm trọn trong khung nhìn theo chiều ngang.
 * Trên điện thoại, bảng neo right-0/left-0 theo một nút hẹp hay tràn ra mép màn hình; hook đo lại
 * sau khi mở và dịch bảng bằng thuộc tính CSS `translate` (cộng dồn với class transform sẵn có),
 * đồng thời giới hạn bề rộng tối đa bằng khung nhìn trừ lề.
 */
export default function useKeepInViewport(ref, active, margin = 8) {
    useLayoutEffect(() => {
        if (!active) return undefined;
        const fit = () => {
            const el = ref.current;
            if (!el) return;
            el.style.translate = '';
            el.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
            const rect = el.getBoundingClientRect();
            const vw = document.documentElement.clientWidth || window.innerWidth;
            let dx = 0;
            if (rect.right > vw - margin) dx = vw - margin - rect.right;
            if (rect.left + dx < margin) dx = margin - rect.left;
            if (dx) el.style.translate = `${Math.round(dx)}px 0`;
        };
        fit();
        window.addEventListener('resize', fit);
        return () => window.removeEventListener('resize', fit);
    }, [ref, active, margin]);
}
