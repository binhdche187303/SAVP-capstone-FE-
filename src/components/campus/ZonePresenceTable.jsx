import LoadingState from '../common/LoadingState';
import TableColumns from '../common/TableColumns';
import PaginatedCollection from '../common/PaginatedCollection';
import ResponsiveTable from '../common/ResponsiveTable';
import RefreshButton from '../common/RefreshButton';
import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, Building2, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Users } from 'lucide-react';
import SimpleModal from '../common/SimpleModal';
import DeviceStatusModal from './DeviceStatusModal';
import { getCampusOverview, getPresenceByDepartment, getPresentPeopleByDepartment } from '../../service/campusService';
import { displayDepartmentCode } from '../../utils/departmentCode';
import { fmtCount } from '../../utils/campusKpi';

// Bảng lưu lượng / hiện diện (2.12) — dùng chung cho dashboard System Admin & Business Admin.
// - Theo khu vực:  GET /campus-dashboard/overview (tòa nhà → tầng → khu). Vạch đếm chỉ cho biết LƯỢT
//   ĐI QUA, không suy ra được số người đang ở trong khu; cột "Đang có mặt" chỉ hiện khi có khu dùng
//   camera đếm người thật.
// - Theo phòng ban: GET /campus-dashboard/presence-by-department (nhận diện tại cổng).
// Hai nguồn khác nhau nên tổng không khớp nhau — mỗi chế độ ghi rõ nguồn ở dòng phụ đề.

const C = {
    cardBg: '#ffffff',
    border: '#D4E0ED',
    borderSub: '#E7EDF6',
    rowAlt: '#F8F9FB',
    text: '#144E8C',
    muted: '#144E8C',
    muted2: '#A6BBD1',
    accent: '#8247f5',
    shadow: 'rgba(71,103,136,0.04) 0px 4px 5px 0px, rgba(71,103,136,0.03) 0px 8px 15px 0px, rgba(71,103,136,0.08) 0px 30px 50px 0px',
};

const floorLabel = (value) => {
    const floor = String(value ?? '').trim();
    if (!floor) return 'Chưa gán tầng';
    // Nguồn dữ liệu có thể trả số tầng hoặc tên đã có tiền tố.
    return /^(?:tầng|tang|lầu|lau)(?:\s|$)/i.test(floor) ? floor : `Tầng ${floor}`;
};

const ZONE_TYPE_LABELS = {
    gate: 'Cổng ra vào',
    corridor: 'Hành lang',
    lobby: 'Sảnh bảo vệ',
    parking: 'Bãi đỗ xe',
    room: 'Phòng',
};

// Màu tự tính từ số lượng: BE trả overall='online' khi CHỈ CẦN 1 camera online,
// nên không phân biệt được "tất cả online" với "một phần lỗi".
const cameraState = (cs) => {
    const online = cs?.online ?? 0;
    const total = online + (cs?.offline ?? 0) + (cs?.disabled ?? 0) + (cs?.maintenance ?? 0);
    if (total === 0) return { total, dot: '#A6BBD1', label: 'Chưa có camera' };
    if (online === total) return { total, dot: '#10b981', label: 'Tất cả hoạt động' };
    if (online > 0) return { total, dot: '#ffa600', label: 'Một phần mất kết nối' };
    if ((cs?.offline ?? 0) > 0) return { total, dot: '#ef4444', label: 'Mất kết nối' };
    return { total, dot: '#ffa600', label: 'Bảo trì / tắt' };
};

// Khu có ít nhất 1 camera không online → cần chú ý.
const hasCameraIssue = (z) => {
    const st = cameraState(z.cameraStatus);
    return st.total > 0 && (z.cameraStatus?.online ?? 0) < st.total;
};

const MODE_KEY = 'zonePresence.mode';
const REFRESH_MS = 60000;

const fmtTime = (v) => (v ? new Date(v).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }) : '');

const zonesOf = (b) => b.floors.flatMap((f) => f.zones);
const sumOf = (zones, pick) => zones.reduce((s, z) => s + (pick(z) ?? 0), 0);
const sumFlow = (zones) => (zones.some((z) => z.lineFlow)
    ? { inToday: sumOf(zones, (z) => z.lineFlow?.inToday), outToday: sumOf(zones, (z) => z.lineFlow?.outToday) } : null);
const vehiclesIn = (z) => z.gateTraffic?.vehicleEntriesToday ?? 0;
const vehiclesOut = (z) => z.gateTraffic?.vehicleExitsToday ?? 0;
const isGate = (z) => z.zoneType === 'gate' || vehiclesIn(z) + vehiclesOut(z) > 0;
const isCounted = (z) => z.occupancy?.status === 'ok';

const MODES = [
    { key: 'zone', label: 'Theo khu vực' },
    { key: 'dept', label: 'Theo phòng ban' },
];

const TITLES = { zone: 'Lưu lượng theo khu vực', dept: 'Hiện diện hiện tại' };

const SUBTITLES = {
    zone: 'Tính từ 0 giờ hôm nay, gồm cả khách · một người đi qua nhiều camera được tính nhiều lượt',
    dept: 'Nhân sự đã quét mặt vào cổng hôm nay và chưa quét ra · không gồm khách',
};

const DepartmentTable = ({ departments, onOpen }) => (
    <div className="overflow-x-auto">
        <PaginatedCollection items={departments} itemLabel="đơn vị">
{(camaiPageItems, camaiStartIndex) => (
<ResponsiveTable className="w-full" style={{ fontSize: 13, borderCollapse: 'collapse' }}>
<TableColumns widths={[38, 15, 15, 32]} />
            <thead>
                <tr style={{ color: C.muted, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <th className="text-left font-semibold py-2 px-3">Phòng ban</th>
                    <th className="text-right font-semibold py-2 px-3">Đang có mặt</th>
                    <th className="text-right font-semibold py-2 px-3">Tổng nhân sự</th>
                    <th className="text-left font-semibold py-2 px-3" style={{ width: '32%' }}>Tỷ lệ</th>
                </tr>
            </thead>
            <tbody>
                {camaiPageItems.map((camaiRecord, camaiIndex) => ((d) => {
                    const pct = d.totalStaff > 0 ? Math.round((d.presentCount / d.totalStaff) * 100) : 0;
                    return (
                        <tr key={d.departmentId ?? '__none__'} style={{ borderTop: `1px solid ${C.borderSub}` }}
                            className={d.presentCount > 0 ? 'cursor-pointer hover:bg-cloud-mist' : ''}
                            title={d.presentCount > 0 ? 'Bấm để xem ai đang có mặt' : undefined}
                            onClick={d.presentCount > 0 ? () => onOpen(d) : undefined}>
                            <td className="py-2 px-3" style={{ color: C.text }}>
                                <div style={{ fontWeight: 600 }} className={d.presentCount > 0 ? 'underline decoration-dotted underline-offset-4' : ''}>{d.departmentName || 'Chưa gán phòng ban'}</div>
                                {displayDepartmentCode(d.departmentCode) && <div style={{ fontSize: 11, color: C.muted2 }}>{displayDepartmentCode(d.departmentCode)}</div>}
                            </td>
                            <td className="py-2 px-3 text-right" style={{ fontWeight: 800, color: C.text }}>{d.presentCount} người</td>
                            <td className="py-2 px-3 text-right" style={{ color: C.muted }}>{d.totalStaff}</td>
                            <td className="py-2 px-3">
                                <div className="flex items-center gap-2">
                                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: C.borderSub }}>
                                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: C.accent }} />
                                    </div>
                                    <span style={{ fontSize: 12, color: C.muted, minWidth: 36, textAlign: 'right' }}>{pct}%</span>
                                </div>
                            </td>
                        </tr>
                    );
                })(camaiRecord, camaiStartIndex + camaiIndex, (departments)))}
            </tbody>
        </ResponsiveTable>
)}
</PaginatedCollection>
    </div>
);

const OccupancyCell = ({ zone }) => (isCounted(zone)
    ? <span style={{ fontWeight: 800, color: C.text }}>{`${fmtCount(zone.occupancy.count)} người`}</span>
    : <span style={{ color: C.muted2 }}>—</span>);

const InOut = ({ value, strong }) => (
    <span style={{ fontWeight: strong ? 700 : 600, color: C.text, whiteSpace: 'nowrap' }}>{`${fmtCount(value[0])} / ${fmtCount(value[1])}`}</span>
);

const FlowCell = ({ flow, strong }) => (flow
    ? <InOut value={[flow.inToday, flow.outToday]} strong={strong} />
    : <span style={{ color: C.muted2, fontStyle: 'italic' }}>Chưa có số liệu</span>);

const CameraCell = ({ cameraStatus, cameras, onOpen }) => {
    const st = cameraState(cameraStatus);
    const content = (
        <>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: st.dot, display: 'inline-block' }} />
            {st.total > 0 ? `${cameraStatus.online}/${st.total}` : '—'}
        </>
    );
    // BE có danh sách camera → bấm để xem camera NÀO đang lỗi.
    if (cameras?.length) {
        return (
            <button type="button" onClick={onOpen} title={`${st.label} · Bấm để xem từng camera`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 -mr-2 rounded-lg hover:bg-cloud-mist underline decoration-dotted underline-offset-4"
                style={{ color: C.muted }}>
                {content}
            </button>
        );
    }
    return <span className="inline-flex items-center gap-1.5" title={st.label} style={{ color: C.muted }}>{content}</span>;
};

const initialOf = (name) => ((name || '?').trim().split(/\s+/).pop() || '?')[0];

const PresentPeopleModal = ({ dept, onClose }) => {
    const [people, setPeople] = useState(null);
    const [err, setErr] = useState(null);
    useEffect(() => {
        if (!dept) return undefined;
        let alive = true;
        setPeople(null);
        setErr(null);
        getPresentPeopleByDepartment(dept.departmentId, { skipToast: true })
            .then((res) => alive && setPeople(res?.data ?? []))
            .catch((e) => alive && setErr(e?.error?.message || 'Không tải được danh sách.'));
        return () => { alive = false; };
    }, [dept]);
    return (
        <SimpleModal isOpen={!!dept} onClose={onClose}
            title={dept ? `Đang có mặt · ${dept.departmentName || 'Chưa gán phòng ban'}` : ''}>
            {err ? <p className="text-sm text-red-600">{err}</p>
                : !people ? <LoadingState compact label="Đang tải…" />
                : people.length === 0 ? <p className="text-sm text-slate-blue">Hiện không có ai.</p>
                : (
                    <ul className="divide-y divide-platinum-tint">
                        {people.map((p) => (
                            <li key={p.userId} className="py-2.5 flex items-center gap-3">
                                {p.avatarUrl
                                    ? <img src={p.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                                    : <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-bold text-white" style={{ background: C.accent }}>{initialOf(p.fullName)}</span>}
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-midnight-indigo break-words">{p.fullName}</p>
                                    {p.employeeCode && <p className="text-xs text-slate-blue">{p.employeeCode}</p>}
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-xs font-semibold text-midnight-indigo">Vào lúc {fmtTime(p.enteredAt)}</p>
                                    {p.zoneName && <p className="text-xs text-slate-blue">{p.zoneName}</p>}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
        </SimpleModal>
    );
};

const ZonePresenceTable = () => {
    const [mode, setModeState] = useState(() => {
        try { return localStorage.getItem(MODE_KEY) === 'dept' ? 'dept' : 'zone'; } catch { return 'zone'; }
    });
    const setMode = (m) => { setModeState(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ } };
    const { pathname } = useLocation();
    const [issuesOnly, setIssuesOnly] = useState(false);
    const [peopleDept, setPeopleDept] = useState(null);
    const [cameraZone, setCameraZone] = useState(null);
    const [data, setData] = useState(null);
    const [deptData, setDeptData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [collapsed, setCollapsed] = useState({});

    const load = useCallback(async ({ silent = false } = {}) => {
        if (!silent) { setLoading(true); setError(null); }
        try {
            if (mode === 'dept') {
                const res = await getPresenceByDepartment({ skipToast: true });
                setDeptData(res?.data ?? null);
            } else {
                const res = await getCampusOverview({}, { skipToast: true });
                setData(res?.data ?? null);
            }
        } catch (err) {
            // Làm mới ngầm lỗi thì giữ dữ liệu cũ, không hiện lỗi.
            if (!silent) setError(err?.error?.message || 'Không tải được dữ liệu hiện diện.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, [mode]);

    useEffect(() => { load(); }, [load]);

    // Số liệu thời gian thực → tự làm mới ngầm mỗi phút khi tab đang hiển thị.
    useEffect(() => {
        const id = setInterval(() => {
            if (document.visibilityState === 'visible') load({ silent: true });
        }, REFRESH_MS);
        return () => clearInterval(id);
    }, [load]);

    const allBuildings = data?.buildings ?? [];
    const allZones = allBuildings.flatMap(zonesOf);
    const showOccupancy = allZones.some(isCounted);
    const gateFlow = sumFlow(allZones.filter((z) => z.zoneType === 'gate'));
    const columnCount = showOccupancy ? 7 : 6;
    const issueCount = allBuildings.reduce((s, b) => s + b.floors.reduce((fs, f) => fs + f.zones.filter(hasCameraIssue).length, 0), 0);
    const buildings = issuesOnly
        ? allBuildings
            .map((b) => ({ ...b, floors: b.floors.map((f) => ({ ...f, zones: f.zones.filter(hasCameraIssue) })).filter((f) => f.zones.length) }))
            .filter((b) => b.floors.length)
        : allBuildings;
    const bKeyOf = (b) => b.building ?? '__none__';
    const allCollapsed = buildings.length > 0 && buildings.every((b) => collapsed[bKeyOf(b)]);
    const setAllCollapsed = (v) => setCollapsed(Object.fromEntries(buildings.map((b) => [bKeyOf(b), v])));
    const manageHref = pathname.startsWith('/system-admin') ? '/system-admin/devices' : undefined;
    const departments = deptData?.departments ?? [];
    const current = mode === 'dept' ? deptData : data;
    const toggle = (key) => setCollapsed((p) => ({ ...p, [key]: !p[key] }));

    return (
        <div style={{ background: C.cardBg, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 20px 16px', boxShadow: C.shadow, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: `linear-gradient(90deg, ${C.accent} 0%, ${C.accent}44 50%, transparent 100%)` }} />

            {/* Màn hẹp: tiêu đề và bộ điều khiển xếp dọc để tiêu đề không bị ép thành một cột. */}
            <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-3" style={{ marginBottom: 14 }}>
                <div className="min-w-0">
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{TITLES[mode]}</h3>
                    <p style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
                        {SUBTITLES[mode]}
                        {current?.generatedAt && <span style={{ color: C.muted2 }}> · cập nhật {fmtTime(current.generatedAt)}, tự làm mới mỗi phút</span>}
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap xl:flex-shrink-0 xl:justify-end">
                    <div className="inline-flex rounded-lg p-0.5" style={{ background: C.borderSub }}>
                        {MODES.map((m) => (
                            <button key={m.key} type="button" onClick={() => setMode(m.key)}
                                className="px-2.5 py-1 rounded-md transition-colors"
                                style={{
                                    fontSize: 12, fontWeight: 600,
                                    background: mode === m.key ? C.cardBg : 'transparent',
                                    color: mode === m.key ? C.accent : C.muted,
                                    boxShadow: mode === m.key ? '0 1px 2px rgba(11,53,88,0.12)' : 'none',
                                }}>
                                {m.label}
                            </button>
                        ))}
                    </div>
                    {current && (mode === 'dept' || gateFlow) && (
                        <span className="inline-flex items-center gap-1.5"
                            title={mode === 'dept' ? 'Tổng nhân sự đang có mặt theo log cổng' : 'Lượt người qua vạch đếm ở các khu cổng từ 0 giờ, không gồm xe'}
                            style={{ fontSize: 13, fontWeight: 700, color: C.accent, background: `${C.accent}12`, borderRadius: 999, padding: '4px 10px' }}>
                            <Users style={{ width: 14, height: 14 }} />
                            {mode === 'dept'
                                ? `Nhân sự có mặt: ${deptData.totalPresent ?? 0} người`
                                : `Qua cổng hôm nay: ${fmtCount(gateFlow.inToday)} vào / ${fmtCount(gateFlow.outToday)} ra`}
                        </span>
                    )}
                    <RefreshButton
                        type="button"
                        onClick={load}
                        disabled={loading}
                        title="Làm mới"
                        busy={loading}
                    />
                </div>
            </div>

            {loading && !current ? (
                <div className="space-y-2">
                    {[0, 1, 2].map((i) => <div key={i} className="h-9 rounded-lg animate-pulse" style={{ background: C.borderSub }} />)}
                </div>
            ) : error ? (
                <p style={{ fontSize: 13, color: '#DC2626', padding: '12px 0' }}>{error}</p>
            ) : mode === 'dept' ? (
                departments.length === 0
                    ? <p style={{ fontSize: 13, color: C.muted, padding: '12px 0' }}>Chưa có phòng ban nào.</p>
                    : <DepartmentTable departments={departments} onOpen={setPeopleDept} />
            ) : allBuildings.length === 0 ? (
                <p style={{ fontSize: 13, color: C.muted, padding: '12px 0' }}>Chưa có khu vực nào được cấu hình.</p>
            ) : (
                <>
                <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 8 }}>
                    <button type="button" onClick={() => setIssuesOnly((v) => !v)} disabled={issueCount === 0 && !issuesOnly}
                        title={issueCount > 0 ? 'Chỉ hiện khu có camera mất kết nối / bảo trì' : undefined}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg disabled:opacity-60"
                        style={{
                            fontSize: 12, fontWeight: 600,
                            background: issuesOnly ? '#FEF3C7' : C.borderSub,
                            color: issueCount > 0 ? '#B45309' : C.muted,
                        }}>
                        <AlertTriangle style={{ width: 13, height: 13 }} />
                        {issueCount > 0 ? `Khu có camera lỗi: ${issueCount}` : 'Camera đều hoạt động'}
                        {issuesOnly && ' · đang lọc'}
                    </button>
                    <button type="button" onClick={() => setAllCollapsed(!allCollapsed)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
                        style={{ fontSize: 12, fontWeight: 600, background: C.borderSub, color: C.muted }}>
                        {allCollapsed ? <ChevronsUpDown style={{ width: 13, height: 13 }} /> : <ChevronsDownUp style={{ width: 13, height: 13 }} />}
                        {allCollapsed ? 'Mở rộng tất cả' : 'Thu gọn tất cả'}
                    </button>
                </div>
                <div className="overflow-x-auto">
                    <PaginatedCollection items={buildings} itemLabel="tòa nhà">
{(camaiPageItems, camaiStartIndex) => (
<ResponsiveTable className="w-full" style={{ fontSize: 13, borderCollapse: 'collapse' }}>
<TableColumns widths={showOccupancy ? [26, 12, 12, 17, 15, 9, 9] : [30, 13, 19, 17, 11, 10]} />
                        <thead>
                            <tr style={{ color: C.muted, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                <th className="text-left font-semibold py-2 px-3">Khu vực</th>
                                <th className="text-left font-semibold py-2 px-3">Loại</th>
                                {showOccupancy && <th className="text-right font-semibold py-2 px-3">Đang có mặt</th>}
                                <th className="text-right font-semibold py-2 px-3" title="Lượt người qua vạch đếm của camera từ 0 giờ hôm nay">Người vào / ra</th>
                                <th className="text-right font-semibold py-2 px-3" title="Lượt xe đọc được biển số tại cổng từ 0 giờ hôm nay">Xe vào / ra</th>
                                <th className="text-right font-semibold py-2 px-3" title="Lần gần nhất hôm nay khu có số liệu">Số liệu lúc</th>
                                <th className="text-right font-semibold py-2 px-3" title="Số camera đang hoạt động / tổng camera của khu vực">Camera</th>
                            </tr>
                        </thead>
                        <tbody>
                            {camaiPageItems.map((camaiRecord, camaiIndex) => ((b) => {
                                const bKey = b.building ?? '__none__';
                                const isCollapsed = !!collapsed[bKey];
                                const zones = zonesOf(b);
                                const flow = sumFlow(zones);
                                return [
                                    <tr key={`b-${bKey}`} onClick={() => toggle(bKey)} className="cursor-pointer"
                                        style={{ background: C.rowAlt, borderTop: `1px solid ${C.borderSub}` }}>
                                        <td colSpan={2} className="py-2 px-3" style={{ fontWeight: 700, color: C.text }}>
                                            <span className="inline-flex items-center gap-1.5">
                                                {isCollapsed ? <ChevronRight style={{ width: 14, height: 14 }} /> : <ChevronDown style={{ width: 14, height: 14 }} />}
                                                <Building2 style={{ width: 14, height: 14, color: C.accent }} />
                                                {b.building || 'Chưa gán tòa nhà'}
                                            </span>
                                        </td>
                                        {showOccupancy && (
                                            <td className="py-2 px-3 text-right" style={{ fontWeight: 700, color: C.text }}>
                                                {zones.some(isCounted) ? `${fmtCount(sumOf(zones.filter(isCounted), (z) => z.occupancy.count))} người` : '—'}
                                            </td>
                                        )}
                                        <td className="py-2 px-3 text-right"><FlowCell flow={flow} strong /></td>
                                        <td className="py-2 px-3 text-right">
                                            {zones.some(isGate) ? <InOut value={[sumOf(zones, vehiclesIn), sumOf(zones, vehiclesOut)]} strong /> : <span style={{ color: C.muted2 }}>—</span>}
                                        </td>
                                        <td colSpan={2} />
                                    </tr>,
                                    ...(isCollapsed ? [] : b.floors.flatMap((f) => [
                                        <tr key={`f-${bKey}-${f.floor ?? '__none__'}`}>
                                            <td colSpan={columnCount} className="pt-2 pb-1 px-3" style={{ paddingLeft: 32, fontSize: 11, fontWeight: 700, color: C.muted }}>
                                                {floorLabel(f.floor)}
                                            </td>
                                        </tr>,
                                        ...f.zones.map((z) => (
                                            <tr key={z.zoneId} style={{ borderTop: `1px solid ${C.borderSub}`, background: hasCameraIssue(z) ? '#FFF7ED' : undefined }}>
                                                <td className="py-2 px-3" style={{ paddingLeft: 44, color: C.text }}>
                                                    <div style={{ fontWeight: 600 }}>{z.zoneName}</div>
                                                </td>
                                                <td className="py-2 px-3" style={{ color: C.muted }}>{ZONE_TYPE_LABELS[z.zoneType] || z.zoneType || '—'}</td>
                                                {showOccupancy && <td className="py-2 px-3 text-right"><OccupancyCell zone={z} /></td>}
                                                <td className="py-2 px-3 text-right"><FlowCell flow={z.lineFlow} /></td>
                                                <td className="py-2 px-3 text-right">
                                                    {isGate(z) ? <InOut value={[vehiclesIn(z), vehiclesOut(z)]} /> : <span style={{ color: C.muted2 }}>—</span>}
                                                </td>
                                                <td className="py-2 px-3 text-right" style={{ color: C.muted }}>{fmtTime(z.lastDataAt) || '—'}</td>
                                                <td className="py-2 px-3 text-right"><CameraCell cameraStatus={z.cameraStatus} cameras={z.cameras} onOpen={() => setCameraZone(z)} /></td>
                                            </tr>
                                        )),
                                    ])),
                                ];
                            })(camaiRecord, camaiStartIndex + camaiIndex, (buildings)))}
                        </tbody>
                    </ResponsiveTable>
)}
</PaginatedCollection>
                </div>
                </>
            )}
            <PresentPeopleModal dept={peopleDept} onClose={() => setPeopleDept(null)} />
            <DeviceStatusModal manageHref={manageHref} isOpen={!!cameraZone} onClose={() => setCameraZone(null)}
                title={cameraZone ? `Camera khu vực ${cameraZone.zoneName}` : ''}
                devices={cameraZone?.cameras || []} />
        </div>
    );
};

export default ZonePresenceTable;
