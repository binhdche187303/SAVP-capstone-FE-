import { act, renderHook } from '@testing-library/react';
import useClassAttendancePolling from './useClassAttendancePolling';

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

test('uses the saved interval, changes cadence without duplicate timers, and stops when disabled', () => {
    const refresh = jest.fn();
    const { rerender, unmount } = renderHook(({ enabled, seconds }) => useClassAttendancePolling(refresh, enabled, seconds), {
        initialProps: { enabled: true, seconds: 12 },
    });
    act(() => jest.advanceTimersByTime(11999));
    expect(refresh).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender({ enabled: true, seconds: 2 });
    act(() => jest.advanceTimersByTime(4000));
    expect(refresh).toHaveBeenCalledTimes(3);
    rerender({ enabled: false, seconds: 2 });
    act(() => jest.advanceTimersByTime(20000));
    expect(refresh).toHaveBeenCalledTimes(3);
    unmount();
    expect(jest.getTimerCount()).toBe(0);
});

test('invalid legacy intervals fall back to four seconds', () => {
    const refresh = jest.fn();
    const { unmount } = renderHook(() => useClassAttendancePolling(refresh, true, 'invalid'));
    act(() => jest.advanceTimersByTime(4000));
    expect(refresh).toHaveBeenCalledTimes(1);
    unmount();
});
