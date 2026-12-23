import { applyKioskViewport } from './kioskViewport';

const ANDROID = 'Mozilla/5.0 (Linux; Android 11; C43AT) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36';
const START = 'width=device-width, initial-scale=1';
const viewportFor = (width, height, userAgent) => {
    document.head.innerHTML = `<meta name="viewport" content="${START}">`;
    applyKioskViewport({ screen: { width, height }, userAgent });
    return document.querySelector('meta[name="viewport"]').content;
};

test('màn đứng 43 inch 1080x1920 chạy Android: dàn trang theo khổ 720 để chữ và nút to gấp rưỡi', () => {
    expect(viewportFor(1080, 1920, ANDROID)).toBe('width=720');
});

test.each([
    ['điện thoại', 390, 844, ANDROID],
    ['máy tính bảng dựng đứng', 924, 1480, ANDROID],
    ['màn quảng cáo đặt ngang', 1920, 1080, ANDROID],
    ['màn máy tính xoay dọc', 1080, 1920, DESKTOP],
])('%s: giữ nguyên', (_name, width, height, userAgent) => {
    expect(viewportFor(width, height, userAgent)).toBe(START);
});
