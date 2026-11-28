import { renderHook } from '@testing-library/react';
import useRefreshState from './useRefreshState';

test('lần tải đầu → initialLoading; đã có dữ liệu mà tải lại → refreshing', () => {
    const { result, rerender } = renderHook(({ loading }) => useRefreshState(loading), { initialProps: { loading: true } });
    expect(result.current).toEqual({ initialLoading: true, refreshing: false });
    rerender({ loading: false });
    expect(result.current).toEqual({ initialLoading: false, refreshing: false });
    rerender({ loading: true });
    expect(result.current).toEqual({ initialLoading: false, refreshing: true });
});

test('màn khởi tạo loading=false rồi mới gọi API vẫn hiện khung chờ ở lần đầu', () => {
    const { result, rerender } = renderHook(({ loading }) => useRefreshState(loading), { initialProps: { loading: false } });
    rerender({ loading: true });
    expect(result.current.initialLoading).toBe(true);
    rerender({ loading: false });
    rerender({ loading: true });
    expect(result.current.refreshing).toBe(true);
});
