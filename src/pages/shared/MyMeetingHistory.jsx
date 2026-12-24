import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, Eye, Search, X } from 'lucide-react';
import PageHeading from '../../components/common/PageHeading';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import TimeRangeButtons from '../../components/common/TimeRangeButtons';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import { presetRange } from '../../components/report/ReportFilterBar';
import './MyMeetingHistory.css';
import DateInput from '../../components/common/DateInput';
import RefreshButton from '../../components/common/RefreshButton';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import PaginationFooter from '../../components/common/PaginationFooter';
import LoadingState from '../../components/common/LoadingState';
import { pageCls } from '../../components/common/uiClasses';
import { useDebouncedValue } from '../../hooks/useInstantSearch';
import { getMyMeetingHistory } from '../../service/employeeServices';
import { CATEGORY_MAP } from './AttendancePenaltyReport';
import ReportExportAction from '../../components/common/ReportExportAction';
import { downloadReport } from '../../utils/exportExcel';
import { buildMeetingHistoryReport, loadAllItems } from '../../utils/attendanceExport';
import { meetingPlace } from '../../utils/meetingPlace';

const PAGE_SIZE = 10;
// Cuộc họp đang diễn ra cũng hiện để theo dõi ra/vào của mình real time (không đợi kết thúc).
const STATUS_BADGE = {
    in_progress: { label: 'Đang diễn ra', cls: 'bg-sky-50 text-sky-700' },
    completed: { label: 'Đã kết thúc', cls: 'bg-emerald-50 text-emerald-700' },
    cancelled: { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-700' },
};
const formatTime = value => value ? new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
}) : 'Chưa ghi nhận';
const clock = value => value ? new Date(value).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }) : null;
// Tình trạng điểm danh của chính người xem (từ BE myAttendance) + giờ vào/ra.
const MyAttendanceCell = ({ value }) => {
    if (!value) return <span className="text-xs text-slate-blue">—</span>;
    const c = CATEGORY_MAP[value.category] || { label: value.category, cls: 'bg-slate-50 text-slate-600' };
    const span = [clock(value.checkInTime), clock(value.checkOutTime)];
    return <div className="space-y-1">
        <span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap ${c.cls}`}>{c.label}{value.category === 'late' && value.lateMinutes ? ` (${value.lateMinutes}p)` : ''}</span>
        {(span[0] || span[1]) && <p className="text-[11px] text-slate-blue tabular-nums whitespace-nowrap">Vào {span[0] || '--'} · Ra {span[1] || '--'}</p>}
    </div>;
};

export default function MyMeetingHistory() {
    const { pathname } = useLocation();
    const basePath = `/${pathname.split('/')[1]}`;
    const [search, setSearch] = useState('');
    const query = useDebouncedValue(search);
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [rangePreset, setRangePreset] = useState('custom');
    const [roomId, setRoomId] = useState('');
    const [rooms, setRooms] = useState([]);
    const [status, setStatus] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState({ items: [], total: 0, totalPages: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const version = useRef(0);
    const invalidRange = !!(from && to && from > to);
    const pendingSearch = search !== query;

    const filterParams = useCallback(() => ({
        status: status ? [status] : ['in_progress', 'completed', 'cancelled'],
        roomId: roomId || undefined,
        q: query.trim() || undefined,
        from: from ? `${from}T00:00:00+07:00` : undefined,
        to: to ? `${to}T23:59:59.999+07:00` : undefined,
    }), [status, roomId, query, from, to]);

    const load = useCallback(async () => {
        const requestVersion = ++version.current;
        if (invalidRange || pendingSearch) { setLoading(false); return false; }
        setLoading(true);
        setError('');
        try {
            const result = await getMyMeetingHistory({ page, limit: PAGE_SIZE, ...filterParams(), includeRooms: true }, { skipToast: true });
            if (requestVersion !== version.current) return false;
            setRooms(result?.data?.rooms || []);
            setData(result?.data || { items: [], total: 0, totalPages: 0 });
            return true;
        } catch (err) {
            if (requestVersion === version.current) { setData({ items: [], total: 0, totalPages: 0 }); setError(err?.message || 'Không tải được lịch sử cuộc họp.'); }
            return false;
        } finally {
            if (requestVersion === version.current) setLoading(false);
        }
    }, [page, filterParams, invalidRange, pendingSearch]);
    useEffect(() => { load(); return () => { version.current += 1; }; }, [load]);
    const change = (setter, value) => { setter(value); setPage(1); };
    const clear = () => { setSearch(''); setFrom(''); setTo(''); setRoomId(''); setStatus(''); setRangePreset('custom'); setPage(1); };
    const busy = loading || pendingSearch;
    const day = value => value.split('-').reverse().join('/');
    const filterSummary = [
        from || to ? `Thời gian: ${from ? `từ ${day(from)}` : ''}${from && to ? ' ' : ''}${to ? `đến ${day(to)}` : ''}` : 'Tất cả thời gian',
        roomId ? `Phòng: ${rooms.find(room => room.id === roomId)?.roomName || ''}` : 'Tất cả phòng',
        status ? `Trạng thái: ${STATUS_BADGE[status].label}` : 'Tất cả trạng thái',
        query.trim() ? `Tìm kiếm: ${query.trim()}` : '',
    ].filter(Boolean);
    const exportExcel = async () => {
        const items = await loadAllItems(({ page: exportPage, limit }) => getMyMeetingHistory({ page: exportPage, limit, ...filterParams() }, { skipToast: true }));
        await downloadReport(buildMeetingHistoryReport({ items, filters: filterSummary }));
    };

    return <div className={pageCls} data-page-surface="wide">
        <div className="flex items-start justify-between gap-3">
            <PageHeading as="h1" badge="Cuộc họp" icon={<CalendarDays className="w-5 h-5" />}>Lịch sử cuộc họp</PageHeading>
            <div className="flex flex-shrink-0 items-center gap-2">
                <ReportExportAction forceStandard format="xlsx" label="Xuất Excel" onClick={exportExcel} disabled={busy || invalidRange || !data.items.length} filterSummary={filterSummary} />
                <RefreshButton onClick={load} busy={busy} disabled={invalidRange} />
            </div>
        </div>
        <FilterBar forceStandard variant="card" className="my-meeting-history-filters">
            <FilterField label="Tìm kiếm"><div className="relative">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-blue" />
                <input className="w-full rounded-xl border border-platinum-tint py-2 pl-9 pr-3 text-sm" placeholder="Tên hoặc mã cuộc họp..." value={search} maxLength={200} onChange={e => change(setSearch, e.target.value)} />
            </div></FilterField>
            <FilterField label="Phòng"><FilterMultiSelect singleSelect value={roomId} onChange={e => change(setRoomId, e.target.value)}>
                <option value="">Tất cả phòng</option>
                {rooms.map(room => <option key={room.id} value={room.id}>{room.roomName}</option>)}
            </FilterMultiSelect></FilterField>
            <FilterField label="Trạng thái"><FilterMultiSelect singleSelect value={status} onChange={e => change(setStatus, e.target.value)}>
                <option value="">Tất cả trạng thái</option><option value="in_progress">Đang diễn ra</option><option value="completed">Đã kết thúc</option><option value="cancelled">Đã hủy</option>
            </FilterMultiSelect></FilterField>
            <div className="my-meeting-history-period">
                <TimeRangeButtons value={rangePreset} options={['day', 'week', 'month', 'year', 'custom'].map(value => ({ value, label: value }))} customLabel="Tùy chọn khoảng" onChange={value => {
                    setRangePreset(value); setPage(1);
                    if (value !== 'custom') { const range = presetRange(value); setFrom(range.from); setTo(range.to); }
                }} />
                <FilterField label="Từ ngày"><DateInput forceStandard type="date" value={from} onChange={e => { change(setFrom, e.target.value); setRangePreset('custom'); }} /></FilterField>
                <FilterField label="Đến ngày"><DateInput forceStandard type="date" value={to} onChange={e => { change(setTo, e.target.value); setRangePreset('custom'); }} /></FilterField>
                <button type="button" onClick={clear} className="inline-flex items-center justify-center gap-2 rounded-xl border border-platinum-tint bg-white px-3 py-2 text-sm font-semibold text-action-blue"><X className="w-4 h-4" />Xóa bộ lọc</button>
            </div>
        </FilterBar>
        {invalidRange && <p role="alert" className="text-sm text-red-600">Từ ngày phải trước hoặc bằng đến ngày.</p>}
        {error && !invalidRange && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="rounded-2xl border border-platinum-tint bg-white overflow-hidden">
            {busy ? <LoadingState /> : invalidRange ? null : <>
                <ResponsiveTable forceStandard className="w-full text-sm">
                    <thead className="bg-cloud-mist text-xs uppercase text-slate-blue"><tr>
                        <th className="px-4 py-3 text-left">Cuộc họp</th><th className="px-4 py-3 text-left">Bắt đầu</th><th className="px-4 py-3 text-left">Kết thúc</th>
                        <th className="px-4 py-3 text-left">Phòng</th><th className="px-4 py-3 text-left">Người tổ chức</th>
                        <th className="px-4 py-3 text-left">Trạng thái</th><th className="px-4 py-3 text-left">Tình trạng của tôi</th><th className="px-4 py-3 text-right">Chi tiết</th>
                    </tr></thead>
                    <tbody className="divide-y divide-platinum-tint">{data.items.length ? data.items.map(item => <tr key={item.meetingId}>
                        <td className="px-4 py-3 font-semibold text-midnight-indigo break-words">{item.title}</td>
                        <td className="px-4 py-3 text-slate-blue tabular-nums">{formatTime(item.startTime)}</td>
                        <td className="px-4 py-3 text-slate-blue tabular-nums">{formatTime(item.endTime)}</td>
                        <td className="px-4 py-3 text-slate-blue">{meetingPlace(item)}</td>
                        <td className="px-4 py-3 text-slate-blue">{item.organizerName || 'Chưa cung cấp'}</td>
                        <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap ${(STATUS_BADGE[item.status] || STATUS_BADGE.completed).cls}`}>{(STATUS_BADGE[item.status] || STATUS_BADGE.completed).label}</span></td>
                        <td className="px-4 py-3"><MyAttendanceCell value={item.myAttendance} /></td>
                        <td className="px-4 py-3 text-right"><Link className="inline-flex items-center gap-2 rounded-lg border border-platinum-tint px-3 py-2 text-xs font-semibold text-action-blue whitespace-nowrap" to={`${basePath}/meeting-history/${item.meetingId}`}><Eye className="w-4 h-4" />Xem ghi nhận</Link></td>
                    </tr>) : <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-blue">{error ? 'Chưa tải được dữ liệu.' : 'Không có cuộc họp phù hợp với bộ lọc.'}</td></tr>}</tbody>
                </ResponsiveTable>
                <PaginationFooter forceStandard currentPage={page} totalPages={data.totalPages} totalItems={data.total} pageSize={PAGE_SIZE} visibleCount={data.items.length} itemLabel="cuộc họp" onPageChange={setPage} loading={busy} />
            </>}
        </div>
    </div>;
}
