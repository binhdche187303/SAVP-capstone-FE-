import { useEffect, useRef } from 'react';

// The legacy API field controls UI updates; camera capture is managed by HGVision.
export default function useClassAttendancePolling(refresh, enabled, intervalSeconds) {
    const refreshRef = useRef(refresh);
    useEffect(() => { refreshRef.current = refresh; }, [refresh]);
    useEffect(() => {
        if (!enabled) return undefined;
        const seconds = Number(intervalSeconds);
        const interval = Number.isInteger(seconds) && seconds >= 2 && seconds <= 300 ? seconds : 4;
        const timer = setInterval(() => refreshRef.current(), interval * 1000);
        return () => clearInterval(timer);
    }, [enabled, intervalSeconds]);
}
