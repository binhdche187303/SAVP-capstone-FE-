import { useEffect, useRef, useState } from 'react';
import { cropAround, nearestFace } from '../utils/pickFace';
import { getFaceDetector } from './useFaceGuidance';

const INTERVAL_MS = 150;
const STABLE_FRAMES = 3;
/** Giữa hai lần dò, mặt dịch quá 1/4 bề ngang của nó thì coi là đang di chuyển (ảnh sẽ nhòe). */
const MAX_SHIFT = 0.25;
/** Quét xong một người: mất mặt liên tiếp chừng này lần dò thì coi là đã đi khỏi. */
const GONE_FRAMES = 3;
/** Không thấy ai đổi chỗ thì sau chừng này vẫn quét lại, phòng khi bộ dò bỏ sót lúc đổi người. */
const MAX_WAIT_MS = 30000;
const RETRY_MODEL_MS = 10000;
/** Cạnh khung dò. Chỉ dò ô vuông giữa hình: cả khung góc rộng thì mặt người quá nhỏ với bộ dò. */
const DETECT_SIDE = 480;

const center = (f) => [f.x + f.width / 2, f.y + f.height / 2];
const isStill = (a, b) => {
    const [ax, ay] = center(a);
    const [bx, by] = center(b);
    return Math.hypot(ax - bx, ay - by) <= b.width * MAX_SHIFT;
};

/** Ô vuông lớn nhất ở giữa hình; màn hình cũng chỉ hiện đúng phần này. */
const centerSquare = (video) => {
    const side = Math.min(video.videoWidth, video.videoHeight);
    return { side, left: (video.videoWidth - side) / 2, top: (video.videoHeight - side) / 2 };
};

/** Cắt khuôn mặt từ hình gốc (không phải hình đã thu nhỏ để dò) thành ảnh JPEG. */
const capture = (video, face) => new Promise((resolve) => {
    const { side, left, top } = centerSquare(video);
    const scale = side / DETECT_SIDE;
    const c = cropAround(face, DETECT_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(c.width * scale);
    canvas.height = Math.round(c.height * scale);
    canvas.getContext('2d').drawImage(video, left + c.x * scale, top + c.y * scale, c.width * scale, c.height * scale, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(resolve, 'image/jpeg', 0.92);
});

/**
 * Chờ một người đứng yên trước webcam rồi đưa ảnh khuôn mặt cho `onFace`; đợi xử lý xong mới dò tiếp.
 * `onFace` trả true nghĩa là đã xong người này: chờ họ đi khỏi hoặc có người khác thế chỗ mới chụp tiếp.
 * Chạy hoàn toàn trong trình duyệt, chỉ biết "có mặt người" chứ không biết là ai.
 * @returns {{ hint: 'loading'|'no_face'|'too_far'|'hold'|'next'|'error' }}
 */
const useFaceTrigger = ({ videoRef, active, onFace }) => {
    const [hint, setHint] = useState('loading');
    const onFaceRef = useRef(onFace);
    onFaceRef.current = onFace;

    useEffect(() => {
        if (!active) return undefined;
        let stopped = false;
        let timer;
        let still = 0;
        let previous = null;
        let waitUntil = 0; // > 0: đang chờ người vừa quét đi khỏi
        let missed = 0;
        const canvas = document.createElement('canvas');
        canvas.width = DETECT_SIDE;
        canvas.height = DETECT_SIDE;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const next = (ms) => { if (!stopped) timer = setTimeout(step, ms); };

        const step = async () => {
            let detector;
            try {
                detector = await getFaceDetector();
            } catch {
                if (stopped) return;
                setHint('error');
                next(RETRY_MODEL_MS);
                return;
            }
            const video = videoRef.current;
            if (stopped) return;
            if (!video || video.readyState < 2 || !video.videoWidth) { next(INTERVAL_MS); return; }
            try {
                const { side, left, top } = centerSquare(video);
                ctx.drawImage(video, left, top, side, side, 0, 0, DETECT_SIDE, DETECT_SIDE);
                const face = nearestFace(detector.detectForVideo(canvas, performance.now())?.detections, DETECT_SIDE);
                const ready = face && !face.tooFar;
                if (waitUntil) {
                    missed = ready ? 0 : missed + 1;
                    const replaced = ready && previous && !isStill(previous, face);
                    if (ready) previous = face;
                    if (missed < GONE_FRAMES && !replaced && Date.now() < waitUntil) { setHint('next'); next(INTERVAL_MS); return; }
                    waitUntil = 0;
                    previous = null;
                }
                still = ready ? (previous && isStill(previous, face) ? still + 1 : 1) : 0;
                previous = ready ? face : null;
                setHint(!face ? 'no_face' : face.tooFar ? 'too_far' : 'hold');
                if (still >= STABLE_FRAMES) {
                    still = 0;
                    previous = null;
                    const blob = await capture(video, face);
                    if (!stopped && blob && await onFaceRef.current(blob) === true) {
                        previous = face;
                        missed = 0;
                        waitUntil = Date.now() + MAX_WAIT_MS;
                    }
                }
            } catch { /* một khung hình hỏng: bỏ qua, dò khung sau */ }
            next(INTERVAL_MS);
        };

        step();
        return () => { stopped = true; clearTimeout(timer); setHint('loading'); };
    }, [active, videoRef]);

    return { hint };
};

export default useFaceTrigger;
