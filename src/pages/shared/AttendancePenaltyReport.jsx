import MeetingAccessHistory from './MeetingAccessHistory';
import LoadingState from '../../components/common/LoadingState';
import PageHeading from '../../components/common/PageHeading';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import { presetRange } from '../../components/report/ReportFilterBar';
import TimeRangeButtons from '../../components/common/TimeRangeButtons';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import ReportExportAction from '../../components/common/ReportExportAction';
import KpiTiles from '../../components/report/KpiTiles';
import { pageCls } from '../../components/common/uiClasses';
import './AttendancePenaltyReport.css';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { Award, CalendarDays, Download, Search, Users, X, AlertTriangle, Clock, XCircle, CheckCircle, LogOut } from 'lucide-react';
import {
    getPenaltyReportScope,
    getMyPenaltyReport,
    getUserPenaltyReport,
    getPenaltySummary,
    getPenaltyMeetingSummary,
    getPenaltyMeetingDetail,
} from '../../service/managerServices';
import { useDebouncedValue, useInstantFilter } from '../../hooks/useInstantSearch';

export const CATEGORY_MAP = {
    not_recorded: { label: 'Chưa ghi nhận', cls: 'bg-slate-50 text-slate-600' },
    present:    { label: 'Có mặt',       cls: 'bg-emerald-50 text-emerald-700' },
    late:       { label: 'Đi trễ',       cls: 'bg-amber-50 text-amber-700' },
    left_early: { label: 'Về sớm',       cls: 'bg-orange-50 text-orange-700' },
    absent:     { label: 'Vắng mặt',     cls: 'bg-rose-50 text-rose-700' },
    excused:    { label: 'Có lý do',     cls: 'bg-sky-50 text-sky-700' },
    // Cuộc họp chưa kết thúc (trong ngày): chưa chốt vắng / chưa trừ điểm.
    not_arrived: { label: 'Chưa đến',    cls: 'bg-slate-100 text-slate-700' },
    upcoming:   { label: 'Chưa diễn ra', cls: 'bg-indigo-50 text-indigo-700' },
    // Chỉ dùng cho "tình trạng của tôi" trong lịch sử cá nhân.
    not_tracked: { label: 'Không điểm danh', cls: 'bg-slate-50 text-slate-500' },
    not_participant: { label: 'Không có trong danh sách', cls: 'bg-slate-50 text-slate-500' },
    cancelled:  { label: 'Đã hủy',       cls: 'bg-slate-50 text-slate-500' },
};

// Trạng thái cuộc họp trong ngày — để theo dõi ra vào real time trước khi kết thúc.
const PHASE_MAP = {
    in_progress: { label: 'Đang diễn ra', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    upcoming:    { label: 'Sắp diễn ra',  cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
};
const isLive = (phase) => phase === 'in_progress' || phase === 'upcoming';
const PhaseBadge = ({ phase }) => (PHASE_MAP[phase] ? (
    <span data-ui-text="badge" className={`inline-block ml-1.5 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${PHASE_MAP[phase].cls}`}>{PHASE_MAP[phase].label}</span>
) : null);
const LIVE_POINTS_HINT = 'Điểm được chốt khi cuộc họp kết thúc';

const EXCUSE_MAP = {
    pending:  'Lý do chờ duyệt',
    approved: 'Lý do đã duyệt',
    rejected: 'Lý do bị từ chối',
};

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthRange = (offset = 0) => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
    return { from: ymd(first), to: ymd(last) };
};
const fmtDate = (s) => (s ? new Date(s).toLocaleDateString('vi-VN') : '');
const fmtTime = (s) => (s ? new Date(s).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');
const fmtDateTime = (s) => (s ? `${fmtTime(s)} ${fmtDate(s)}` : '');
const categoryText = (i) => `${CATEGORY_MAP[i.category]?.label || i.category}${i.category === 'late' && i.lateMinutes ? ` (${i.lateMinutes}p)` : ''}`;
const excuseText = (i) => (i.excuseStatus ? `${EXCUSE_MAP[i.excuseStatus]}${i.excuseReason ? `: ${i.excuseReason}` : ''}${i.excuseStatus === 'rejected' && i.excuseReviewNote ? ` (Từ chối: ${i.excuseReviewNote})` : ''}` : '');
const writeBook = (rows, sheetName, fileName) => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), sheetName);
    XLSX.writeFile(book, fileName);
};
const ExportButton = ({ onClick, disabled }) => (
    <ReportExportAction format="xlsx" label="Xuất Excel"
        onClick={onClick}
        disabled={disabled}
        legacyClassName="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
    >
        <Download className="w-3.5 h-3.5" /> Xuất Excel
    </ReportExportAction>
);
// Đầu hộp chi tiết. Điện thoại: tên và nút đóng một hàng, các nút khác xuống hàng dưới để tên không bị ép hẹp.
const DialogHead = ({ title, subtitle, onClose, children }) => (
    <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
            <h3 className="text-base font-black text-midnight-indigo break-words">{title}</h3>
            <p className="text-xs text-slate-blue break-words">{subtitle}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="sm:order-[2] shrink-0 p-2 -mt-1 -mr-2 text-slate-blue hover:text-midnight-indigo"><X className="w-5 h-5" /></button>
        <div className="sm:order-[1] w-full sm:w-auto flex flex-wrap items-center gap-2">{children}</div>
    </div>
);
// Lọc dòng tổng hợp (nhân sự / cuộc họp) theo thẻ: dòng có ít nhất 1 lượt thuộc loại đó.
const ROW_FIELD = { late: 'late', left_early: 'leftEarly', absent: 'absent', excused: 'excused' };
export const matchesCardFilter = (row, filter) => {
    if (!filter || filter === 'all') return true;
    if (filter === 'deducted') return Number(row.totalPoints) < 0;
    return Number(row[ROW_FIELD[filter]] || 0) > 0;
};
const FILTERED_EMPTY = 'Không có dòng phù hợp với thẻ đang chọn.';

const fmtPoints = (p) => (p == null ? '—' : p > 0 ? `+${p}` : `${p}`);
const pointsCls = (p) => (p < 0 ? 'text-rose-600' : 'text-emerald-600');

const SummaryCards = ({ s, label = 'Số buổi họp', selected, onSelect, compact = false }) => {
    const cards = [
        { filter: 'all', label, value: s.totalMeetings, icon: Users, tone: 'blue' },
        { filter: 'late', label: 'Đi trễ', value: s.late, icon: Clock, tone: 'amber' },
        { filter: 'left_early', label: 'Về sớm', value: s.leftEarly, icon: LogOut, tone: 'amber' },
        { filter: 'absent', label: 'Vắng mặt', value: s.absent, icon: XCircle, tone: 'red' },
        { filter: 'excused', label: 'Có lý do', value: s.excused, icon: CheckCircle, tone: 'blue' },
        { filter: 'deducted', label: 'Tổng điểm trừ', value: fmtPoints(s.totalPoints), icon: AlertTriangle, tone: 'red' },
    ];
    return (
        <KpiTiles
            maxVisible={4}
            compact={compact}
            ariaLabel="Thống kê điểm chuyên cần"
            items={cards.map((card) => ({
                key: card.filter,
                label: card.label,
                value: card.value,
                icon: card.icon,
                tone: card.tone,
                active: onSelect ? selected === card.filter : false,
                onClick: onSelect ? () => onSelect(card.filter) : undefined,
            }))}
        />
    );
};

export const MeetingRows = ({ items, basePath, title, showReason = true, categoryLabel = 'Hình thức', emptyMessage = 'Không có cuộc họp nào có điểm danh trong khoảng thời gian này.' }) => (
    <div className="bg-white rounded-2xl border border-platinum-tint overflow-x-auto">
        {title && <div className="px-6 py-4 border-b border-platinum-tint"><h3 className="text-midnight-indigo">{title}</h3></div>}
        <PaginatedCollection items={items} itemLabel="cuộc họp">
{(camaiPageItems, camaiStartIndex) => (
<ResponsiveTable className="w-full text-sm">
<colgroup>
{(showReason ? ['13%', '30%', '18%', '30%', '9%'] : ['16%', '49%', '23%', '12%']).map((width, index) => <col key={index} style={{ width }} />)}
</colgroup>
            <thead className="bg-cloud-mist/50 text-[10px] uppercase text-slate-blue font-bold">
                <tr>
                    <th className="px-4 py-3 text-left">Ngày</th>
                    <th className="px-4 py-3 text-left">Cuộc họp</th>
                    <th className="px-4 py-3 text-left">{categoryLabel}</th>
                    {showReason && <th className="px-4 py-3 text-left">Lý do</th>}
                    <th className="px-4 py-3 text-right">Điểm</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-platinum-tint">
                {items.length === 0 ? (
                    <tr><td colSpan={showReason ? 5 : 4} className="px-4 py-8 text-center text-slate-blue text-sm">{emptyMessage}</td></tr>
                ) : camaiPageItems.map((camaiRecord, camaiIndex) => ((i) => (
                    <tr key={i.meetingId} className="hover:bg-cloud-mist/20">
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-midnight-indigo tabular-nums">{fmtDate(i.startTime)}</td>
                        <td className="px-4 py-3">
                            <Link to={`${basePath}/meeting/${i.meetingId}`} className="font-semibold text-sm text-midnight-indigo hover:text-action-blue">{i.title}</Link>
                            <PhaseBadge phase={i.phase} />
                            <p data-ui-text="secondary" className="text-xs text-slate-blue mt-0.5">{i.meetingCode}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                            <span data-ui-text="badge" className={`text-xs font-semibold px-2 py-0.5 rounded ${CATEGORY_MAP[i.category]?.cls || ''}`}>
                                {CATEGORY_MAP[i.category]?.label || i.category}
                                {i.category === 'late' && i.lateMinutes ? ` (${i.lateMinutes}p)` : ''}
                            </span>
                        </td>
                        {showReason && <td className="px-4 py-3 text-xs text-slate-600 max-w-[260px]">
                            {i.excuseStatus ? (
                                <>
                                    <span className="font-bold">{EXCUSE_MAP[i.excuseStatus]}</span>
                                    {i.excuseReason && <span className="block break-words">"{i.excuseReason}"</span>}
                                    {i.excuseStatus === 'rejected' && i.excuseReviewNote && (
                                        <span className="block text-rose-600 break-words">Từ chối: {i.excuseReviewNote}</span>
                                    )}
                                </>
                            ) : '--'}
                        </td>}
                        <td className={`px-4 py-3 text-right text-sm font-bold tabular-nums ${isLive(i.phase) ? 'text-slate-blue' : pointsCls(i.points)}`} title={isLive(i.phase) ? LIVE_POINTS_HINT : undefined}>{isLive(i.phase) ? <span className="text-[11px] font-semibold whitespace-nowrap">Chốt sau họp</span> : fmtPoints(i.points)}</td>
                    </tr>
                ))(camaiRecord, camaiStartIndex + camaiIndex, (items)))}
            </tbody>
        </ResponsiveTable>
)}
</PaginatedCollection>
    </div>
);

export const ParticipantRows = ({ items, alwaysShowHistory = false, showPoints = true }) => {
    const [expandedUserId, setExpandedUserId] = useState(null);
    const columnCount = 5 + Number(showPoints) + Number(!alwaysShowHistory);
    return (
    <div className="bg-white rounded-2xl border border-platinum-tint overflow-x-auto">
        <PaginatedCollection items={items} itemLabel="người tham gia">
{(camaiPageItems, camaiStartIndex) => (
<ResponsiveTable forceStandard={alwaysShowHistory} className="w-full text-sm">
<colgroup>
{(alwaysShowHistory && !showPoints ? [28, 16, 16, 16, 24] : [23, 12, 12, 16, 16, ...(showPoints ? [9] : []), ...(!alwaysShowHistory ? [12] : [])]).map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}
</colgroup>
            <thead className="bg-cloud-mist/50 text-[10px] uppercase text-slate-blue font-bold">
                <tr>
                    <th className="px-4 py-3 text-left">Nhân sự</th>
                    <th className="px-3 py-3 text-center">Vào lần đầu</th>
                    <th className="px-3 py-3 text-center">Ra lần cuối</th>
                    <th className="px-3 py-3 text-left">Tình trạng</th>
                    <th className="px-3 py-3 text-left">Lý do / ghi chú</th>
                    {showPoints && <th className="px-4 py-3 text-right">Điểm</th>}
                    {!alwaysShowHistory && <th className="px-3 py-3 text-right">Lịch sử</th>}
                </tr>
            </thead>
            <tbody className="divide-y divide-platinum-tint">
                {items.length === 0 ? (
                    <tr><td colSpan={columnCount} className="px-4 py-8 text-center text-slate-blue text-sm">Không có thành viên nào.</td></tr>
                ) : camaiPageItems.map((camaiRecord, camaiIndex) => ((i) => (
                    <Fragment key={i.userId}>
                    <tr className="hover:bg-cloud-mist/20">
                        <td className="px-4 py-3">
                            <p data-ui-text="primary" className="font-semibold text-sm text-midnight-indigo">{i.fullName}</p>
                            <p data-ui-text="secondary" className="text-xs text-slate-blue mt-0.5">{[i.employeeCode, i.departmentName].filter(Boolean).join(' • ') || i.email}</p>
                        </td>
                        <td className="px-3 py-3 text-center text-sm tabular-nums text-midnight-indigo">{fmtTime(i.firstEntryTime ?? i.checkInTime) || 'Chưa ghi nhận'}</td>
                        <td className="px-3 py-3 text-center text-sm tabular-nums text-midnight-indigo">{fmtTime(i.lastExitTime ?? i.checkOutTime) || 'Chưa ghi nhận'}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                            <span data-ui-text="badge" className={`text-xs font-semibold px-2 py-0.5 rounded ${CATEGORY_MAP[i.category]?.cls || ''}`}>{categoryText(i)}</span>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 max-w-[280px]">
                            {i.excuseStatus && (
                                <>
                                    <span className="font-bold">{EXCUSE_MAP[i.excuseStatus]}</span>
                                    {i.excuseReason && <span className="block break-words">"{i.excuseReason}"</span>}
                                    {i.excuseStatus === 'rejected' && i.excuseReviewNote && (
                                        <span className="block text-rose-600 break-words">Từ chối: {i.excuseReviewNote}</span>
                                    )}
                                </>
                            )}
                            {i.note && <span className="block break-words text-slate-blue">Ghi chú: {i.note}</span>}
                            {!i.excuseStatus && !i.note && (
                                // Có mặt / chưa diễn ra: không cần lý do. Vắng / trễ / về sớm: lý do gửi ở trang chi tiết cuộc họp (mục Tình trạng điểm danh → "Gửi lý do", tới 24 giờ sau khi kết thúc).
                                ['present', 'upcoming', 'not_arrived'].includes(i.category)
                                    ? <span className="text-slate-400">Không cần</span>
                                    : <span className="text-slate-400" title="Gửi lý do tại trang chi tiết cuộc họp, mục “Tình trạng điểm danh”, nút “Gửi lý do” — trong vòng 24 giờ sau khi cuộc họp kết thúc">Chưa gửi lý do</span>
                            )}
                        </td>
                        {showPoints && <td className={`px-4 py-3 text-right text-sm font-bold tabular-nums ${isLive(i.phase) ? 'text-slate-blue' : pointsCls(i.points)}`} title={isLive(i.phase) ? LIVE_POINTS_HINT : undefined}>{isLive(i.phase) ? <span className="text-[11px] font-semibold whitespace-nowrap">Chốt sau họp</span> : fmtPoints(i.points)}</td>}
                        {!alwaysShowHistory && <td className="px-3 py-3 text-right">
                            <button type="button" aria-expanded={expandedUserId === i.userId}
                                aria-controls={`access-history-${i.userId}`}
                                onClick={() => setExpandedUserId(current => current === i.userId ? null : i.userId)}
                                className="px-3 py-2 text-xs font-semibold text-action-blue rounded-lg border border-platinum-tint bg-white hover:bg-cloud-mist whitespace-nowrap">
                                {expandedUserId === i.userId ? 'Thu gọn' : 'Xem'}
                            </button>
                        </td>}
                    </tr>
                    {(alwaysShowHistory || expandedUserId === i.userId) && (
                        <tr><td colSpan={columnCount} className="px-4 py-4 bg-cloud-mist/40">
                            <MeetingAccessHistory person={i} variant="table" showPersonTitle={false} />
                        </td></tr>
                    )}
                    </Fragment>
                ))(camaiRecord, camaiStartIndex + camaiIndex, (items)))}
            </tbody>
        </ResponsiveTable>
)}
</PaginatedCollection>

    </div>
);
};

const AttendancePenaltyReport = () => {
    const location = useLocation();
    const basePath = '/' + (location.pathname.split('/')[1] || 'employee');
    const isAdminArea = basePath === '/business-admin' || basePath === '/system-admin';

    const [range, setRange] = useState(monthRange(0));
    const [rangePreset, setRangePreset] = useState('month');
    const [scope, setScope] = useState(null);
    const [tab, setTab] = useState(isAdminArea ? 'meetings' : 'me');
    const [mine, setMine] = useState(null);
    const [personalFilter, setPersonalFilter] = useState('all');
    useEffect(() => setPersonalFilter('all'), [range.from, range.to]);
    const personalItems = useMemo(() => (mine?.items || []).filter(item =>
        personalFilter === 'all' || (personalFilter === 'deducted' ? Number(item.points) < 0 : item.category === personalFilter)), [mine?.items, personalFilter]);
    const [summary, setSummary] = useState(null);
    const [meetingSummary, setMeetingSummary] = useState(null);
    const [meetingDetail, setMeetingDetail] = useState(null);
    const [participantFilter, setParticipantFilter] = useState('all');
    const [departmentId, setDepartmentId] = useState('');
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [detail, setDetail] = useState(null);
    const loadVersion = useRef(0);

    useEffect(() => {
        getPenaltyReportScope()
            .then((res) => setScope(res?.data?.scope || null))
            .catch(() => setScope(null));
    }, []);

    const load = useCallback(async () => {
        const version = ++loadVersion.current;
        setLoading(true);
        setError(null);
        try {
            const params = { ...range, departmentId: departmentId || undefined, search: debouncedSearch.trim() || undefined };
            const [personal, people, meetings] = await Promise.all([
                isAdminArea ? null : getMyPenaltyReport(range),
                scope ? getPenaltySummary(params) : null,
                scope ? getPenaltyMeetingSummary(params) : null,
            ]);
            if (version !== loadVersion.current) return;
            setMine(personal?.data || null);
            setSummary(people?.data || null);
            setMeetingSummary(meetings?.data || null);
        } catch (err) {
            if (version === loadVersion.current) setError(err?.message || 'Không tải được dữ liệu.');
        } finally {
            if (version === loadVersion.current) setLoading(false);
        }
    }, [range, departmentId, debouncedSearch, isAdminArea, scope]);

    // Lọc ngay trên dữ liệu đã tải trong lúc chờ BE trả kết quả cho từ khoá mới.
    const searchPending = search !== debouncedSearch || loading;
    const searchedSummaryRows = useInstantFilter(summary?.rows, search, searchPending);
    const searchedMeetingRows = useInstantFilter(meetingSummary?.rows, search, searchPending);
    const [summaryFilter, setSummaryFilter] = useState('all');
    const [meetingFilter, setMeetingFilter] = useState('all');
    const summaryRows = useMemo(() => searchedSummaryRows.filter((r) => matchesCardFilter(r, summaryFilter)), [searchedSummaryRows, summaryFilter]);
    const meetingRows = useMemo(() => searchedMeetingRows.filter((r) => matchesCardFilter(r, meetingFilter)), [searchedMeetingRows, meetingFilter]);

    useEffect(() => {
        const t = setTimeout(load, 0);
        return () => { clearTimeout(t); loadVersion.current += 1; };
    }, [load]);

    const openDetail = async (row) => {
        setDetail({ loading: true, row });
        try {
            const res = await getUserPenaltyReport(row.userId, range);
            setDetail({ row, data: res?.data });
        } catch (err) {
            setDetail(null);
            setError(err?.message || 'Không tải được chi tiết.');
        }
    };

    const openMeetingDetail = async (row) => {
        setParticipantFilter('all');
        setMeetingDetail({ loading: true, row });
        try {
            const res = await getPenaltyMeetingDetail(row.meetingId, { departmentId: departmentId || undefined });
            setMeetingDetail({ row, data: res?.data });
        } catch (err) {
            setMeetingDetail(null);
            setError(err?.message || 'Không tải được chi tiết.');
        }
    };

    const exportMeetings = () => {
        if (!meetingSummary?.rows?.length) return;
        writeBook(meetingSummary.rows.map((r, idx) => ({
            'STT': idx + 1,
            'Mã cuộc họp': r.meetingCode || '',
            'Cuộc họp': r.title,
            'Ngày họp': fmtDate(r.startTime),
            'Bắt đầu': fmtTime(r.startTime),
            'Kết thúc': fmtTime(r.endTime),
            'Phòng': r.roomName || '',
            'Chủ trì': r.hostName || '',
            'Số được mời': r.invited,
            'Có mặt': r.present,
            'Đi trễ': r.late,
            'Về sớm': r.leftEarly,
            'Vắng mặt': r.absent,
            'Có lý do': r.excused,
            'Lý do chờ duyệt': r.pendingExcuses,
            'Tổng điểm trừ': r.totalPoints,
        })), 'Theo cuoc hop', `bao-cao-diem-danh-theo-cuoc-hop_${range.from}_${range.to}.xlsx`);
    };

    const exportMeetingDetail = () => {
        const d = meetingDetail?.data;
        if (!d?.items?.length) return;
        writeBook(d.items.map((i, idx) => ({
            'STT': idx + 1,
            'Họ tên': i.fullName,
            'Mã CB': i.employeeCode || '',
            'Email': i.email,
            'Đơn vị': i.departmentName || '',
            'Vào lần đầu': fmtDateTime(i.firstEntryTime ?? i.checkInTime),
            'Ra lần cuối': fmtDateTime(i.lastExitTime ?? i.checkOutTime),
            'Tình trạng': categoryText(i),
            'Lý do': excuseText(i),
            'Ghi chú': i.note || '',
            'Điểm': i.points,
        })), 'Chi tiet', `diem-danh_${d.meeting.meetingCode || d.meeting.id}_${ymd(new Date(d.meeting.startTime))}.xlsx`);
    };

    const exportUserDetail = () => {
        const d = detail?.data;
        if (!d?.items?.length) return;
        writeBook(d.items.map((i, idx) => ({
            'STT': idx + 1,
            'Ngày họp': fmtDate(i.startTime),
            'Mã cuộc họp': i.meetingCode || '',
            'Cuộc họp': i.title,
            'Tình trạng': categoryText(i),
            'Lý do': excuseText(i),
            'Điểm': i.points,
        })), 'Chi tiet', `diem-chuyen-can_${(detail.row.email || detail.row.userId).split('@')[0]}_${range.from}_${range.to}.xlsx`);
    };

    const exportExcel = () => {
        if (!summary?.rows?.length) return;
        const sheet = XLSX.utils.json_to_sheet(summary.rows.map((r, idx) => ({
            'STT': idx + 1,
            'Họ tên': r.fullName,
            'Email': r.email,
            'Đơn vị': r.departmentName || '',
            'Chức danh': r.positionTitle || '',
            'Số buổi họp': r.totalMeetings,
            'Có mặt': r.present,
            'Đi trễ': r.late,
            'Về sớm': r.leftEarly,
            'Vắng mặt': r.absent,
            'Có lý do': r.excused,
            'Lý do chờ duyệt': r.pendingExcuses,
            'Tổng điểm trừ': r.totalPoints,
        })));
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, sheet, 'Diem chuyen can cuoc hop');
        XLSX.writeFile(book, `diem-chuyen-can-cuoc-hop_${range.from}_${range.to}.xlsx`);
    };

    const summaryTitle = scope === 'school' ? 'Tổng hợp toàn trường' : 'Tổng hợp đơn vị';
    const tabs = useMemo(() => [
        ...(!isAdminArea ? [{ id: 'me', label: 'Của tôi', title: 'Của tôi', value: mine?.summary?.totalMeetings ?? '—', description: 'Số cuộc họp có điểm danh của bạn.', icon: Award }] : []),
        ...(scope ? [
            { id: 'meetings', label: 'Theo cuộc họp', title: 'Theo cuộc họp', value: meetingSummary?.totals?.meetings ?? meetingSummary?.rows?.length ?? '—', description: 'Cuộc họp trong bộ lọc hiện tại.', icon: CalendarDays },
            { id: 'summary', label: 'Theo nhân sự', name: `${summaryTitle} · Theo nhân sự`, title: 'Theo nhân sự', value: summary?.totals?.people ?? summary?.rows?.length ?? '—', description: scope === 'school' ? 'Phạm vi toàn trường.' : 'Phạm vi đơn vị.', icon: Users },
        ] : []),
    ], [isAdminArea, scope, summaryTitle, mine, summary, meetingSummary]);

    return (
        <div data-page-surface="wide" className={pageCls}>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-platinum-tint pb-5">
                <div className="min-w-0 flex-1">
                    <PageHeading as="h1" badge="Chuyên cần" icon={<Award className="w-6 h-6 text-action-blue" />} className="text-xl font-black text-midnight-indigo flex items-center gap-2">
                         Điểm chuyên cần cuộc họp
                    </PageHeading>
                    <p data-page-description className="text-xs text-slate-blue mt-1">
                        Tính các cuộc họp đã kết thúc có điểm danh. Lý do được duyệt = 0 điểm; chờ duyệt hoặc bị từ chối vẫn giữ điểm trừ.
                    </p>
                </div>
                {scope && (tab === 'summary' || tab === 'meetings') && (
                    <div className="shrink-0">
                        <ExportButton
                            onClick={tab === 'summary' ? exportExcel : exportMeetings}
                            disabled={tab === 'summary' ? !summary?.rows?.length : !meetingSummary?.rows?.length}
                        />
                    </div>
                )}
            </div>

            <FilterBar forceStandard variant="card" className="flex flex-wrap items-end gap-4">

                <div className="camai-filter-period-row">
                    <TimeRangeButtons label="Lọc nhanh" value={rangePreset} onChange={preset => {
                        setRangePreset(preset);
                        if (preset !== 'custom') setRange(presetRange(preset));
                    }} options={[["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"], ["year", "Năm"], ["custom", "Tùy chọn"]]} />
                    <div className="camai-filter-period-dates">
                        <FilterField label="Từ ngày">
                            <input type="date" value={range.from} max={range.to} onChange={event => {
                                if (!event.target.value) return;
                                setRangePreset('custom');
                                setRange({ ...range, from: event.target.value });
                            }} />
                        </FilterField>
                        <FilterField label="Đến ngày">
                            <input type="date" value={range.to} min={range.from} onChange={event => {
                                if (!event.target.value) return;
                                setRangePreset('custom');
                                setRange({ ...range, to: event.target.value });
                            }} />
                        </FilterField>
                    </div>
                </div>
            </FilterBar>

            {tabs.length > 1 && (
                // Chế độ xem dạng tab (thay cho 3 thẻ lớn) — số trên tab là số bản ghi của chế độ đó.
                <div className="flex flex-wrap border-b border-platinum-tint gap-1" role="group" aria-label="Chế độ xem điểm chuyên cần">
                    {tabs.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            aria-pressed={tab === t.id}
                            aria-label={t.name || t.label}
                            title={t.description}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 -mb-px border-b-2 text-sm font-semibold transition-colors ${tab === t.id ? 'border-action-blue text-action-blue' : 'border-transparent text-slate-blue hover:text-midnight-indigo'}`}
                        >
                            <t.icon className="w-4 h-4" aria-hidden="true" />
                            {t.label}
                            <span className={`min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center ${tab === t.id ? 'bg-blue-50 text-action-blue' : 'bg-cloud-mist text-slate-blue'}`}>
                                {loading ? '…' : t.value}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {error && <div data-ui-text="badge" className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">{error}</div>}
            {isAdminArea && scope === null && !loading && (
                <div className="p-6 text-center text-sm text-slate-blue bg-white rounded-2xl border border-platinum-tint">Bạn không có quyền xem bảng tổng hợp.</div>
            )}

            {tab === 'me' && mine && (
                <>
                    <SummaryCards s={mine.summary} selected={personalFilter} onSelect={setPersonalFilter} />
                    <MeetingRows key={`${range.from}:${range.to}:${personalFilter}`} items={personalItems} basePath={basePath}
                        emptyMessage={personalFilter === 'all' ? undefined : 'Không có cuộc họp phù hợp với bộ lọc đang chọn.'} />
                </>
            )}

            {tab === 'summary' && scope && (
                <div className="space-y-4">
                    <FilterBar forceStandard variant="card" className="flex flex-wrap items-center gap-2">
                        {scope === 'school' ? (
                            <FilterField label="Đơn vị"><FilterMultiSelect value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-platinum-tint bg-white">
                                <option value="">Tất cả đơn vị</option>
                                {summary?.departments?.map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
                            </FilterMultiSelect></FilterField>
                        ) : (
                            <span data-ui-text="badge" className="px-3 py-2 text-xs font-bold rounded-xl bg-cloud-mist text-midnight-indigo">{summary?.departments?.[0]?.departmentName}</span>
                        )}
                        <FilterField label="Tìm kiếm"><div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên, email" className="pl-8 pr-3 py-2 text-xs rounded-xl border border-platinum-tint w-56" />
                        </div></FilterField>
                    </FilterBar>
                    {summary?.totals && (
                        <SummaryCards s={{ ...summary.totals, totalMeetings: summary.totals.people }} label="Nhân sự" selected={summaryFilter} onSelect={setSummaryFilter} />
                    )}

                    {summary && (
                        <div className="bg-white rounded-2xl border border-platinum-tint overflow-x-auto">
                            <PaginatedCollection key={summaryFilter} items={summaryRows} itemLabel="nhân sự">
{(camaiPageItems, camaiStartIndex) => (
<ResponsiveTable className="w-full text-sm">
<colgroup>
<col style={{ width: '32%' }} />
<col style={{ width: '9%' }} />
<col style={{ width: '9%' }} />
<col style={{ width: '9%' }} />
<col style={{ width: '9%' }} />
<col style={{ width: '9%' }} />
<col style={{ width: '11%' }} />
<col style={{ width: '12%' }} />
</colgroup>
                                <thead className="bg-cloud-mist/50 text-[10px] uppercase text-slate-blue font-bold">
                                    <tr>
                                        <th className="px-4 py-3 text-left">Nhân sự</th>
                                        <th className="px-3 py-3 text-center">Số buổi</th>
                                        <th className="px-3 py-3 text-center">Có mặt</th>
                                        <th className="px-3 py-3 text-center">Đi trễ</th>
                                        <th className="px-3 py-3 text-center">Về sớm</th>
                                        <th className="px-3 py-3 text-center">Vắng</th>
                                        <th className="px-3 py-3 text-center">Có lý do</th>
                                        <th className="px-4 py-3 text-right">Tổng điểm</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-platinum-tint">
                                    {summaryRows.length === 0 ? (
                                        <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-blue text-sm">{summaryFilter === 'all' ? 'Không có dữ liệu trong khoảng thời gian này.' : FILTERED_EMPTY}</td></tr>
                                    ) : camaiPageItems.map((camaiRecord, camaiIndex) => ((r) => (
                                        <tr key={r.userId} onClick={() => openDetail(r)} className="hover:bg-cloud-mist/30 cursor-pointer">
                                            <td className="px-4 py-3">
                                                <p data-ui-text="primary" className="font-semibold text-sm text-midnight-indigo">{r.fullName}</p>
                                                <p data-ui-text="secondary" className="text-xs text-slate-blue mt-0.5">{r.departmentName || 'Chưa cung cấp'}{r.positionTitle ? ` • ${r.positionTitle}` : ''}</p>
                                            </td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-midnight-indigo">{r.totalMeetings}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-midnight-indigo">{r.present}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-amber-700">{r.late || '-'}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-orange-700">{r.leftEarly || '-'}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-rose-700">{r.absent || '-'}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-sky-700">
                                                {r.excused || '-'}
                                                {r.pendingExcuses > 0 && <span data-ui-text="secondary" className="block text-[11px] font-medium text-amber-600">{r.pendingExcuses} chờ duyệt</span>}
                                            </td>
                                            <td className={`px-4 py-3 text-right text-sm font-bold tabular-nums ${pointsCls(r.totalPoints)}`}>{fmtPoints(r.totalPoints)}</td>
                                        </tr>
                                    ))(camaiRecord, camaiStartIndex + camaiIndex, (summaryRows)))}
                                </tbody>
                                {summaryRows.length > 0 && (
                                    <tfoot className="bg-cloud-mist/40 text-sm font-bold text-midnight-indigo">
                                        <tr>
                                            <td className="px-4 py-3">Tổng ({summary.totals.people} người)</td>
                                            <td className="px-3 py-3 text-center tabular-nums">{(summaryRows || []).reduce((n, row) => n + Number(row.totalMeetings || 0), 0)}</td>
                                            <td className="px-3 py-3 text-center tabular-nums">{(summaryRows || []).reduce((n, row) => n + Number(row.present || 0), 0)}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-amber-700">{summary.totals.late}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-orange-700">{summary.totals.leftEarly}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-rose-700">{summary.totals.absent}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-sky-700">{summary.totals.excused}</td>
                                            <td className={`px-4 py-3 text-right text-sm font-bold tabular-nums ${pointsCls(summary.totals.totalPoints)}`}>{fmtPoints(summary.totals.totalPoints)}</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </ResponsiveTable>
)}
</PaginatedCollection>
                        </div>
                    )}
                </div>
            )}

            {tab === 'meetings' && scope && (
                <div className="space-y-4">
                    <FilterBar forceStandard variant="card" className="flex flex-wrap items-center gap-2">
                        {scope === 'school' ? (
                            <FilterField label="Đơn vị"><FilterMultiSelect value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-platinum-tint bg-white">
                                <option value="">Tất cả đơn vị</option>
                                {meetingSummary?.departments?.map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
                            </FilterMultiSelect></FilterField>
                        ) : (
                            <span data-ui-text="badge" className="px-3 py-2 text-xs font-bold rounded-xl bg-cloud-mist text-midnight-indigo">{meetingSummary?.departments?.[0]?.departmentName}</span>
                        )}
                        <FilterField label="Tìm kiếm"><div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên, mã cuộc họp" className="pl-8 pr-3 py-2 text-xs rounded-xl border border-platinum-tint w-56" />
                        </div></FilterField>
                    </FilterBar>
                    {meetingSummary?.totals && (
                        <SummaryCards s={{ ...meetingSummary.totals, totalMeetings: meetingSummary.totals.meetings }} label="Cuộc họp" selected={meetingFilter} onSelect={setMeetingFilter} />
                    )}
                    {scope === 'unit' && (
                        <p data-ui-text="secondary" className="text-[11px] text-slate-blue">Số liệu chỉ tính thành viên thuộc đơn vị của bạn.</p>
                    )}

                    {meetingSummary && (
                        <div className="bg-white rounded-2xl border border-platinum-tint overflow-x-auto">
                            <PaginatedCollection key={meetingFilter} items={meetingRows} itemLabel="cuộc họp">
{(camaiPageItems, camaiStartIndex) => (
<ResponsiveTable className="w-full text-sm">
<colgroup>
<col style={{ width: '25%' }} />
<col style={{ width: '15%' }} />
<col style={{ width: '8%' }} />
<col style={{ width: '8%' }} />
<col style={{ width: '8%' }} />
<col style={{ width: '8%' }} />
<col style={{ width: '8%' }} />
<col style={{ width: '9%' }} />
<col style={{ width: '11%' }} />
</colgroup>
                                <thead className="bg-cloud-mist/50 text-[10px] uppercase text-slate-blue font-bold">
                                    <tr>
                                        <th className="px-4 py-3 text-left">Cuộc họp</th>
                                        <th className="px-3 py-3 text-left">Thời gian</th>
                                        <th className="px-3 py-3 text-center">Được mời</th>
                                        <th className="px-3 py-3 text-center">Có mặt</th>
                                        <th className="px-3 py-3 text-center">Đi trễ</th>
                                        <th className="px-3 py-3 text-center">Về sớm</th>
                                        <th className="px-3 py-3 text-center">Vắng</th>
                                        <th className="px-3 py-3 text-center">Có lý do</th>
                                        <th className="px-4 py-3 text-right">Tổng điểm</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-platinum-tint">
                                    {meetingRows.length === 0 ? (
                                        <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-blue text-sm">{meetingFilter === 'all' ? 'Không có cuộc họp nào có điểm danh trong khoảng thời gian này.' : FILTERED_EMPTY}</td></tr>
                                    ) : camaiPageItems.map((camaiRecord, camaiIndex) => ((r) => (
                                        <tr key={r.meetingId} onClick={() => openMeetingDetail(r)} className="hover:bg-cloud-mist/30 cursor-pointer">
                                            <td className="px-4 py-3">
                                                <p data-ui-text="primary" className="font-semibold text-sm text-midnight-indigo">{r.title}<PhaseBadge phase={r.phase} /></p>
                                                <p data-ui-text="secondary" className="text-xs text-slate-blue mt-0.5">{[r.roomName, r.hostName && `Chủ trì: ${r.hostName}`].filter(Boolean).join(' • ')}</p>
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap text-sm text-midnight-indigo">
                                                {fmtDate(r.startTime)}
                                                <span data-ui-text="secondary" className="block text-xs text-slate-blue">{fmtTime(r.startTime)}{r.endTime ? ` – ${fmtTime(r.endTime)}` : ''}</span>
                                            </td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-midnight-indigo">{r.invited}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-midnight-indigo">{r.present}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-amber-700">{r.late || '-'}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-orange-700">{r.leftEarly || '-'}</td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-rose-700">
                                                {r.absent || '-'}
                                                {isLive(r.phase) && (r.notArrived > 0 || r.upcoming > 0) && <span data-ui-text="secondary" className="block text-[11px] font-medium text-slate-blue">{r.phase === 'upcoming' ? `${r.upcoming} chưa diễn ra` : `${r.notArrived} chưa đến`}</span>}
                                            </td>
                                            <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums text-sky-700">
                                                {r.excused || '-'}
                                                {r.pendingExcuses > 0 && <span data-ui-text="secondary" className="block text-[11px] font-medium text-amber-600">{r.pendingExcuses} chờ duyệt</span>}
                                            </td>
                                            <td className={`px-4 py-3 text-right text-sm font-bold tabular-nums ${isLive(r.phase) ? 'text-slate-blue' : pointsCls(r.totalPoints)}`} title={isLive(r.phase) ? LIVE_POINTS_HINT : undefined}>{isLive(r.phase) ? '—' : fmtPoints(r.totalPoints)}</td>
                                        </tr>
                                    ))(camaiRecord, camaiStartIndex + camaiIndex, (meetingRows)))}
                                </tbody>
                                {meetingRows.length > 0 && (
                                    <tfoot className="bg-cloud-mist/40 text-sm font-bold text-midnight-indigo">
                                        <tr>
                                            <td className="px-4 py-3">Tổng ({meetingSummary.totals.meetings} cuộc họp)</td>
                                            <td />
                                            <td className="px-3 py-3 text-center tabular-nums">{meetingSummary.totals.invited}</td>
                                            <td className="px-3 py-3 text-center tabular-nums">{(meetingRows || []).reduce((n, row) => n + Number(row.present || 0), 0)}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-amber-700">{meetingSummary.totals.late}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-orange-700">{meetingSummary.totals.leftEarly}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-rose-700">{meetingSummary.totals.absent}</td>
                                            <td className="px-3 py-3 text-center tabular-nums text-sky-700">{meetingSummary.totals.excused}</td>
                                            <td className={`px-4 py-3 text-right text-sm font-bold tabular-nums ${pointsCls(meetingSummary.totals.totalPoints)}`}>{fmtPoints(meetingSummary.totals.totalPoints)}</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </ResponsiveTable>
)}
</PaginatedCollection>
                        </div>
                    )}
                </div>
            )}

            {/* Đang tìm kiếm thì không chèn dòng này (tránh trang dài ra rồi co lại). */}
            {loading && !search.trim() && <LoadingState compact label="Đang tải..." />}

            {meetingDetail && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-[16px] sm:p-[24px] bg-slate-950/60 backdrop-blur-sm" onClick={() => setMeetingDetail(null)}>
                    <div className="bg-cloud-mist rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto p-[16px] sm:p-[48px] space-y-4" onClick={(e) => e.stopPropagation()}>
                        <DialogHead
                            title={meetingDetail.row.title}
                            subtitle={<>
                                {fmtDateTime(meetingDetail.row.startTime)}
                                {meetingDetail.row.roomName ? ` • ${meetingDetail.row.roomName}` : ''}
                                {meetingDetail.data?.meeting?.hostName ? ` • Chủ trì: ${meetingDetail.data.meeting.hostName}` : ''}
                                {meetingDetail.data?.meeting?.secretaryName ? ` • Thư ký: ${meetingDetail.data.meeting.secretaryName}` : ''}
                            </>}
                            onClose={() => setMeetingDetail(null)}
                        >
                            <ExportButton onClick={exportMeetingDetail} disabled={!meetingDetail.data?.items?.length} />
                            <Link to={`${basePath}/meeting/${meetingDetail.row.meetingId}`} className="px-3 py-2 text-xs font-bold rounded-xl border border-platinum-tint bg-white hover:bg-cloud-mist">Mở cuộc họp</Link>
                        </DialogHead>
                        {meetingDetail.loading ? (
                            <LoadingState compact label="Đang tải..." />
                        ) : (
                            <>
                                <SummaryCards s={{ ...meetingDetail.data.summary, totalMeetings: meetingDetail.data.items.length }} label="Được mời" compact selected={participantFilter} onSelect={value => setParticipantFilter(current => current === value ? 'all' : value)} />
                                <ParticipantRows key={`${meetingDetail.row.meetingId}-${participantFilter}`} items={meetingDetail.data.items.filter(item =>
                                    participantFilter === 'all' || (participantFilter === 'deducted' ? Number(item.points) < 0 : item.category === participantFilter))} />
                            </>
                        )}
                    </div>
                </div>,
                document.body
            )}

            {detail && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-[16px] sm:p-[24px] bg-slate-950/60 backdrop-blur-sm" onClick={() => setDetail(null)}>
                    <div className="bg-cloud-mist rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto p-[16px] sm:p-[48px] space-y-4" onClick={(e) => e.stopPropagation()}>
                        <DialogHead
                            title={detail.row.fullName}
                            subtitle={<>{detail.row.departmentName} • {fmtDate(range.from)} – {fmtDate(range.to)}</>}
                            onClose={() => setDetail(null)}
                        >
                            <ExportButton onClick={exportUserDetail} disabled={!detail.data?.items?.length} />
                        </DialogHead>
                        {detail.loading ? (
                            <LoadingState compact label="Đang tải..." />
                        ) : (
                            <>
                                <SummaryCards s={detail.data.summary} compact />
                                <MeetingRows items={detail.data.items} basePath={basePath} />
                            </>
                        )}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default AttendancePenaltyReport;
