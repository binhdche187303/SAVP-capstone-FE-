import PageHeading from '../../components/common/PageHeading';
import CalendarRangePresets from '../../components/common/CalendarRangePresets';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import ReportActions from '../../components/common/ReportActions';
import ReportExportAction from '../../components/common/ReportExportAction';
import KpiTiles from '../../components/report/KpiTiles';
import FilterBar, { FilterField } from '../../components/common/FilterBar';
import PaginationFooter from '../../components/common/PaginationFooter';
import RefreshButton from '../../components/common/RefreshButton';
import { useEffect, useMemo, useState } from 'react';
import { Clock3, Download, ShieldCheck, Users } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { getCampusPresence } from '../../service/campusService';

const statusClass = {
    present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    left: 'bg-blue-50 text-action-blue border-blue-200',
    none: 'bg-slate-100 text-slate-blue border-platinum-tint'
};

const EMPTY = { summary: { present: 0, arrivals: 0, people: 0, totalMinutes: 0 }, rows: [] };

const formatTime = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const formatDateTime = (iso) => `${formatTime(iso)} ${new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;

const personStatus = (person) => {
    if (person.isPresent) return { state: 'present', text: 'Đang có mặt' };
    if (person.lastDirection === 'leave') return { state: 'left', text: 'Đã ra cổng' };
    return { state: 'none', text: 'Không còn ghi nhận' };
};

const exportPresenceCsv = (rows, fromDate, toDate) => {
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
        ['Họ tên', 'Mã', 'Vai trò', 'Trạng thái', 'Lần đầu', 'Lần cuối', 'Nơi thấy cuối', 'Biển số', 'Số lần ghi nhận', 'Số ngày', 'Thời gian hiện diện (phút)'],
        ...rows.map((p) => [
            p.fullName, p.employeeCode, p.roleName, personStatus(p).text,
            formatDateTime(p.firstSeen), formatDateTime(p.lastSeen), p.lastLocation, p.plateNumber,
            p.sightings, p.days, p.minutes,
        ]),
    ];
    const csv = lines.map((line) => line.map(cell).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hien-dien-khuon-vien-${fromDate}_${toDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
};

const todayKey = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const formatDate = (date) => date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
});

const formatMinutes = (minutes) => {
    const safeMinutes = Math.max(0, Math.round(minutes || 0));
    const hours = Math.floor(safeMinutes / 60);
    const mins = safeMinutes % 60;
    if (!hours) return `${mins} phút`;
    if (!mins) return `${hours} giờ`;
    return `${hours} giờ ${mins} phút`;
};

const GatePresenceManagement = () => {
    const [data, setData] = useState(EMPTY);
    const [fromDate, setFromDate] = useState(todayKey);
    const [toDate, setToDate] = useState(todayKey);
    const [reloadCount, setReloadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setLoadError('');
        setData(EMPTY);
        getCampusPresence({ from: fromDate, to: toDate }, { skipToast: true })
            .then(res => {
                if (!active) return;
                if (!res?.success) { setLoadError(res?.message || 'Không tải được dữ liệu hiện diện trong khoảng ngày đã chọn.'); return; }
                setData({ summary: res.data?.summary || EMPTY.summary, rows: Array.isArray(res.data?.rows) ? res.data.rows : [] });
                setPage(1);
            })
            .catch(() => { if (active) setLoadError('Không tải được dữ liệu hiện diện trong khoảng ngày đã chọn.'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [fromDate, toDate, reloadCount]);

    const { summary, rows } = data;
    const multiDay = fromDate !== toDate;
    const rangeLabel = `${formatDate(new Date(`${fromDate}T00:00:00`))} - ${formatDate(new Date(`${toDate}T00:00:00`))}`;
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pageStart = (safePage - 1) * pageSize;
    const paginatedRows = rows.slice(pageStart, pageStart + pageSize);
    const kpiItems = [
        { key: 'present', label: 'Đang có mặt', value: summary.present, icon: Users, tone: 'blue', loading },
        { key: 'entries', label: 'Lượt đến trường', value: summary.arrivals, icon: ShieldCheck, tone: 'green', loading },
        { key: 'people', label: 'Người có dữ liệu hiện diện', value: summary.people, icon: Clock3, tone: 'amber', loading },
        { key: 'duration', label: 'Tổng thời gian quy đổi', value: formatMinutes(summary.totalMinutes), icon: Clock3, tone: 'slate', compactValue: true, loading },
    ];

    const presenceChartData = useMemo(() => {
        const grouped = rows.reduce((acc, person) => {
            if (!person.minutes) return acc;
            const role = person.roleName || 'Khác';
            acc[role] = (acc[role] || 0) + person.minutes;
            return acc;
        }, {});
        const roleOrder = ['Sinh viên', 'Giảng viên', 'Nhân viên', 'Bảo vệ', 'Khác'];
        return Object.entries(grouped)
            .sort(([roleA], [roleB]) => {
                const indexA = roleOrder.indexOf(roleA);
                const indexB = roleOrder.indexOf(roleB);
                return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB);
            })
            .map(([role, minutes]) => ({
                name: role,
                minutes
            }));
    }, [rows]);

    useEffect(() => {
        if (page > totalPages) setPage(totalPages);
    }, [page, totalPages]);

    return (
        <div className="space-y-5 animate-fade-in-up">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                    <PageHeading as="h1" badge="Hiện diện" icon={<Clock3 className="w-5 h-5 text-action-blue" />} className="text-xl font-bold text-midnight-indigo flex items-center gap-2">
                        Quản lý hiện diện khuôn viên
                    </PageHeading>
                    <p data-page-description className="text-xs text-slate-blue mt-1">Tính theo mọi camera nhận diện khuôn mặt và lượt qua cổng: mỗi ngày, lần ghi nhận đầu là giờ đến, lần cuối là giờ về.</p>
                </div>
                <ReportActions className="max-sm:!self-start">
                    <ReportExportAction format="csv" initialRange={{ from: fromDate, to: toDate }} filterSummary={['Hiện diện theo từng người trong khoảng ngày đang chọn.']} label="Xuất báo cáo" type="button" disabled={loading || Boolean(loadError) || !rows.length} disabledReason={loading ? 'Đang tải dữ liệu. Vui lòng chờ.' : loadError ? 'Không tải được dữ liệu. Vui lòng làm mới rồi thử lại.' : undefined} onClick={() => exportPresenceCsv(rows, fromDate, toDate)} legacyClassName="px-3 py-2 rounded-xl border border-blue-200 text-action-blue bg-blue-50 text-xs font-bold flex items-center gap-2">
                        <Download className="w-4 h-4" /> Xuất báo cáo
                    </ReportExportAction>
                    <RefreshButton
                        type="button"
                        busy={loading}
                        onClick={() => { setReloadCount(value => value + 1); setPage(1); }}
                    />
                </ReportActions>
            </div>

            <FilterBar variant="card" data-filter-grid className="grid gap-4">

                <div className="camai-filter-period-row">
                    <CalendarRangePresets from={fromDate} to={toDate} onChange={range => { setFromDate(range.from); setToDate(range.to); setPage(1); }} />
                    <div className="camai-filter-period-dates">
                        <FilterField label="Từ ngày">
                            <input
                                type="date"
                                value={fromDate}
                                max={toDate}
                                onChange={(event) => { if (event.target.value) { setFromDate(event.target.value); setPage(1); } }}
                                className="w-full"
                            />
                        </FilterField>
                        <FilterField label="Đến ngày">
                            <input
                                type="date"
                                value={toDate}
                                min={fromDate}
                                onChange={(event) => { if (event.target.value) { setToDate(event.target.value); setPage(1); } }}
                                className="w-full"
                            />
                        </FilterField>
                    </div>
                </div>
            </FilterBar>

            {loadError && <p role="alert" className="text-sm text-red-600">{loadError}</p>}

            <KpiTiles items={kpiItems} maxVisible={4} ariaLabel="Thống kê hiện diện khuôn viên" />

            {!loading && presenceChartData.length > 0 && (
                <section className="bg-white border border-platinum-tint rounded-2xl shadow-sm p-[20px]">
                    <h2 className="text-sm font-bold text-midnight-indigo mb-4">Thời gian hiện diện theo nhóm đối tượng</h2>
                    <div className="h-40">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={presenceChartData} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                                <XAxis dataKey="name" height={58} tick={{ fontSize: 12, fill: '#4f6b91', fontWeight: 600, width: 72 }} axisLine={false} tickLine={false} interval={0} />
                                <Tooltip cursor={{ fill: '#eff6ff' }} formatter={value => [formatMinutes(value), 'Thời gian']}
                                    labelStyle={{ color: '#144E8C', fontWeight: 700 }} contentStyle={{ borderRadius: 12, borderColor: '#d8e3ef', fontSize: 12 }} />
                                <Bar dataKey="minutes" fill="#007BFF" radius={[6, 6, 0, 0]} maxBarSize={36} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </section>
            )}

            <div className="bg-white border border-platinum-tint rounded-2xl shadow-sm overflow-hidden">
                <div className="p-[20px] border-b border-platinum-tint bg-cloud-mist/10">
                    <h2 className="text-sm font-bold text-midnight-indigo uppercase tracking-wide">Hiện diện theo từng người</h2>
                    <p className="text-xs text-slate-blue mt-1">Khoảng lọc: <span className="font-bold text-midnight-indigo">{rangeLabel}</span>.{' '}<span>Thời gian hiện diện mỗi ngày = lần ghi nhận cuối − lần đầu (ước lượng: rời trường giữa ngày rồi quay lại vẫn tính liền). "Đang có mặt" = được ghi nhận trong 60 phút gần nhất và chưa ra cổng.</span></p>
                </div>
                <div className="overflow-x-auto">
                    <ResponsiveTable className="w-full text-sm">
<colgroup>
<col style={{ width: '29%' }} />
<col style={{ width: '14%' }} />
<col style={{ width: '14%' }} />
<col style={{ width: '13%' }} />
<col style={{ width: '16%' }} />
<col style={{ width: '14%' }} />
</colgroup>
                        <thead className="bg-cloud-mist/60 text-[11px] uppercase text-slate-blue">
                            <tr>
                                <th className="text-left px-5 py-4">Người</th>
                                <th className="text-left px-5 py-4">Trạng thái</th>
                                <th className="text-left px-5 py-4">Nơi thấy cuối</th>
                                <th className="text-left px-5 py-4">Biển số</th>
                                <th className="text-left px-5 py-4">Đến · Cuối</th>
                                <th className="text-left px-5 py-4">Thời gian hiện diện</th>
                            </tr>
                        </thead>
                        <tbody>
                            {!loading && !paginatedRows.length && (
                                <tr><td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-blue">Không có ai được ghi nhận trong khoảng ngày này.</td></tr>
                            )}
                            {paginatedRows.map(person => {
                                const { state, text } = personStatus(person);
                                const fmt = multiDay ? formatDateTime : formatTime;
                                return (
                                    <tr key={person.userId} className="border-t border-platinum-tint/70">
                                        <td className="px-5 py-4">
                                            <p className="font-bold text-midnight-indigo" translate="no">{person.fullName}</p>
                                            <p className="text-xs text-slate-blue">{person.roleName || '--'} · <span translate="no">{person.employeeCode || '--'}</span></p>
                                        </td>
                                        <td className="px-5 py-4">
                                            <span data-ui-text="badge" className={`inline-flex px-3 py-1 rounded-full border text-xs font-bold ${statusClass[state]}`}>
                                                {text}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4 font-semibold text-midnight-indigo">{person.lastLocation || '--'}</td>
                                        <td className="px-5 py-4">
                                            <span data-ui-text="badge" className="inline-flex px-3 py-1 rounded-lg border border-blue-200 bg-blue-50 text-action-blue text-xs font-bold" translate="no">
                                                {person.plateNumber || '--'}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4 text-slate-blue">{fmt(person.firstSeen)} · {fmt(person.lastSeen)}</td>
                                        <td className="px-5 py-4 font-bold text-midnight-indigo">{person.minutes > 0 ? formatMinutes(person.minutes) : '--'}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </ResponsiveTable>
                </div>
                <PaginationFooter
                    currentPage={safePage}
                    totalPages={totalPages}
                    totalItems={rows.length}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    itemLabel={"người"}
                    onPageSizeChange={size => { setPageSize(size); setPage(1); }}
                />
            </div>
        </div>
    );
};

export default GatePresenceManagement;
