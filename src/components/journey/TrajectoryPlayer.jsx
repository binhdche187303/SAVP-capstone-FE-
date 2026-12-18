import React, { useMemo, useState } from 'react';
import { RotateCcw, Play } from 'lucide-react';
import HlsPlayer from '../camera/HlsPlayer';
import { hgPlaybackPlaylistUrl } from '../../service/hgvisionService';

// Lùi/thêm vài giây quanh quỹ đạo để video có đoạn dẫn và kết thúc.
const LEAD_MS = 2000;
const TAIL_MS = 2000;
const clock = (ms) => new Date(ms).toLocaleTimeString('vi-VN');
const dateTime = (ms) => `${clock(ms)} ${new Date(ms).toLocaleDateString('vi-VN')}`;

/** Khung tham chiếu: HGVision trả (qua vạch đếm); không có thì suy từ toạ độ (thường 1920×1080). */
export const referenceFrame = (trajectory) => {
    if (trajectory?.frame?.width > 0 && trajectory?.frame?.height > 0) return trajectory.frame;
    const maxX = Math.max(0, ...trajectory.points.map((p) => p.x + (p.w || 0)));
    const maxY = Math.max(0, ...trajectory.points.map((p) => p.y + (p.h || 0)));
    if (maxX <= 1280 && maxY <= 720) return { width: 1280, height: 720 };
    if (maxX <= 1920 && maxY <= 1080) return { width: 1920, height: 1080 };
    return { width: Math.ceil(maxX), height: Math.ceil(maxY) };
};

/** Điểm cuối cùng đã đi qua tại thời điểm `ms`. */
export const pointAt = (points, ms) => {
    let current = points[0];
    for (const p of points) {
        if (p.t <= ms) current = p;
        else break;
    }
    return current;
};

/**
 * Hành trình đối tượng: phát lại video đúng đoạn có đối tượng, vẽ quỹ đạo (toạ độ HGVision)
 * đè lên khung hình. "Theo video" = chỉ vẽ phần đã đi tới thời điểm đang phát;
 * "Toàn bộ" = vẽ cả quỹ đạo.
 */
const TrajectoryPlayer = ({ trajectory }) => {
    const { points, lines = [], cameraName } = trajectory;
    const frame = useMemo(() => referenceFrame(trajectory), [trajectory]);
    const startMs = points[0].t;
    const endMs = points[points.length - 1].t;
    const from = startMs - LEAD_MS;
    const to = endMs + TAIL_MS;

    const [mode, setMode] = useState('follow'); // follow | all
    const [nowMs, setNowMs] = useState(startMs);
    const [runKey, setRunKey] = useState(0);

    const shown = mode === 'all' ? points : points.filter((p) => p.t <= nowMs);
    const current = mode === 'all' ? points[points.length - 1] : pointAt(points, nowMs);
    const center = (p) => [p.x + (p.w || 0) / 2, p.y + (p.h || 0)]; // chân đối tượng
    const path = shown.map((p) => center(p).join(',')).join(' ');
    const r = Math.max(4, frame.width / 240);
    const stroke = Math.max(2, frame.width / 640);

    const replay = () => {
        setMode('follow');
        setNowMs(startMs);
        setRunKey((k) => k + 1);
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                {trajectory.objectType && (
                    <span className="px-2.5 py-1 rounded-full bg-cloud-mist text-xs font-semibold text-midnight-indigo">
                        {trajectory.objectType === 'pedestrian' ? 'Người đi bộ' : trajectory.objectType}
                    </span>
                )}
                <span className="px-2.5 py-1 rounded-full border border-platinum-tint text-xs text-slate-blue">{cameraName}</span>
                <div className="ml-auto flex gap-2">
                    <button type="button" onClick={replay}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-platinum-tint text-sm font-semibold text-slate-blue hover:text-action-blue">
                        <Play className="w-4 h-4" aria-hidden="true" /> Chạy lại
                    </button>
                    <button type="button" onClick={() => setMode(mode === 'all' ? 'follow' : 'all')} aria-pressed={mode === 'all'}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-semibold ${mode === 'all' ? 'bg-blue-50 border-action-blue text-action-blue' : 'border-platinum-tint text-slate-blue'}`}>
                        <RotateCcw className="w-4 h-4" aria-hidden="true" /> Toàn bộ
                    </button>
                </div>
            </div>

            <div className="relative">
                <HlsPlayer key={`${cameraName}-${from}-${runKey}`} src={hgPlaybackPlaylistUrl({ camera: cameraName, from, to })}
                    vod controls title={`${cameraName} – hành trình`} className="aspect-video rounded-xl"
                    onTimeUpdate={(sec) => setNowMs(from + sec * 1000)} />
                <svg aria-label="Quỹ đạo di chuyển" role="img" viewBox={`0 0 ${frame.width} ${frame.height}`} preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full pointer-events-none">
                    {lines.map((l, i) => (
                        <g key={i}>
                            <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#facc15" strokeWidth={stroke * 1.5} />
                            {(l.normalX || l.normalY) ? (() => {
                                const mx = (l.x1 + l.x2) / 2;
                                const my = (l.y1 + l.y2) / 2;
                                const len = frame.width / 20;
                                return <line x1={mx} y1={my} x2={mx + l.normalX * len} y2={my + l.normalY * len}
                                    stroke="#34d399" strokeWidth={stroke * 1.5} />;
                            })() : null}
                        </g>
                    ))}
                    {shown.length > 1 && <polyline points={path} fill="none" stroke="#e2e8f0" strokeOpacity="0.85" strokeWidth={stroke} />}
                    {shown.map((p, i) => {
                        const [cx, cy] = center(p);
                        return <ellipse key={i} cx={cx} cy={cy} rx={r} ry={r * 0.6} fill="#cbd5e1" fillOpacity="0.9" />;
                    })}
                    {(() => {
                        const [cx, cy] = center(points[0]);
                        return <circle cx={cx} cy={cy} r={r * 1.4} fill="#22d3ee" />;
                    })()}
                    {current?.w > 0 && current?.h > 0 && (
                        <rect x={current.x} y={current.y} width={current.w} height={current.h} rx={r}
                            fill="none" stroke="#f472b6" strokeWidth={stroke * 1.5} />
                    )}
                </svg>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-blue">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Bắt đầu</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-3 rounded-sm border-2 border-pink-400" /> Vị trí hiện tại</span>
                {lines.length > 0 && <span className="inline-flex items-center gap-1.5"><span className="w-3 h-1 bg-yellow-400" /> Vạch đếm</span>}
                {lines.some((l) => l.normalX || l.normalY) && <span className="inline-flex items-center gap-1.5"><span className="w-3 h-1 bg-emerald-400" /> Chiều VÀO</span>}
                <span className="ml-auto">{points.length} điểm hành trình · {dateTime(startMs)} → {clock(endMs)}</span>
            </div>
        </div>
    );
};

export default TrajectoryPlayer;
