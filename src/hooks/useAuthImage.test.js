import { renderHook, waitFor } from '@testing-library/react';
import useAuthImage from './useAuthImage';
import { get } from '../utils/request';

jest.mock('../utils/request', () => ({ get: jest.fn() }));

beforeEach(() => {
    get.mockReset();
    global.URL.createObjectURL = jest.fn(() => 'blob:fake');
    global.URL.revokeObjectURL = jest.fn();
});

test('path null → không gọi API', () => {
    const { result } = renderHook(() => useAuthImage(null));
    expect(result.current).toEqual({ src: null, loading: false, error: null });
    expect(get).not.toHaveBeenCalled();
});

test('tải blob qua request (header), không có token trong URL; revoke khi unmount', async () => {
    get.mockResolvedValue({ isBlob: true, data: new Blob(['x']) });
    const { result, unmount } = renderHook(() => useAuthImage('/a/1/photo'));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.src).toBe('blob:fake'));
    expect(get).toHaveBeenCalledWith('/a/1/photo', expect.objectContaining({ skipToast: true, signal: expect.any(Object) }));
    expect(get.mock.calls[0][0]).not.toMatch(/token/);
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
});

test('lỗi → error, không src', async () => {
    get.mockRejectedValue({ success: false });
    const { result } = renderHook(() => useAuthImage('/a/2/photo'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.src).toBeNull();
    expect(result.current.error).toBeTruthy();
});
