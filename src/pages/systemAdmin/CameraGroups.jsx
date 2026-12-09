import LoadingState from '../../components/common/LoadingState';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import FilterBar from '../../components/common/FilterBar';
import RefreshButton from '../../components/common/RefreshButton';
import ReportActions from '../../components/common/ReportActions';
import StatisticCard from '../../components/common/StatisticCard';
import StatisticGrid from '../../components/common/StatisticGrid';
import { Camera, Plus, Route, Search, Trash2, X, Edit2, AlertTriangle, Layers3, CircleCheck, CameraOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from '../../utils/toast';
import { getDevices } from '../../service/sysAdminServices';
import { getZones } from '../../service/zoneServices';
import {
    addCameraGroupDevices, createCameraGroup, deleteCameraGroup, getCameraGroupById,
    getCameraGroups, removeCameraGroupDevice, updateCameraGroup,
} from '../../service/cameraGroupServices';
import { CAMERA_TYPES } from '../../mocks/cameraMock';
import { useDebouncedValue, useInstantFilter } from '../../hooks/useInstantSearch';
import fetchAllPages from '../../utils/fetchAllPages';
import './CameraGroups.css';

const STATUS = {
    online: ['Online', 'text-emerald-700 bg-emerald-50 border-emerald-200'],
    offline: ['Offline', 'text-red-700 bg-red-50 border-red-200'],
    maintenance: ['Bảo trì', 'text-amber-700 bg-amber-50 border-amber-200'],
    disabled: ['Vô hiệu', 'text-slate-600 bg-slate-50 border-slate-200'],
};
const StatusBadge = ({ status }) => {
    const [label, cls] = STATUS[status] || [status, STATUS.disabled[1]];
    return <span data-ui-text="badge" className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>{label}</span>;
};

const list = (res) => (Array.isArray(res?.data) ? res.data : res?.data?.items || []);

// Portal ra body: nếu render trong khối space-y-* thì overlay bị cộng margin-top (lộ dải trắng trên cùng).
const Modal = ({ title, onClose, children }) => createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
        <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-midnight-indigo">{title}</h3>
                <button aria-label="Đóng" onClick={onClose}><X className="w-5 h-5" /></button>
            </div>
            {children}
        </div>
    </div>,
    document.body
);

const PURPOSE_SUGGESTIONS = ['Truy vết mất đồ', 'Cổng ra vào', 'Nhà xe', 'Phòng học', 'Phòng họp', 'Hành lang'];

const GroupForm = ({ initial, zones = [], onSubmit, onCancel, busy }) => {
    const [code, setCode] = useState(initial?.group_code || '');
    const [name, setName] = useState(initial?.group_name || '');
    const [desc, setDesc] = useState(initial?.description || '');
    const [zoneId, setZoneId] = useState(initial?.zone_id || '');
    const [purpose, setPurpose] = useState(initial?.purpose || '');
    // Khớp rule BE (CreateCameraGroupDto.groupCode); chỉ báo lỗi khi đã nhập để form mới mở không đỏ sẵn.
    const codeError = !initial && code
        ? (code.length < 2 || code.length > 50 ? 'Mã nhóm phải từ 2 đến 50 ký tự'
            : !/^[A-Za-z0-9_-]+$/.test(code) ? 'Mã nhóm chỉ gồm chữ không dấu, số, "_" hoặc "-" (không có dấu cách)' : '')
        : '';
    const valid = (initial || (code && !codeError)) && name.trim();
    return (
        <form onSubmit={(e) => { e.preventDefault(); onSubmit({ code, name: name.trim(), desc, zoneId, purpose: purpose.trim() }); }} className="space-y-3">
            <label className="block text-xs font-bold text-slate-blue uppercase">Mã nhóm{!initial && <span className="text-red-500" aria-hidden="true"> *</span>}
                <input value={code} onChange={(e) => setCode(e.target.value)} disabled={!!initial} placeholder="VD: TOA-A" maxLength={50} aria-required={!initial}
                    aria-invalid={!!codeError}
                    className={`mt-1 w-full px-3 py-2 border rounded-xl text-sm font-normal disabled:bg-slate-50 ${codeError ? '!border-red-500' : 'border-platinum-tint'}`} />
                {codeError
                    ? <span data-ui-text="secondary" role="alert" className="text-[11px] normal-case font-normal text-red-600">{codeError}</span>
                    : !initial && <span data-ui-text="secondary" className="text-[11px] normal-case font-normal text-slate-500">Chữ, số, "_" hoặc "-" (2–50 ký tự), không đổi được sau khi tạo.</span>}
            </label>
            <label className="block text-xs font-bold text-slate-blue uppercase">Tên nhóm<span className="text-red-500" aria-hidden="true"> *</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} placeholder="VD: Camera tòa A" aria-required="true"
                    className="mt-1 w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm font-normal" />
            </label>
            <label className="block text-xs font-bold text-slate-blue uppercase">Khu vực phụ trách
                <select value={zoneId} onChange={(e) => setZoneId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm font-normal bg-white">
                    <option value="">— Không gán khu vực —</option>
                    {zones.map((z) => <option key={z.id} value={z.id}>{z.zone_name ?? z.zoneName}</option>)}
                </select>
            </label>
            <label className="block text-xs font-bold text-slate-blue uppercase">Mục đích sử dụng
                <input value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={100} list="camera-group-purposes"
                    placeholder="VD: Truy vết mất đồ"
                    className="mt-1 w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm font-normal" />
                <datalist id="camera-group-purposes">{PURPOSE_SUGGESTIONS.map((x) => <option key={x} value={x} />)}</datalist>
            </label>
            <label className="block text-xs font-bold text-slate-blue uppercase">Mô tả
                <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} maxLength={1000}
                    className="mt-1 w-full px-3 py-2 border border-platinum-tint rounded-xl text-sm font-normal" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onCancel} className="px-4 py-2 text-sm rounded-xl border border-platinum-tint">Hủy</button>
                <button type="submit" disabled={!valid || busy} className="px-4 py-2 text-sm rounded-xl bg-action-blue text-white font-semibold disabled:opacity-50">
                    {initial ? 'Lưu' : 'Tạo nhóm'}
                </button>
            </div>
        </form>
    );
};

const AddDevicesModal = ({ group, onClose, onDone }) => {
    const [devices, setDevices] = useState([]);
    const [picked, setPicked] = useState([]);
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);
    const have = useMemo(() => new Set(group.devices.map((d) => d.id)), [group]);

    useEffect(() => {
        fetchAllPages(getDevices).then((r) => setDevices(list(r).filter((d) => CAMERA_TYPES.includes(d.device_type) && !have.has(d.id))))
            .catch((e) => void e);
    }, [have]);

    const shown = devices.filter((d) => `${d.device_name} ${d.device_code}`.toLowerCase().includes(q.toLowerCase()));
    const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    const submit = async () => {
        setBusy(true);
        try { await addCameraGroupDevices(group.id, picked); toast.success(`Đã thêm ${picked.length} camera`); onDone(); }
        catch (e) { void e; }
        finally { setBusy(false); }
    };
    return (
        <Modal title={`Thêm camera vào "${group.group_name}"`} onClose={onClose}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm camera..." className="w-full mb-3 px-3 py-2 border border-platinum-tint rounded-xl text-sm" />
            <PaginatedCollection items={shown} itemLabel="camera">
{(camaiPageItems, camaiStartIndex) => (
<div className="max-h-72 overflow-auto border border-platinum-tint rounded-xl divide-y">
                {shown.length === 0 && <p className="p-4 text-sm text-slate-500">Không còn camera nào để thêm.</p>}
                {camaiPageItems.map((camaiRecord, camaiIndex) => ((d) => (
                    <label key={d.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
                        <input type="checkbox" checked={picked.includes(d.id)} onChange={() => toggle(d.id)} />
                        <span className="flex-1">{d.device_name}</span>
                        <StatusBadge status={d.status} />
                    </label>
                ))(camaiRecord, camaiStartIndex + camaiIndex, (shown)))}
            </div>
)}
</PaginatedCollection>
            <div className="flex justify-end gap-2 pt-4">
                <button onClick={onClose} className="px-4 py-2 text-sm rounded-xl border border-platinum-tint">Hủy</button>
                <button onClick={submit} disabled={picked.length === 0 || picked.length > 50 || busy}
                    className="px-4 py-2 text-sm rounded-xl bg-action-blue text-white font-semibold disabled:opacity-50">Thêm {picked.length || ''} camera</button>
            </div>
        </Modal>
    );
};

const CameraGroups = () => {
    const [groups, setGroups] = useState([]);
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [loading, setLoading] = useState(true);
    const [detail, setDetail] = useState(null);
    const [modal, setModal] = useState(null); // 'create' | 'edit' | 'add' | 'delete'
    const [busy, setBusy] = useState(false);
    const [zones, setZones] = useState([]);
    const [summaryFilter, setSummaryFilter] = useState('all');

    useEffect(() => {
        fetchAllPages(getZones).then((r) => setZones(list(r))).catch((e) => void e);
    }, []);

    const load = useCallback(async () => {
        setLoading(true);
        try { setGroups(list(await getCameraGroups({ search: debouncedSearch.trim() || undefined }))); }
        catch (e) { void e; /* request.js đã toast lỗi */ }
        finally { setLoading(false); }
    }, [debouncedSearch]);
    useEffect(() => { load(); }, [load]);
    // Lọc ngay trên dữ liệu đã tải trong lúc chờ BE trả kết quả cho từ khoá mới.
    const searchedGroups = useInstantFilter(groups, search, search !== debouncedSearch || loading);

    const open = async (id) => {
        try { setDetail((await getCameraGroupById(id)).data); }
        catch (e) { void e; }
    };
    // Mặc định mở nhóm đầu tiên khi vào trang.
    useEffect(() => {
        if (!detail && groups.length > 0) open(groups[0].id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [groups]);
    const refreshAll = async () => { await load(); if (detail) await open(detail.id); };

    const run = async (fn, okMsg, failMsg) => {
        setBusy(true);
        try { await fn(); toast.success(okMsg); setModal(null); return true; }
        catch (e) { void failMsg; return false; }
        finally { setBusy(false); }
    };

    const create = ({ code, name, desc, zoneId, purpose }) => run(async () => {
        const res = await createCameraGroup({
            group_code: code, group_name: name,
            ...(desc ? { description: desc } : {}),
            ...(zoneId ? { zone_id: zoneId } : {}),
            ...(purpose ? { purpose } : {}),
        });
        await load(); setDetail(res.data);
    }, 'Đã tạo nhóm camera', 'Không tạo được nhóm');
    const edit = ({ name, desc, zoneId, purpose }) => run(async () => {
        const res = await updateCameraGroup(detail.id, { group_name: name, description: desc, zone_id: zoneId || null, purpose });
        setDetail(res.data); await load();
    }, 'Đã cập nhật nhóm', 'Không cập nhật được nhóm');
    const remove = () => run(async () => { await deleteCameraGroup(detail.id); setDetail(null); await load(); }, 'Đã xóa nhóm', 'Không xóa được nhóm');
    const removeDevice = (d) => run(async () => { await removeCameraGroupDevice(detail.id, d.id); await refreshAll(); }, `Đã gỡ ${d.device_name} khỏi nhóm`, 'Không gỡ được camera');

    const summary = useMemo(() => groups.reduce((result, group) => {
        const deviceCount = Number(group.device_count) || 0;
        const offlineCount = Number(group.offline_count) || 0;
        result.total += 1;
        if (deviceCount === 0) result.empty += 1;
        else if (offlineCount > 0) result.offline += 1;
        else result.healthy += 1;
        return result;
    }, { total: 0, healthy: 0, offline: 0, empty: 0 }), [groups]);

    const visibleGroups = useMemo(() => searchedGroups.filter((group) => {
        const deviceCount = Number(group.device_count) || 0;
        const offlineCount = Number(group.offline_count) || 0;
        if (summaryFilter === 'healthy') return deviceCount > 0 && offlineCount === 0;
        if (summaryFilter === 'offline') return offlineCount > 0;
        if (summaryFilter === 'empty') return deviceCount === 0;
        return true;
    }), [searchedGroups, summaryFilter]);

    return (
        <div className="p-4 md:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-midnight-indigo">Nhóm camera</h1>
                    <p className="text-sm text-slate-blue">Gom camera theo tòa nhà / mục đích để quản lý. Camera offline quá ngưỡng giờ sẽ phát cảnh báo cần bảo trì.</p>
                </div>
                {/* Nút tạo + làm mới đứng sát nhau; dòng "Lần cuối làm mới" trải dưới cả nhóm. */}
                <ReportActions className="camera-groups-page-actions">
                    <button onClick={() => setModal('create')} className="inline-flex h-9 shrink-0 items-center gap-1.5 px-3.5 bg-action-blue text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-colors">
                        <Plus className="w-4 h-4" />Tạo nhóm
                    </button>
                    <RefreshButton
                        onClick={load}
                        aria-label="Làm mới"
                        busy={loading}
                    />
                </ReportActions>
            </div>

            <StatisticGrid columns={4}>
                <StatisticCard
                    label="Tổng nhóm"
                    value={summary.total}
                    helper="Tất cả nhóm camera"
                    icon={Layers3}
                    selected={summaryFilter === 'all'}
                    onClick={() => setSummaryFilter('all')}
                />
                <StatisticCard
                    label="Hoạt động bình thường"
                    value={summary.healthy}
                    helper="Có camera và không có thiết bị offline"
                    icon={CircleCheck}
                    tone="success"
                    selected={summaryFilter === 'healthy'}
                    onClick={() => setSummaryFilter('healthy')}
                />
                <StatisticCard
                    label="Có camera offline"
                    value={summary.offline}
                    helper="Cần kiểm tra kết nối"
                    icon={AlertTriangle}
                    tone="danger"
                    selected={summaryFilter === 'offline'}
                    onClick={() => setSummaryFilter('offline')}
                />
                <StatisticCard
                    label="Chưa có camera"
                    value={summary.empty}
                    helper="Nhóm chưa được gán thiết bị"
                    icon={CameraOff}
                    tone="warning"
                    selected={summaryFilter === 'empty'}
                    onClick={() => setSummaryFilter('empty')}
                />
            </StatisticGrid>

            <FilterBar variant="inline" className="relative max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên hoặc mã nhóm"
                    className="w-full pl-9 pr-3 py-2 border border-platinum-tint rounded-xl text-sm" />
            </FilterBar>

            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-5">
                <section aria-label="Danh sách nhóm camera" className="min-w-0 space-y-3">
                <PaginatedCollection items={visibleGroups} itemLabel="nhóm camera">
{(camaiPageItems, camaiStartIndex) => (
<div className="space-y-2">
                    {loading && !(search.trim() && visibleGroups.length) && <LoadingState compact label="Đang tải..." />}
                    {!loading && visibleGroups.length === 0 && (
                        <div className="p-8 text-center border border-dashed border-platinum-tint rounded-2xl text-sm text-slate-500">
                            {groups.length > 0
                                ? 'Không có nhóm camera thuộc trạng thái đã chọn.'
                                : search ? 'Không có nhóm khớp từ khóa.' : 'Chưa có nhóm camera nào. Bấm "Tạo nhóm" để bắt đầu.'}
                        </div>
                    )}
                    {camaiPageItems.map((camaiRecord, camaiIndex) => ((g) => (
                        <button key={g.id} onClick={() => open(g.id)}
                            className={`w-full text-left p-4 rounded-2xl border transition ${detail?.id === g.id ? 'border-action-blue bg-blue-50/40' : 'border-platinum-tint bg-white hover:border-action-blue'}`}>
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-midnight-indigo">{g.group_name}</span>
                                <span data-ui-text="action" className="text-[11px] text-slate-400">{g.group_code}</span>
                            </div>
                            {(g.zone_name || g.purpose) && (
                                <p data-ui-text="action" className="mt-1 text-[11px] text-slate-blue">{[g.zone_name, g.purpose].filter(Boolean).join(' · ')}</p>
                            )}
                            <div className="mt-1 flex items-center gap-3 text-xs text-slate-blue">
                                <span className="inline-flex items-center gap-1"><Camera className="w-3.5 h-3.5" />{g.device_count} camera</span>
                                {g.offline_count > 0 && <span className="inline-flex items-center gap-1 text-red-600"><AlertTriangle className="w-3.5 h-3.5" />{g.offline_count} offline</span>}
                            </div>
                        </button>
                    ))(camaiRecord, camaiStartIndex + camaiIndex, (visibleGroups)))}
                </div>
)}
</PaginatedCollection>
                </section>

                <section aria-label="Chi tiết nhóm camera" className="camera-group-detail min-w-0 bg-white border border-platinum-tint rounded-2xl p-5 min-h-[200px]">
                    {!detail ? (
                        <p className="text-sm text-slate-500">Chọn một nhóm để xem và quản lý camera.</p>
                    ) : (
                        <>
                            <div className="camera-group-detail-header flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                    <h2 className="text-lg font-bold text-midnight-indigo">{detail.group_name}</h2>
                                    <p className="text-xs text-slate-400">{detail.group_code}</p>
                                    {(detail.zone_name || detail.purpose) && (
                                        <div className="mt-1 text-xs text-slate-blue space-y-1">
                                            {detail.zone_name && <p>Khu vực: <b>{detail.zone_name}</b></p>}
                                            {detail.purpose && <p>Mục đích: <b>{detail.purpose}</b></p>}
                                        </div>
                                    )}
                                    {detail.description && !/^Tự tạo khi import camera Excel[.!]?$/i.test(detail.description.trim()) && <p className="mt-2 text-sm text-slate-blue">{detail.description}</p>}
                                </div>
                                <div className="camera-group-detail-actions flex gap-1.5 shrink-0">
                                    <Link to={`/system-admin/camera-trace?groupId=${detail.id}`} className="inline-flex items-center gap-1 px-3 py-2 border border-platinum-tint rounded-lg text-xs font-semibold text-action-blue no-underline whitespace-nowrap hover:bg-blue-50">
                                        <Route className="w-4 h-4" />Truy vết
                                    </Link>
                                    <button onClick={() => setModal('edit')} aria-label="Sửa nhóm" className="p-2 border border-platinum-tint rounded-lg"><Edit2 className="w-4 h-4" /></button>
                                    <button onClick={() => setModal('delete')} aria-label="Xóa nhóm" className="p-2 border border-red-200 text-red-600 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                                </div>
                            </div>
                            <div className="camera-group-devices-header mt-5 flex items-center justify-between gap-3">
                                <h3 className="min-w-0 text-sm font-bold text-slate-blue uppercase">Camera trong nhóm ({detail.devices.length})</h3>
                                <button onClick={() => setModal('add')} className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-action-blue text-white"><Plus className="w-3.5 h-3.5" />Thêm camera</button>
                            </div>
                            {detail.devices.length === 0 ? (
                                <p className="mt-3 text-sm text-slate-500">Nhóm chưa có camera.</p>
                            ) : (
                                <PaginatedCollection items={detail?.devices} itemLabel="camera">
{(camaiPageItems, camaiStartIndex) => (
<ul className="mt-3 divide-y border border-platinum-tint rounded-xl">
                                    {camaiPageItems.map((camaiRecord, camaiIndex) => ((d) => (
                                        <li key={d.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                                            <span className="min-w-0 flex-1 break-words">{d.device_name}</span>
                                            <StatusBadge status={d.status} />
                                            <button onClick={() => removeDevice(d)} disabled={busy} aria-label={`Gỡ ${d.device_name}`} className="text-slate-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                                        </li>
                                    ))(camaiRecord, camaiStartIndex + camaiIndex, (detail.devices)))}
                                </ul>
)}
</PaginatedCollection>
                            )}
                        </>
                    )}
                </section>
            </div>

            {modal === 'create' && <Modal title="Tạo nhóm camera" onClose={() => setModal(null)}><GroupForm zones={zones} onSubmit={create} onCancel={() => setModal(null)} busy={busy} /></Modal>}
            {modal === 'edit' && detail && <Modal title="Sửa nhóm camera" onClose={() => setModal(null)}><GroupForm initial={detail} zones={zones} onSubmit={edit} onCancel={() => setModal(null)} busy={busy} /></Modal>}
            {modal === 'add' && detail && <AddDevicesModal group={detail} onClose={() => setModal(null)} onDone={async () => { setModal(null); await refreshAll(); }} />}
            {modal === 'delete' && detail && (
                <Modal title="Xóa nhóm camera?" onClose={() => setModal(null)}>
                    <p className="text-sm text-slate-blue">Nhóm <b>{detail.group_name}</b> sẽ bị xóa. Các camera trong nhóm vẫn được giữ nguyên.</p>
                    <div className="flex justify-end gap-2 pt-4">
                        <button onClick={() => setModal(null)} className="px-4 py-2 text-sm rounded-xl border border-platinum-tint">Hủy</button>
                        <button onClick={remove} disabled={busy} className="px-4 py-2 text-sm rounded-xl bg-red-600 text-white font-semibold disabled:opacity-50">Xóa nhóm</button>
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default CameraGroups;
