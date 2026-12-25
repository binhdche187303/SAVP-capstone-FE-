import { Link } from 'react-router-dom';
import {
    Building2, Car, ChevronRight, Clock, DoorOpen, LogIn, LogOut, MapPin, Navigation,
} from 'lucide-react';
import { dirOf, typeOf } from '../../shared/journeyRows';
import useAreaBase from './useAreaBase';

const TZ = 'Asia/Ho_Chi_Minh';
const hhmm = (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const shortDay = (d) => new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: TZ });

const formatDuration = (ms) => {
    if (!ms || ms <= 0) return null;
    const totalMin = Math.round(ms / 60000);
    if (totalMin < 60) return `${totalMin} phút`;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
};

const eventMeta = (event) => {
    const type = typeOf(event);
    const dir = dirOf(event);

    if (type === 'gate') {
        const isEnter = dir === 'enter';
        return {
            tone: isEnter ? 'enter' : 'leave',
            label: isEnter ? 'Vào cổng' : 'Ra cổng',
            badge: isEnter
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-orange-50 text-orange-700 border-orange-200',
            place: event.zoneName || (isEnter ? 'Cổng vào khuôn viên' : 'Cổng ra khuôn viên'),
            Icon: isEnter ? LogIn : LogOut,
        };
    }

    if (type === 'meeting') {
        return {
            tone: 'meeting',
            label: 'Phòng họp',
            badge: 'bg-sky-50 text-sky-800 border-sky-200',
            place: event.roomName || 'Phòng họp',
            Icon: DoorOpen,
        };
    }

    return {
        tone: 'zone',
        label: 'Khu vực',
        badge: 'bg-violet-50 text-violet-700 border-violet-200',
        place: event.zoneName || event.deviceName || 'Khu vực khuôn viên',
        Icon: Building2,
    };
};

const EmployeeCampusJourneyCard = ({
    todayRows,
    weekRows,
    scope,
    onScopeChange,
    loading,
    error,
}) => {
    const area = useAreaBase();
    const rows = scope === 'today' ? todayRows : weekRows;
    const latestRows = [...rows].reverse().slice(0, 7);

    const gateCount = rows.filter((r) => typeOf(r) === 'gate').length;
    const meetingCount = rows.filter((r) => typeOf(r) === 'meeting').length;
    const zoneCount = rows.filter((r) => typeOf(r) === 'zone').length;

    return (
        <section className="emp-card" aria-label="Lịch sử di chuyển trong khuôn viên">
            <div className="emp-card-head flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="emp-head-badge"
                        style={{ background: 'linear-gradient(135deg, #f05a23 0%, #f59e0b 100%)' }}
                    >
                        <Navigation className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="emp-card-title">Di chuyển trong khuôn viên</h2>
                        <p className="emp-card-subtitle">Ghi nhận tại cổng, phòng họp và các khu vực</p>
                    </div>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="emp-segmented" role="tablist" aria-label="Khoảng thời gian di chuyển">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={scope === 'today'}
                            data-active={scope === 'today'}
                            className="emp-seg-btn"
                            onClick={() => onScopeChange('today')}
                        >
                            Hôm nay ({todayRows.length})
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={scope === 'week'}
                            data-active={scope === 'week'}
                            className="emp-seg-btn"
                            onClick={() => onScopeChange('week')}
                        >
                            7 ngày ({weekRows.length})
                        </button>
                    </div>
                    <Link
                        to={`${area}/user-journey`}
                        className="text-xs font-bold emp-brand-link no-underline inline-flex items-center gap-1"
                    >
                        Chi tiết <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>

            <div className="p-[20px] space-y-4">
                {/* Summary strip */}
                <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2 text-center">
                        <p className="text-base font-extrabold text-emerald-700 tabular-nums leading-none">{gateCount}</p>
                        <p className="text-[11px] font-semibold text-emerald-700/80 mt-1">Qua cổng</p>
                    </div>
                    <div className="rounded-xl bg-sky-50/80 border border-sky-200/70 px-3 py-2 text-center">
                        <p className="text-base font-extrabold text-sky-800 tabular-nums leading-none">{meetingCount}</p>
                        <p className="text-[11px] font-semibold text-sky-800/80 mt-1">Phòng họp</p>
                    </div>
                    <div className="rounded-xl bg-violet-50/80 border border-violet-200/70 px-3 py-2 text-center">
                        <p className="text-base font-extrabold text-violet-700 tabular-nums leading-none">{zoneCount}</p>
                        <p className="text-[11px] font-semibold text-violet-700/80 mt-1">Khu vực</p>
                    </div>
                </div>

                {loading ? (
                    <div className="space-y-3" aria-label="Đang tải hành trình khuôn viên">
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                    </div>
                ) : error ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
                        Chưa tải được dữ liệu di chuyển. Xem tại{' '}
                        <Link to={`${area}/user-journey`} className="font-bold underline text-rose-800">Lịch sử di chuyển</Link>.
                    </div>
                ) : latestRows.length === 0 ? (
                    <div className="py-7 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
                        <MapPin className="w-8 h-8 text-orange-400/70 mx-auto mb-2" />
                        <p className="text-sm font-bold emp-ink">
                            {scope === 'today'
                                ? 'Hôm nay chưa ghi nhận di chuyển nào'
                                : 'Chưa có di chuyển nào trong 7 ngày qua'}
                        </p>
                        <p className="text-xs emp-muted mt-1">
                            Lượt xe qua cổng, check-in phòng họp hoặc khu vực sẽ xuất hiện tại đây.
                        </p>
                        {scope === 'today' && weekRows.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onScopeChange('week')}
                                className="mt-3 px-3.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold cursor-pointer transition-colors"
                            >
                                Xem {weekRows.length} sự kiện 7 ngày qua
                            </button>
                        )}
                    </div>
                ) : (
                    <ol className="emp-journey-rail space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                        {latestRows.map((event, idx) => {
                            const meta = eventMeta(event);
                            const EventIcon = meta.Icon;
                            const duration = formatDuration(event.durationMs);
                            const key = `${typeOf(event)}-${event.time}-${idx}`;

                            return (
                                <li key={key} className="emp-journey-node">
                                    <span className="emp-journey-dot" data-tone={meta.tone} aria-hidden="true" />
                                    <div className="rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/80 px-3.5 py-2.5 transition-colors">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.badge}`}>
                                                <EventIcon className="w-3 h-3" />
                                                {meta.label}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold emp-muted tabular-nums">
                                                <Clock className="w-3 h-3 text-slate-400" />
                                                {scope === 'week' && `${shortDay(event.time)} · `}
                                                {hhmm(event.time)}
                                                {event.endTime ? ` → ${hhmm(event.endTime)}` : ''}
                                            </span>
                                        </div>

                                        <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
                                            <p className="text-sm font-bold emp-ink truncate">{meta.place}</p>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {event.plateNumber && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold emp-body tabular-nums">
                                                        <Car className="w-3 h-3 text-slate-500" />
                                                        {event.plateNumber}
                                                    </span>
                                                )}
                                                {duration && (
                                                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                                                        {duration}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {event.deviceName && (
                                            <p className="text-[11px] emp-muted mt-0.5 truncate">
                                                Camera: {event.deviceName}
                                            </p>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                )}

                <div className="pt-1 flex items-center justify-between border-t border-slate-100 text-xs">
                    <span className="emp-muted">
                        {rows.length > 7 ? `Hiển thị 7/${rows.length} lượt gần nhất` : `Tổng ${rows.length} lượt ghi nhận`}
                    </span>
                    <Link
                        to={`${area}/user-journey`}
                        className="font-bold emp-brand-link no-underline inline-flex items-center gap-1"
                    >
                        Xem đầy đủ & ảnh camera <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>
        </section>
    );
};

export default EmployeeCampusJourneyCard;
