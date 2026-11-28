import { useRef } from 'react';

/**
 * Phân biệt lần tải ĐẦU với các lần tải LẠI (bấm thẻ lọc, đổi bộ lọc, đổi trang, làm mới).
 *
 * - `initialLoading`: chưa tải xong lần nào → hiện khung chờ (skeleton / spinner).
 * - `refreshing`: đã có dữ liệu, đang tải lại → GIỮ nội dung cũ, chỉ làm mờ (class `camai-refreshing`),
 *   để trang không co lại rồi giãn ra (nhảy cuộn) mỗi lần bấm.
 *
 * Chỉ tính "đã tải xong" sau khi thấy `loading` bật rồi tắt — màn khởi tạo `loading=false` rồi mới gọi API
 * vẫn hiện khung chờ ở lần đầu.
 */
export default function useRefreshState(loading) {
    const sawLoading = useRef(false);
    const loadedOnce = useRef(false);
    if (loading) sawLoading.current = true;
    else if (sawLoading.current) loadedOnce.current = true;
    return {
        initialLoading: !!loading && !loadedOnce.current,
        refreshing: !!loading && loadedOnce.current,
    };
}
