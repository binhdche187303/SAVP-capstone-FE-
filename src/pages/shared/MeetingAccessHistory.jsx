import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import ThumbnailImage from '../../components/common/ThumbnailImage';
import EventSnapshotModal from '../../components/security/EventSnapshotModal';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import UserAvatar from '../../components/common/UserAvatar';

const fmtDateTime = value => value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
// 'seen': camera quanh phòng họp thấy người nhưng không xác định hướng vào/ra.
const directionLabel = value => (value === 'enter' ? 'Vào' : value === 'seen' ? 'Ghi nhận' : 'Ra');
const DIRECTION_CLS = { enter: 'bg-emerald-50 text-emerald-700', leave: 'bg-amber-50 text-amber-700', seen: 'bg-sky-50 text-sky-700' };
const eventDeviceLabel = event => {
    if (event.deviceName && event.deviceCode) return `${event.deviceName} (${event.deviceCode})`;
    return event.deviceName || event.deviceCode || (event.source === 'camera' ? 'Camera chưa xác định' : event.deviceId ? 'Thiết bị chưa xác định' : 'Điểm danh');
};
export default function MeetingAccessHistory({ person, scrollable = false, showPersonTitle = true, variant = 'list', collapsible = false }) {
    const [snapshot, setSnapshot] = useState(null);
    const [expanded, setExpanded] = useState(() => !collapsible);
    const panelId = `access-history-panel-${person.userId}`;
    const events = person.accessEvents || [];
    const photo = event => event.snapshotEventId ? (
        <ThumbnailImage eventId={event.snapshotEventId} alt="Ảnh camera ghi nhận lượt ra/vào"
            className="w-24 h-16" onClick={() => setSnapshot(event)} />
    ) : <span className="text-xs text-slate-blue">Không có ảnh</span>;
    const direction = event => <span className={`rounded px-2 py-1 text-xs font-semibold whitespace-nowrap ${DIRECTION_CLS[event.direction] || DIRECTION_CLS.leave}`}>{directionLabel(event.direction)}</span>;
    return <>
        <section id={`access-history-${person.userId}`} aria-label={`Lịch sử · ${person.fullName}`}>
            {variant === 'table' && showPersonTitle ? <div className="mb-4 flex items-center gap-3 min-w-0">
                <UserAvatar name={person.fullName} className="w-9 h-9 rounded-full shrink-0" />
                <div className="min-w-0"><h3 className="font-semibold text-sm text-midnight-indigo break-words">{person.fullName}</h3>
                    <p className="text-xs text-slate-blue mt-1 break-words">{[person.employeeCode, person.departmentName].filter(Boolean).join(' • ') || person.email}</p>
                </div>
                {collapsible && <button type="button" aria-expanded={expanded} aria-controls={panelId}
                    aria-label={`${expanded ? 'Thu gọn' : 'Mở rộng'} lịch sử ${person.fullName}`}
                    className="ml-auto shrink-0 inline-flex h-9 w-9 items-center justify-center rounded-lg text-action-blue hover:bg-cloud-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-blue"
                    onClick={() => { setExpanded(value => !value); setSnapshot(null); }}>
                    <ChevronDown aria-hidden="true" className={`h-5 w-5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>}
            </div> : <h4 className="font-semibold text-sm text-midnight-indigo mb-3">{showPersonTitle ? `Lịch sử · ${person.fullName}` : 'Lịch sử'}</h4>}
            <div id={panelId} hidden={collapsible && !expanded}>
            {variant === 'table' ? <div className="rounded-xl border border-platinum-tint overflow-hidden">
                <PaginatedCollection forceStandard hideSinglePage items={events} initialPageSize={10} itemLabel="lượt ra/vào">
                {pageEvents => <ResponsiveTable forceStandard className="w-full text-sm" aria-label={`Nhật ký ra/vào · ${person.fullName}`}>
                    <colgroup><col style={{ width: '23%' }} /><col style={{ width: '12%' }} /><col style={{ width: '22%' }} /><col style={{ width: '43%' }} /></colgroup>
                    <thead className="bg-cloud-mist/50 text-xs uppercase text-slate-blue"><tr>
                        <th scope="col" className="px-4 py-3 text-left">Thời gian</th>
                        <th scope="col" className="px-4 py-3 text-left">Hướng</th>
                        <th scope="col" className="px-4 py-3 text-center">Ảnh</th>
                        <th scope="col" className="px-4 py-3 text-left">Camera</th>
                    </tr></thead>
                    <tbody className="divide-y divide-platinum-tint">{events.length ? pageEvents.map(event => <tr key={`${event.source}-${event.id}`} className="hover:bg-cloud-mist/20">
                        <td className="px-4 py-3 text-midnight-indigo tabular-nums">
                            <span className="block font-semibold">{new Date(event.eventTime).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                            <span className="block mt-1 text-xs text-slate-blue">{new Date(event.eventTime).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
                        </td>
                        <td className="px-4 py-3">{direction(event)}</td>
                        <td className="px-4 py-3 text-center">{photo(event)}</td>
                        <td className="px-4 py-3 text-slate-blue break-words" title={event.deviceId || undefined}>{eventDeviceLabel(event)}</td>
                    </tr>) : <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-blue">Chưa ghi nhận nhật ký ra/vào chi tiết.</td></tr>}</tbody>
                </ResponsiveTable>}
                </PaginatedCollection>
            </div> : events.length ? (
                <ol className={scrollable ? 'space-y-2 max-h-64 overflow-y-auto' : 'space-y-2'}>
                    {events.map(event => <li key={`${event.source}-${event.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-platinum-tint bg-white px-3 py-2 text-xs">
                        <span className="shrink-0 w-24 text-center">{photo(event)}</span>
                        {direction(event)}
                        <span className="tabular-nums text-midnight-indigo">{fmtDateTime(event.eventTime)}</span>
                        <span className="min-w-0 break-words text-slate-blue" title={event.deviceId || undefined}>{eventDeviceLabel(event)}</span>
                    </li>)}
                </ol>
            ) : <p className="text-xs text-slate-blue">Chưa ghi nhận nhật ký ra/vào chi tiết.</p>}
            </div>
        </section>
        <EventSnapshotModal isOpen={!!snapshot} onClose={() => setSnapshot(null)} eventId={snapshot?.snapshotEventId}
            details={snapshot ? [{ label: 'Thời gian', value: fmtDateTime(snapshot.eventTime) },
                { label: 'Hướng', value: directionLabel(snapshot.direction) },
                { label: 'Thiết bị', value: eventDeviceLabel(snapshot) }, { label: 'Nguồn', value: snapshot.source === 'kiosk' ? 'Máy điểm danh' : 'Camera' }] : null} />
    </>;
}
