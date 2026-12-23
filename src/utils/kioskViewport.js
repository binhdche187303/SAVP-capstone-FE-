const KIOSK_WIDTH = 720;

/**
 * Màn quảng cáo đứng cỡ lớn chạy Android (OneTech C43AT 43 inch, 1080x1920) báo bề ngang 1080px như máy tính,
 * nên chữ và nút rất nhỏ so với người đứng xem. Dàn trang theo khổ 720 thì trình duyệt tự phóng to 1,5 lần.
 * Không tác dụng nếu Chrome trên máy đó đang bật "Trang web cho máy tính".
 */
export const applyKioskViewport = ({ screen = window.screen, userAgent = navigator.userAgent } = {}) => {
    const isKiosk = /Android/i.test(userAgent) && screen.width >= 1000 && screen.height >= 1600;
    if (isKiosk) document.querySelector('meta[name="viewport"]')?.setAttribute('content', `width=${KIOSK_WIDTH}`);
};
