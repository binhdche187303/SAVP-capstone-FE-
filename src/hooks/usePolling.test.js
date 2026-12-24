import { act, render } from '@testing-library/react';
import { usePolling } from './usePolling';

const Probe = ({ run, enabled }) => { usePolling(run, 1000, enabled); return null; };
const tick = async (ms) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const setHidden = (hidden) => Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

beforeEach(() => jest.useFakeTimers());
afterEach(() => { setHidden(false); jest.useRealTimers(); });

test('lượt sau chỉ chạy khi lượt trước đã xong, luôn dùng hàm mới nhất', async () => {
    let finish;
    const slow = jest.fn(() => new Promise((resolve) => { finish = resolve; }));
    const next = jest.fn(() => Promise.resolve());
    const { rerender, unmount } = render(<Probe run={slow} />);
    await tick(1000);
    await tick(5000);
    expect(slow).toHaveBeenCalledTimes(1);
    rerender(<Probe run={next} />);
    await act(async () => { finish(); });
    await tick(1000);
    expect(next).toHaveBeenCalledTimes(1);
    unmount();
    await tick(5000);
    expect(next).toHaveBeenCalledTimes(1);
});

test('một lượt lỗi không làm dừng việc tự làm mới', async () => {
    const run = jest.fn(() => Promise.reject(new Error('mất mạng')));
    render(<Probe run={run} />);
    await tick(1000);
    await tick(1000);
    expect(run).toHaveBeenCalledTimes(2);
});

test('thẻ trình duyệt bị ẩn thì ngừng hỏi, mở lại thì tải ngay', async () => {
    const run = jest.fn(() => Promise.resolve());
    render(<Probe run={run} />);
    setHidden(true);
    await tick(10000);
    expect(run).not.toHaveBeenCalled();
    setHidden(false);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(run).toHaveBeenCalledTimes(1);
});

test('enabled=false: không chạy', async () => {
    const run = jest.fn();
    render(<Probe run={run} enabled={false} />);
    await tick(5000);
    expect(run).not.toHaveBeenCalled();
});
