import { act, render, screen } from '@testing-library/react';
import HlsPlayer from './HlsPlayer';

const mockInstances = [];
jest.mock('hls.js', () => {
    class MockHls {
        static isSupported() { return true; }
        constructor(config) {
            this.config = config;
            this.handlers = {};
            this.loadSource = jest.fn();
            this.attachMedia = jest.fn();
            this.destroy = jest.fn();
            mockInstances.push(this);
        }
        on(evt, fn) { this.handlers[evt] = fn; }
    }
    MockHls.Events = { MANIFEST_PARSED: 'parsed', FRAG_BUFFERED: 'frag', ERROR: 'error' };
    MockHls.ErrorTypes = { MEDIA_ERROR: 'media' };
    return { __esModule: true, default: MockHls };
});

const last = () => mockInstances[mockInstances.length - 1];
const fail = (code) => act(() => last().handlers.error('error', { fatal: true, type: 'network', response: { code } }));

beforeEach(() => { mockInstances.length = 0; localStorage.clear(); jest.useFakeTimers(); });
afterEach(() => jest.useRealTimers());

const authHeader = () => {
    const xhr = { setRequestHeader: jest.fn() };
    last().config.xhrSetup(xhr);
    return xhr.setRequestHeader.mock.calls[0]?.[1];
};

test('mỗi request đọc lại token đăng nhập, nên token vừa được làm mới dùng được ngay', () => {
    localStorage.setItem('accessToken', 'cu');
    render(<HlsPlayer src="/a.m3u8" />);
    expect(authHeader()).toBe('Bearer cu');
    localStorage.setItem('accessToken', 'moi');
    expect(authHeader()).toBe('Bearer moi');
});

test('getToken: dùng token của người xem bằng link, vẽ lại không làm khởi động lại video', () => {
    const { rerender } = render(<HlsPlayer src="/a.m3u8" getToken={() => 'xem-1'} />);
    expect(authHeader()).toBe('Bearer xem-1');
    rerender(<HlsPlayer src="/a.m3u8" getToken={() => 'xem-2'} />);
    expect(authHeader()).toBe('Bearer xem-2');
    expect(mockInstances).toHaveLength(1);
});

test.each([403, 410])('bị từ chối (%s): dừng hẳn và báo cho trang', (code) => {
    const onDenied = jest.fn();
    render(<HlsPlayer src="/a.m3u8" onDenied={onDenied} />);
    fail(code);
    act(() => jest.advanceTimersByTime(20000));
    expect(last().loadSource).toHaveBeenCalledTimes(1);
    expect(onDenied).toHaveBeenCalledWith(code);
});

test('410 báo buổi xem đã kết thúc', () => {
    render(<HlsPlayer src="/a.m3u8" />);
    fail(410);
    expect(screen.getByText('Buổi xem trực tiếp đã kết thúc.')).toBeInTheDocument();
});

test('401 có onUnauthorized: làm mới phiên rồi phát lại ngay, không báo lỗi; 401 liên tiếp thì chờ 5 giây', async () => {
    const onUnauthorized = jest.fn().mockResolvedValue();
    render(<HlsPlayer src="/a.m3u8" onUnauthorized={onUnauthorized} />);
    fail(401);
    await act(async () => {});
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(last().loadSource).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Mất luồng video/)).toBeNull();
    fail(401);
    await act(async () => {});
    expect(last().loadSource).toHaveBeenCalledTimes(2);
    act(() => jest.advanceTimersByTime(5000));
    expect(last().loadSource).toHaveBeenCalledTimes(3);
});

test('gỡ trình phát trong lúc đang làm mới phiên thì không phát lại', async () => {
    let done;
    const { unmount } = render(<HlsPlayer src="/a.m3u8" onUnauthorized={() => new Promise((r) => { done = r; })} />);
    fail(401);
    unmount();
    await act(async () => done());
    expect(last().loadSource).toHaveBeenCalledTimes(1);
});

test('401 (token vừa hết hạn) thử lại sau 5 giây', () => {
    const onDenied = jest.fn();
    render(<HlsPlayer src="/a.m3u8" onDenied={onDenied} />);
    fail(401);
    act(() => jest.advanceTimersByTime(5000));
    expect(last().loadSource).toHaveBeenCalledTimes(2);
    expect(onDenied).not.toHaveBeenCalled();
});
