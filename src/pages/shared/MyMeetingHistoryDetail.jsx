import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Search } from 'lucide-react';
import { get } from '../../utils/request';
import PageHeading from '../../components/common/PageHeading';
import RefreshButton from '../../components/common/RefreshButton';
import LoadingState from '../../components/common/LoadingState';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import { ParticipantRows } from './AttendancePenaltyReport';
import ReportExportAction from '../../components/common/ReportExportAction';
import { downloadReport } from '../../utils/exportExcel';
import { buildMeetingHistoryDetailReport } from '../../utils/attendanceExport';
import { matchesSearch } from '../../hooks/useInstantSearch';
import { pageCls } from '../../components/common/uiClasses';

const time = value => value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa ghi nhận';
export default function MyMeetingHistoryDetail() {
    const { id } = useParams();
    const { pathname } = useLocation();
    const basePath = `/${pathname.split('/')[1]}`;
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const version = useRef(0);
    const load = useCallback(async () => {
        const current = ++version.current;
        setLoading(true); setError(''); setData(null);
        try {
            const result = await get(`/attendance/penalty-report/my-meetings/${id}`, { skipToast: true });
            if (current !== version.current) return false;
            setData(result.data); return true;
        } catch (err) {
            if (current === version.current) setError(err?.message || 'Không tải được lịch sử cuộc họp.');
            return false;
        } finally { if (current === version.current) setLoading(false); }
    }, [id]);
    useEffect(() => { setSearch(''); load(); return () => { version.current += 1; }; }, [load]);
    const people = (data?.items || []).filter(item => !data.canViewAll || matchesSearch({ fullName: item.fullName, email: item.email, employeeCode: item.employeeCode }, search));
    return <div className={pageCls} data-page-surface="wide">
        <Link to={`${basePath}/meeting-history`} className="inline-flex items-center gap-2 text-sm font-semibold text-action-blue"><ArrowLeft className="w-4 h-4" />Lịch sử cuộc họp</Link>
        <div className="flex items-start justify-between gap-3">
            <PageHeading as="h1" badge="Cuộc họp" icon={<CalendarDays className="w-5 h-5" />}>Chi tiết lịch sử cuộc họp</PageHeading>
            <div className="flex flex-shrink-0 items-center gap-2">
                <ReportExportAction forceStandard format="xlsx" label="Xuất Excel" disabled={loading || !people.length}
                    onClick={() => downloadReport(buildMeetingHistoryDetailReport({ meeting: data.meeting, items: people }))}
                    filterSummary={[search.trim() ? `Tìm kiếm: ${search.trim()}` : 'Tình trạng điểm danh và các lượt ra vào.']} />
                <RefreshButton busy={loading} onClick={load} />
            </div>
        </div>
        {loading ? <LoadingState /> : error ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p> : data && <>
            <section className="rounded-2xl border border-platinum-tint bg-white p-5 space-y-4">
                <h2 className="font-bold text-midnight-indigo break-words">{data.meeting.title}</h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm text-slate-blue">
                    {[['Bắt đầu', time(data.meeting.startTime)], ['Kết thúc', time(data.meeting.endTime)], ['Phòng', data.meeting.roomName || 'Chưa gắn phòng'], ['Chủ trì', data.meeting.hostName || 'Chưa cung cấp']].map(([label, value]) => <div key={label}><dt className="text-xs font-semibold mb-1">{label}</dt><dd>{value}</dd></div>)}
                </dl>
                {data.meeting.status === 'cancelled' ? <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Cuộc họp đã hủy.</p> : data.meeting.attendanceEnabled === false && <p className="text-sm text-slate-blue">Cuộc họp không bật điểm danh.</p>}
            </section>
            {data.canViewAll && <FilterBar forceStandard className="flex flex-wrap gap-3" variant="card">
                <FilterField label="Tìm người tham dự"><div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-blue" aria-hidden="true" /><input className="w-full rounded-xl border border-platinum-tint py-2 pl-9 pr-3 text-sm" placeholder="Họ tên, email hoặc mã nhân viên..." value={search} onChange={e => setSearch(e.target.value)} /></div></FilterField>
            </FilterBar>}
            {/* Giống chi tiết báo cáo điểm chuyên cần: vào lần đầu, ra lần cuối, tình trạng, lý do, điểm + lịch sử ra/vào (ảnh, camera). */}
            {(() => {
                if (!data.canViewAll && people.length) return <section className="space-y-3">
                    <h3 className="text-sm font-bold text-midnight-indigo">Ghi nhận của bạn</h3>
                    <p className="text-xs text-slate-blue">Tình trạng điểm danh và các lượt camera nhận diện bạn quanh phòng họp (camera trong phòng và hành lang gần phòng), từ 30 phút trước giờ bắt đầu đến 15 phút sau giờ kết thúc.</p>
                    <ParticipantRows items={people} alwaysShowHistory showPoints={data.meeting.status !== 'cancelled'} />
                </section>;
                if (!people.length) return <p className="rounded-xl border border-platinum-tint bg-white p-5 text-sm text-slate-blue">Không có lịch sử phù hợp.</p>;
                return <ParticipantRows items={people} alwaysShowHistory={people.length === 1} showPoints={data.meeting.status !== 'cancelled'} />;
            })()}
        </>}
    </div>;
}
