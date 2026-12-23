import { act, renderHook } from '@testing-library/react';
import useFaceTrigger from './useFaceTrigger';
import { getFaceDetector } from './useFaceGuidance';

jest.mock('./useFaceGuidance', () => ({ __esModule: true, default: jest.fn(), getFaceDetector: jest.fn() }));

const at = (x, width = 200) => [{ boundingBox: { originX: x, originY: 150, width, height: width } }];
let seen;
const video = { current: { readyState: 4, videoWidth: 1920, videoHeight: 1080 } };
const draw = jest.fn();
const tick = (ms) => act(async () => { for (let i = 0; i < ms; i += 50) { jest.advanceTimersByTime(50); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); } });

beforeEach(() => {
    jest.useFakeTimers();
    draw.mockClear();
    seen = [];
    getFaceDetector.mockReset();
    getFaceDetector.mockResolvedValue({ detectForVideo: () => ({ detections: seen }) });
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: draw });
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['x'], { type: 'image/jpeg' })));
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });
const start = (props) => renderHook((p) => useFaceTrigger({ videoRef: video, active: true, onFace: jest.fn(), ...p }), { initialProps: props });

test('mặt đứng yên 3 lần dò liên tiếp thì chụp một ảnh', async () => {
    const onFace = jest.fn(() => new Promise(() => {}));
    seen = at(150);
    const { result } = start({ onFace });
    await tick(250);
    expect(onFace).not.toHaveBeenCalled();
    expect(result.current.hint).toBe('hold');
    await tick(400);
    expect(onFace).toHaveBeenCalledTimes(1);
    expect(onFace.mock.calls[0][0]).toBeInstanceOf(Blob);
    // Ảnh gửi đi cắt từ hình gốc, trong ô vuông giữa khung 1920x1080 (lệch trái 420).
    const [, sx, sy, sw, sh] = draw.mock.calls[draw.mock.calls.length - 1];
    expect(sx).toBeGreaterThanOrEqual(420);
    expect(sx + sw).toBeLessThanOrEqual(1500);
    expect(sy + sh).toBeLessThanOrEqual(1080);
});

test('ảnh trước chưa xử lý xong thì không chụp tiếp; xong rồi mới chụp', async () => {
    let done;
    const onFace = jest.fn(() => new Promise((r) => { done = r; }));
    seen = at(150);
    start({ onFace });
    await tick(3000);
    expect(onFace).toHaveBeenCalledTimes(1);
    await act(async () => done());
    await tick(700);
    expect(onFace).toHaveBeenCalledTimes(2);
});

describe('quét xong một người (onFace trả true)', () => {
    const scanned = async () => {
        const onFace = jest.fn(() => Promise.resolve(true));
        seen = at(150);
        const view = start({ onFace });
        await tick(700);
        expect(onFace).toHaveBeenCalledTimes(1);
        return { onFace, view };
    };

    test('người đó còn đứng trước máy thì không chụp lại, mời người tiếp theo', async () => {
        const { onFace, view } = await scanned();
        await tick(15000);
        expect(onFace).toHaveBeenCalledTimes(1);
        expect(view.result.current.hint).toBe('next');
    });

    test('người đó đi khỏi rồi người khác tới thì chụp ngay', async () => {
        const { onFace } = await scanned();
        seen = [];
        await tick(500);
        seen = at(150);
        await tick(700);
        expect(onFace).toHaveBeenCalledTimes(2);
    });

    test('một khung hình dò trượt chưa phải là đã đi khỏi', async () => {
        const { onFace } = await scanned();
        let n = 0;
        getFaceDetector.mockResolvedValue({ detectForVideo: () => ({ detections: (n += 1) % 5 === 0 ? [] : at(150) }) });
        await tick(5000);
        expect(onFace).toHaveBeenCalledTimes(1);
    });

    test('người khác thế chỗ ngay, không lúc nào trống: mặt nhảy sang chỗ khác thì chụp', async () => {
        const { onFace } = await scanned();
        seen = at(20, 260);
        await tick(800);
        expect(onFace).toHaveBeenCalledTimes(2);
    });

    test('không thấy ai đổi chỗ thì 30 giây sau vẫn chụp lại', async () => {
        const { onFace } = await scanned();
        await tick(31000);
        expect(onFace).toHaveBeenCalledTimes(2);
    });
});

test('gửi ảnh lỗi thì vẫn dò tiếp', async () => {
    const onFace = jest.fn(() => Promise.reject(new Error('x')));
    seen = at(150);
    start({ onFace });
    await tick(2000);
    expect(onFace.mock.calls.length).toBeGreaterThan(1);
});

test('đang đi ngang qua (mặt dịch chuyển nhiều) thì không chụp', async () => {
    const onFace = jest.fn();
    let x = 0;
    getFaceDetector.mockResolvedValue({ detectForVideo: () => ({ detections: at((x += 90) % 280) }) });
    start({ onFace });
    await tick(2000);
    expect(onFace).not.toHaveBeenCalled();
});

test('không có mặt / đứng xa → gợi ý tương ứng, không chụp', async () => {
    const onFace = jest.fn();
    const { result } = start({ onFace });
    await tick(300);
    expect(result.current.hint).toBe('no_face');
    seen = at(150, 30);
    await tick(600);
    expect(result.current.hint).toBe('too_far');
    expect(onFace).not.toHaveBeenCalled();
});

test('không tải được bộ dò → error, 10 giây sau tự thử lại', async () => {
    getFaceDetector.mockRejectedValueOnce(new Error('mạng'));
    const { result } = start({});
    await tick(200);
    expect(result.current.hint).toBe('error');
    await tick(10500);
    expect(result.current.hint).toBe('no_face');
});

test('tắt thì dừng hẳn', async () => {
    const onFace = jest.fn();
    seen = at(150);
    const { rerender } = start({ onFace });
    rerender({ onFace, active: false });
    await tick(2000);
    expect(onFace).not.toHaveBeenCalled();
});
