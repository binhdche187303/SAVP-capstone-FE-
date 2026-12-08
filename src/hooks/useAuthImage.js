import { useEffect, useState } from 'react';
import { get } from '../utils/request';

/**
 * Tải ảnh cần đăng nhập bằng header Authorization (qua request() — có sẵn refresh token)
 * rồi trả về blob object URL, thay cho việc nhét `?token=` vào URL ảnh (lộ token qua
 * log/Referer/lịch sử). path: đường dẫn API (vd. `/ivss/device-events/1/snapshot`) hoặc null.
 * Trả { src, loading, error }; object URL được revoke khi đổi path/unmount, request bị huỷ.
 */
export default function useAuthImage(path) {
    const [state, setState] = useState({ src: null, loading: !!path, error: null });

    useEffect(() => {
        if (!path) {
            setState({ src: null, loading: false, error: null });
            return undefined;
        }
        const controller = new AbortController();
        let objectUrl = null;
        let cancelled = false;
        setState({ src: null, loading: true, error: null });

        get(path, { skipToast: true, signal: controller.signal })
            .then((res) => {
                if (cancelled) return;
                if (!res || !res.isBlob || !res.data) throw new Error('Không có ảnh');
                objectUrl = URL.createObjectURL(res.data);
                setState({ src: objectUrl, loading: false, error: null });
            })
            .catch((err) => {
                if (cancelled) return;
                setState({ src: null, loading: false, error: err || new Error('Không tải được ảnh') });
            });

        return () => {
            cancelled = true;
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [path]);

    return state;
}
