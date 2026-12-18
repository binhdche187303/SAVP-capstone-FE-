import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { getZoneTrafficCountingStatus } from '../../service/campusService';

// Nguồn số liệu trang lưu lượng = vạch đếm vẽ trên HGVision. Panel này cho biết vạch nào đã
// gắn khu vực (có số trên heatmap) và vạch nào chưa — để không phải đoán vì sao trang trống.
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '');

export default function CountingSourcesPanel({ refreshKey = 0 }) {
    const [status, setStatus] = useState(null);

    useEffect(() => {
        let alive = true;
        Promise.resolve()
            .then(() => getZoneTrafficCountingStatus())
            .then((res) => { if (alive && res?.success) setStatus(res.data); })
            .catch(() => { if (alive) setStatus(null); }); // không có quyền / không dùng HGVision ⇒ ẩn panel
        return () => { alive = false; };
    }, [refreshKey]);

    if (!status) return null;
    const lines = status.lines || [];
    const unmapped = lines.filter((l) => !l.mapped);
    const mappedCount = lines.length - unmapped.length;

    let tone = 'ok';
    let message;
    if (!status.enabled) {
        tone = 'info';
        message = 'Bộ đếm lưu lượng HGVision chưa bật trên máy chủ (CAMERA_PROVIDER khác hgvision).';
    } else if (status.lastError) {
        tone = 'error';
        message = `Không đọc được vạch đếm từ HGVision: ${status.lastError}. Kiểm tra quyền counting:read của client tích hợp.`;
    } else if (!status.lastTickAt) {
        tone = 'info';
        message = 'Bộ đếm vừa khởi động, đang chờ lượt quét đầu tiên (khoảng 1 phút).';
    } else if (!lines.length) {
        tone = 'warn';
        message = 'HGVision chưa có vạch đếm nào. Vẽ vạch đếm cho camera ở trang Quản lý camera của HGVision.';
    } else if (unmapped.length) {
        tone = 'warn';
        message = `${lines.length} vạch đếm · ${mappedCount} đã gắn khu vực · ${unmapped.length} chưa gắn khu vực (chưa lên bản đồ nhiệt).`;
    } else {
        message = `${lines.length} vạch đếm đều đã gắn khu vực, số liệu cập nhật mỗi phút.`;
    }

    const toneCls = {
        ok: 'bg-emerald-50 border-emerald-200 text-emerald-800',
        info: 'bg-sky-50 border-sky-200 text-sky-800',
        warn: 'bg-amber-50 border-amber-200 text-amber-800',
        error: 'bg-red-50 border-red-200 text-red-700',
    }[tone];
    const Icon = tone === 'ok' ? CheckCircle2 : tone === 'info' ? Info : AlertTriangle;

    return (
        <section aria-label="Nguồn số liệu đếm" className={`p-[1rem] border rounded-2xl text-sm ${toneCls}`}>
            <div className="flex items-start gap-2">
                <Icon aria-hidden="true" className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                    <p className="font-semibold">Nguồn đếm HGVision</p>
                    <p className="mt-0.5">{message}</p>
                    {status.lastTickAt && <p className="mt-0.5 text-xs opacity-80">Lượt quét gần nhất: {fmtTime(status.lastTickAt)}</p>}
                    {lines.length > 0 && (
                        <details className="mt-2" open={unmapped.length > 0}>
                            <summary className="cursor-pointer text-xs font-semibold">Chi tiết vạch đếm</summary>
                            <ul className="mt-2 space-y-1 text-xs">
                                {lines.map((l) => (
                                    <li key={l.lineId} className="flex flex-wrap gap-x-2">
                                        <span className="font-semibold">{l.lineName || l.lineId}</span>
                                        <span>· camera {l.cameraName}</span>
                                        {l.mapped
                                            ? <span>→ {l.zoneName || 'khu vực đã gắn'}{l.lastIn != null ? ` (vào ${l.lastIn}, ra ${l.lastOut} trong lượt gần nhất)` : ''}{l.readError ? ' · lỗi đọc số, sẽ lấy bù' : ''}</span>
                                            : <span className="font-semibold">→ chưa gắn khu vực: tên camera này chưa khớp camera nào đã có khu vực trong hệ thống — báo quản trị gán khu vực</span>}
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                </div>
            </div>
        </section>
    );
}
