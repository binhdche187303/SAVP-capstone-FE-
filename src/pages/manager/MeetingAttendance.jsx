import LoadingState from '../../components/common/LoadingState';
import PageHeading from '../../components/common/PageHeading';
import CalendarRangePresets from '../../components/common/CalendarRangePresets';
import FilterBar from '../../components/common/FilterBar';
import PaginationFooter, { PaginationRegion } from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import { Activity, AlertTriangle, ArrowLeft, Calendar, Clock, Search, Users, MapPin, ArrowRight } from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import { getMeetings } from '../../service/businessAdminServices';
import MeetingPresenceIVSS from '../../components/meeting/MeetingPresenceIVSS';
import AttendanceListExportButton from '../../components/meeting/AttendanceListExportButton';
import useRefreshState from '../../hooks/useRefreshState';

// "09:00 – 11:00 · 09/12/2026" khi cùng ngày; khác ngày giữ đủ ngày giờ hai đầu.
const formatTimeRange = (startIso, endIso) => {
    if (!startIso) return '—';
    const opt = { timeZone: 'Asia/Ho_Chi_Minh' };
    const s = new Date(startIso), e = endIso ? new Date(endIso) : null;
    const time = d => d.toLocaleTimeString('vi-VN', { ...opt, hour: '2-digit', minute: '2-digit' });
    const date = d => d.toLocaleDateString('vi-VN', { ...opt, day: '2-digit', month: '2-digit', year: 'numeric' });
    if (Number.isNaN(s.getTime())) return '—';
    if (!e || Number.isNaN(e.getTime())) return `${time(s)} · ${date(s)}`;
    return date(s) === date(e) ? `${time(s)} – ${time(e)} · ${date(s)}` : `${time(s)} ${date(s)} – ${time(e)} ${date(e)}`;
};

const formatDateTime = (iso) => {
    if (!iso) return '—';
    try {
        const d = new Date(iso);
        return d.toLocaleString('vi-VN', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
            timeZone: 'Asia/Ho_Chi_Minh',
        });
    } catch { return '—'; }
};

const toLocalDateStr = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const MeetingAttendance = () => {
    const [ITEMS_PER_PAGE, setItemsPerPage] = useState(10);
    const [totalItems, setTotalItems] = useState(undefined);
    const now = new Date();
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [meetings, setMeetings] = useState([]);
    const [loading, setLoading] = useState(true);
    const { initialLoading } = useRefreshState(loading);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [fromDate, setFromDate] = useState(toLocalDateStr(firstOfMonth));
    const [toDate, setToDate] = useState(toLocalDateStr(now));
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const [selectedMeeting, setSelectedMeeting] = useState(null);

    const fetchMeetings = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = {
                status: 'completed',
                page,
                limit: ITEMS_PER_PAGE,
            };
            // BE so sanh start_time >= from / <= to theo dung timestamp truyen len
            // (khong tu suy ra ca ngay) — phai gui du gio, neu khong "to" se bi hieu
            // la 00:00:00 va cat mat toan bo cuoc hop trong ngay hom do.
            if (fromDate) params.from = `${fromDate}T00:00:00+07:00`;
            if (toDate) params.to = `${toDate}T23:59:59+07:00`;
            if (search.trim()) params.search = search.trim();

            const res = await getMeetings(params);
            if (res?.success) {
                setMeetings(res.data?.items || res.data || []);
                const meta = res.data?.meta || res.meta;
                setTotalItems(meta?.total ?? res.data?.total);
                if (meta?.totalPages) setTotalPages(meta.totalPages);
                else if (meta?.total && meta?.limit) setTotalPages(Math.ceil(meta.total / meta.limit));
                else setTotalPages(1);
            } else {
                throw new Error(res?.message || 'Không thể tải danh sách cuộc họp.');
            }
        } catch (err) {
            setError(err.message || 'Lỗi hệ thống khi tải danh sách cuộc họp.');
        } finally {
            setLoading(false);
        }
    }, [fromDate, toDate, search, page, ITEMS_PER_PAGE]);

    useEffect(() => {
        fetchMeetings();
    }, [fetchMeetings]);

    const handleSearch = (e) => {
        e.preventDefault();
        setPage(1);
        fetchMeetings();
    };

    if (selectedMeeting) {
        return (
            <div data-page-surface="wide" className="p-6 space-y-5">
                <button
                    onClick={() => setSelectedMeeting(null)}
                    className="inline-flex items-center gap-2 text-sm font-bold text-slate-blue hover:text-midnight-indigo transition-colors"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Quay lại danh sách
                </button>

                <div className="bg-white rounded-2xl border border-platinum-tint p-5 shadow-sm-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-1">
                        <h2 className="text-base font-bold text-midnight-indigo">{selectedMeeting.title || selectedMeeting.name || 'Cuộc họp'}</h2>
                        <span data-ui-text="badge" className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            Đã kết thúc
                        </span>
                    </div>
                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-blue mt-1">
                        <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {formatDateTime(selectedMeeting.startTime || selectedMeeting.start_time)}
                            {' – '}
                            {formatDateTime(selectedMeeting.endTime || selectedMeeting.end_time)}
                        </span>
                        {(selectedMeeting.room?.name || selectedMeeting.roomName) && (
                            <span className="flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                {selectedMeeting.room?.name || selectedMeeting.roomName}
                            </span>
                        )}
                    </div>
                </div>

                <MeetingPresenceIVSS
                    meetingId={selectedMeeting.id}
                    meetingStartTime={selectedMeeting.startTime || selectedMeeting.start_time}
                    meetingEndTime={selectedMeeting.endTime || selectedMeeting.end_time}
                    roomName={selectedMeeting.room?.name || selectedMeeting.roomName}
                />
            </div>
        );
    }

    return (
        <div data-page-surface="wide" className="p-6 space-y-5">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <PageHeading as="h1" badge="Chuyên cần" icon={<Activity className="w-5 h-5 text-action-blue" />} className="text-xl font-bold text-midnight-indigo flex items-center gap-2">
                        Chuyên cần phòng ban
                    </PageHeading>
                </div>
            </div>

            {/* Filters */}
            <FilterBar as="form" variant="card" onSubmit={handleSearch} className="bg-white rounded-2xl border border-platinum-tint p-4 shadow-sm flex flex-wrap gap-3 items-end">

                <div data-filter-search className="camai-filter-field">
                    <label className="text-[10px] font-bold text-slate-blue uppercase tracking-wide">Tìm kiếm</label>
                    <div className="relative">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Tên cuộc họp..."
                            className="w-full pl-9 pr-4 py-2 border border-platinum-tint rounded-xl text-xs focus:outline-none focus:border-action-blue bg-cloud-mist/20"
                        />
                        <Search className="w-4 h-4 text-slate-blue absolute left-3 top-2.5" />
                    </div>
                </div>
                <button data-filter-action
                    type="submit"
                    className="px-4 py-2 bg-action-blue hover:bg-action-blue/90 text-white text-xs font-bold rounded-xl transition-all shadow-sm active:scale-95"
                >
                    Áp dụng
                </button>

                <div className="camai-filter-period-row">
                    <CalendarRangePresets from={fromDate} to={toDate} onChange={range => { setFromDate(range.from); setToDate(range.to); setPage(1); }} />
                    <div className="camai-filter-period-dates">
                        <div className="camai-filter-field">
                            <label className="text-[10px] font-bold text-slate-blue uppercase tracking-wide">Từ ngày</label>
                            <input
                                type="date"
                                value={fromDate}
                                onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                                className="px-3 py-2 border border-platinum-tint rounded-xl text-xs focus:outline-none focus:border-action-blue bg-cloud-mist/20"
                            />
                        </div>
                        <div className="camai-filter-field">
                            <label className="text-[10px] font-bold text-slate-blue uppercase tracking-wide">Đến ngày</label>
                            <input
                                type="date"
                                value={toDate}
                                onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                                className="px-3 py-2 border border-platinum-tint rounded-xl text-xs focus:outline-none focus:border-action-blue bg-cloud-mist/20"
                            />
                        </div>
                    </div>
                </div>
            </FilterBar>

            {/* Meeting list */}
            <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm-2 overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-platinum-tint bg-cloud-mist/10 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="w-full sm:w-auto min-w-0 text-sm font-bold text-midnight-indigo uppercase tracking-wide">
                        Danh sách cuộc họp đã kết thúc
                    </h3>
                    <div className="flex flex-shrink-0 items-center gap-2">
                    <AttendanceListExportButton from={fromDate} to={toDate} search={search} />
                    <RefreshButton
                        onClick={() => { setPage(1); fetchMeetings(); }}
                        title="Làm mới"
                        busy={loading}
                    />
                    </div>
                </div>

                {initialLoading ? (
                    <div className="p-8 flex flex-col items-center gap-3"><LoadingState compact label="Đang tải danh sách cuộc họp..." /></div>
                ) : error ? (
                    <div className="p-8 flex flex-col items-center gap-3 text-center">
                        <AlertTriangle className="w-8 h-8 text-red-500" />
                        <p data-ui-text="primary" className="text-xs text-red-700 font-semibold">{error}</p>
                        <button onClick={fetchMeetings} className="text-xs font-bold text-action-blue hover:underline">Thử lại</button>
                    </div>
                ) : meetings.length === 0 ? (
                    <div className="p-10 flex flex-col items-center gap-2 text-center">
                        <Calendar className="w-10 h-10 text-steel-gray" />
                        <p className="text-sm font-semibold text-midnight-indigo">Không có cuộc họp nào</p>
                        <p className="text-xs text-slate-blue">Thử thay đổi bộ lọc ngày hoặc từ khoá tìm kiếm</p>
                    </div>
                ) : (
                    <>
                        <div className="divide-y divide-platinum-tint">
                            {meetings.map((m) => (
                                <div
                                    key={m.id}
                                    className="px-4 sm:px-5 py-4 hover:bg-cloud-mist/30 transition-colors flex flex-wrap sm:flex-nowrap items-start gap-x-3 gap-y-3 sm:gap-4"
                                >
                                    {/* Left accent */}
                                    <div className="w-1 self-stretch rounded-full bg-purple-300 flex-shrink-0 mt-0.5" />

                                    {/* Content */}
                                    <div className="flex-1 min-w-0 space-y-2">
                                        {/* Title row */}
                                        <div className="flex items-start justify-between gap-3">
                                            <p data-ui-text="primary" className="text-sm font-bold text-midnight-indigo leading-snug">
                                                {m.title || m.name || 'Cuộc họp không tên'}
                                            </p>
                                        </div>

                                        {/* Time */}
                                        <div data-ui-text="secondary" className="flex items-center gap-1.5 text-[11px] text-slate-blue font-medium">
                                            <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                                            <span>{formatTimeRange(m.startTime || m.start_time, m.endTime || m.end_time)}</span>
                                        </div>

                                        {/* Badges */}
                                        <div className="flex flex-wrap gap-2">
                                            {(m.room?.name || m.roomName) && (
                                                <span data-ui-text="badge" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                                                    <MapPin className="w-3 h-3" />
                                                    {m.room?.name || m.roomName}
                                                </span>
                                            )}
                                            {(m.participantCount != null || m.participants?.length != null) && (
                                                <span data-ui-text="badge" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-50 text-slate-600 border border-slate-100">
                                                    <Users className="w-3 h-3" />
                                                    {m.participantCount ?? m.participants?.length} người tham dự
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* CTA */}
                                    <div className="w-full sm:w-auto flex-shrink-0 sm:self-center pl-4 sm:pl-0 flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2">
                                        <span data-ui-text="badge" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                            Đã kết thúc
                                        </span>
                                        <button data-ui-text="action"
                                            onClick={() => setSelectedMeeting(m)}
                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-action-blue/10 hover:bg-action-blue text-action-blue hover:text-white text-[11px] font-bold border border-action-blue/20 hover:border-action-blue transition-all active:scale-95"
                                        >
                                            Xem chuyên cần
                                            <ArrowRight className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Pagination */}

                    </>
                )}
{<PaginationRegion legacyVisible={totalPages > 1}><PaginationFooter
                                currentPage={page}
                                totalItems={totalItems}
                                visibleCount={meetings.length}
                                pageSize={ITEMS_PER_PAGE}
                                onPageSizeChange={size => { setItemsPerPage(size); setPage(1); }}
                                totalPages={totalPages}
                                onPageChange={setPage}
                                itemLabel={"cuộc họp"}
                                loading={loading}
                            /></PaginationRegion>}
            </div>
        </div>
    );
};

export default MeetingAttendance;
