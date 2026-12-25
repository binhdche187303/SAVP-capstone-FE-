import LoadingState from '../../components/common/LoadingState';
import PageHeading from '../../components/common/PageHeading';
import { matchesFilter, filterValue, filterValues } from '../../utils/filterSelection';
import FilterMultiSelect from '../../components/common/FilterMultiSelect';
import './ZoneTrafficAnalytics.css';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import ReportActions from '../../components/common/ReportActions';
import KpiTiles from '../../components/report/KpiTiles';
import FilterBar from '../../components/common/FilterBar';
import RefreshButton from '../../components/common/RefreshButton';
import { Activity, Flame, Info, MapPin, Users } from 'lucide-react';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer
} from 'recharts';
import { getZoneTraffic } from '../../service/campusService';
import { getZones } from '../../service/zoneServices';
import { getCameraGroups } from '../../service/cameraGroupServices';
import { downloadReport, currentUserName, fmtVN, toDate } from '../../utils/exportExcel';
import ExportMenu from '../../components/report/ExportMenu';
import toast from '../../utils/toast';
import fetchAllPages from '../../utils/fetchAllPages';
import { floorLabel } from '../../utils/zoneGroups';
import { fmtCount } from '../../utils/campusKpi';

// UC-120 (2.6): lưu lượng người + heatmap khu vực công cộng.
// Heatmap dạng ma trận khu × giờ trong ngày; vị trí GPS của khu vực xem ở trang Bản đồ khuôn viên.

const LINE_COLORS = ['#1e90ff', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#64748b'];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MAX_RANGE_DAYS = 31;

// Bộ lọc thời gian ngắn (họp 20/10): xem diễn biến màu theo phút, tự làm mới.
const SHORT_PRESETS = { '5m': 5, '10m': 10, '30m': 30, '1h': 60 };
const AUTO_REFRESH_MS = 15000;
const isShortPreset = (p) => p in SHORT_PRESETS;
// Cột heatmap ở chế độ ngắn: 5–10 phút → từng phút; 30 phút–1 giờ → gộp mỗi 5 phút cho dễ đọc.
const columnStepMs = (p) => (SHORT_PRESETS[p] <= 10 ? 60000 : 300000);
const fmtHM = (ms) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

const toDateInput = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const presetRange = (preset) => {
    const end = new Date();
    const start = new Date();
    if (preset === 'week') start.setDate(start.getDate() - 6);
    if (preset === 'month') start.setDate(start.getDate() - 29);
    return { from: toDateInput(start), to: toDateInput(end) };
};

// 0 → xanh nhạt, 1 → đỏ
const densityColor = (ratio) => {
    if (ratio == null) return '#f8fafc';
    if (ratio >= 0.8) return '#ef4444';
    if (ratio >= 0.6) return '#f97316';
    if (ratio >= 0.4) return '#f59e0b';
    if (ratio >= 0.2) return '#93c5fd';
    return '#dbeafe';
};

const densityLabel = (ratio) => {
    if (ratio >= 0.8) return { text: 'Rất đông', cls: 'text-red-600 bg-red-50' };
    if (ratio >= 0.5) return { text: 'Đông', cls: 'text-amber-600 bg-amber-50' };
    return { text: 'Bình thường', cls: 'text-green-600 bg-green-50' };
};

const fmtDateTime = (iso) =>
    iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '—';

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

const ZoneTrafficAnalytics = () => {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [data, setData] = useState({ series: [], heatmap: [] });

    const [preset, setPreset] = useState('day');
    const [from, setFrom] = useState(presetRange('day').from);
    const [to, setTo] = useState(presetRange('day').to);
    const [building, setBuilding] = useState('');
    const [floor, setFloor] = useState('');
    const [zoneCatalog, setZoneCatalog] = useState([]);
    const [groupId, setGroupId] = useState('');
    const [groups, setGroups] = useState([]);
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [busyFormat, setBusyFormat] = useState(null);
    const [lastUpdated, setLastUpdated] = useState(null);
    // Chú thích biểu đồ đường: bấm 1 lần để chọn thêm khu (chọn được nhiều khu), bấm lại để bỏ chọn.
    const [focusedZoneIds, setFocusedZoneIds] = useState([]);
    const toggleFocusZone = (zoneId) => setFocusedZoneIds((prev) => (prev.includes(zoneId) ? prev.filter((id) => id !== zoneId) : [...prev, zoneId]));
    const heatmapRef = useRef(null);
    const [heatmapColumns, setHeatmapColumns] = useState(8);
    const [heatmapPage, setHeatmapPage] = useState(0);

    useEffect(() => {
        const container = heatmapRef.current;
        if (!container) return undefined;
        const resize = () => {
            const width = container.clientWidth - 32;
            setHeatmapColumns(Math.max(1, Math.floor((width - Math.min(160, width * 0.3)) / 44)));
        };
        resize();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
        observer?.observe(container);
        window.addEventListener('resize', resize);
        return () => { observer?.disconnect(); window.removeEventListener('resize', resize); };
    }, []);

    useEffect(() => { setHeatmapPage(0); }, [preset, from, to, building, floor, groupId]);
    const short = isShortPreset(preset);

    // Tòa nhà/Tầng chọn từ danh mục khu vực — BE lọc khớp chính xác nên không cho gõ tự do.
    useEffect(() => {
        fetchAllPages(getZones)
            .then((res) => { if (res?.success) setZoneCatalog(res.data || []); })
            .catch(() => {});
        getCameraGroups({})
            .then((res) => setGroups(Array.isArray(res?.data) ? res.data : res?.data?.items || []))
            .catch(() => {});
    }, []);

    const buildingOptions = useMemo(
        () => [...new Set(zoneCatalog.map((z) => z.building).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')),
        [zoneCatalog]
    );
    const floorOptions = useMemo(
        () => [...new Set(
            zoneCatalog.filter((z) => matchesFilter(building, z.building)).map((z) => z.floor).filter(Boolean)
        )].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
        [zoneCatalog, building]
    );

    // Nhóm camera thuộc tòa nhà/tầng đang chọn; nhóm chưa rõ khu vực thì vẫn hiện.
    const groupsAt = useCallback((atBuilding, atFloor) => {
        const zoneById = new Map(zoneCatalog.map((z) => [z.id, z]));
        return groups.filter((g) => {
            const zonesOfGroup = (g.zone_ids || []).map((id) => zoneById.get(id)).filter(Boolean);
            return !zonesOfGroup.length || zonesOfGroup.some((z) => matchesFilter(atBuilding, z.building) && matchesFilter(atFloor, z.floor));
        });
    }, [groups, zoneCatalog]);
    const groupOptions = useMemo(() => groupsAt(building, floor), [groupsAt, building, floor]);

    const changePlace = (nextBuilding, nextFloor) => {
        setBuilding(nextBuilding);
        setFloor(nextFloor);
        const allowed = groupsAt(nextBuilding, nextFloor).map((g) => g.id);
        setGroupId(filterValue(filterValues(groupId).filter((id) => allowed.includes(id))));
    };
    const handleBuildingChange = (value) => {
        const floorsOfBuilding = zoneCatalog.filter((z) => matchesFilter(value, z.building)).map((z) => z.floor);
        changePlace(value, filterValues(floor).every(item => floorsOfBuilding.includes(item)) ? floor : '');
    };

    const handlePreset = (value) => {
        setPreset(value);
        if (value !== 'custom' && !isShortPreset(value)) {
            const r = presetRange(value);
            setFrom(r.from);
            setTo(r.to);
        }
    };

    // `silent`: lần làm mới tự động không nháy skeleton, giữ dữ liệu cũ đến khi có dữ liệu mới.
    const fetchData = useCallback(async (silent = false) => {
        let fromDate;
        let toDate;
        if (isShortPreset(preset)) {
            toDate = new Date();
            fromDate = new Date(toDate.getTime() - SHORT_PRESETS[preset] * 60000);
        } else {
            if (!from || !to) return;
            fromDate = new Date(`${from}T00:00:00`);
            toDate = new Date(`${to}T23:59:59`);
            if (toDate < fromDate) {
                setError('Ngày kết thúc phải sau ngày bắt đầu.');
                return;
            }
            if ((toDate - fromDate) / 86400000 > MAX_RANGE_DAYS) {
                setError(`Khoảng thời gian tối đa ${MAX_RANGE_DAYS} ngày.`);
                return;
            }
        }
        if (!silent) setLoading(true);
        setError(null);
        try {
            const res = await getZoneTraffic({
                from: fromDate.toISOString(),
                to: toDate.toISOString(),
                building,
                floor,
                groupId,
                bucket: isShortPreset(preset) ? 'minute' : '',
            });
            if (res?.success) {
                setData({ series: res.data?.series || [], heatmap: res.data?.heatmap || [] });
                setLastUpdated(new Date());
            }
        } catch (err) {
            setError(err.message || 'Lỗi hệ thống khi tải dữ liệu lưu lượng.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, [preset, from, to, building, floor, groupId]);

    useEffect(() => {
        const t = setTimeout(() => fetchData(false), 400); // debounce khi đổi bộ lọc liên tiếp
        return () => clearTimeout(t);
    }, [fetchData]);

    // Chế độ ngắn: tự làm mới để thấy màu đổi theo thời gian thực.
    useEffect(() => {
        if (!short || !autoRefresh) return undefined;
        const id = setInterval(() => fetchData(true), AUTO_REFRESH_MS);
        return () => clearInterval(id);
    }, [short, autoRefresh, fetchData]);

    const zones = useMemo(
        () => data.heatmap.slice().sort((a, b) => (b.totalCount || 0) - (a.totalCount || 0) || (b.peakOccupancy || 0) - (a.peakOccupancy || 0)),
        [data.heatmap]
    );
    const zoneName = useMemo(
        () => Object.fromEntries(data.heatmap.map((z) => [z.zoneId, z.zoneName])),
        [data.heatmap]
    );
    // Các khu đang được chọn ở biểu đồ đường; bỏ qua khu không còn trong dữ liệu (đổi bộ lọc / làm mới).
    const activeFocusZoneIds = useMemo(
        () => focusedZoneIds.filter((id) => zones.some((z) => z.zoneId === id)),
        [focusedZoneIds, zones]
    );
    const hasFocus = activeFocusZoneIds.length > 0;

    // Biểu đồ đường: mỗi khu 1 đường, trục X = giờ (bucket theo giờ), trục Y = số lượt qua vạch đếm trong mốc.
    const lineData = useMemo(() => {
        const byBucket = new Map();
        data.series.forEach((p) => {
            const row = byBucket.get(p.hourBucket) || { hourBucket: p.hourBucket };
            row[p.zoneId] = Number(p.totalCount) || 0;
            byBucket.set(p.hourBucket, row);
        });
        return Array.from(byBucket.values()).sort((a, b) => a.hourBucket.localeCompare(b.hourBucket));
    }, [data.series]);

    // Heatmap: số lượt qua vạch đếm (vào + ra) theo khu × giờ trong ngày (giờ địa phương).
    // Nhiều ngày → trung bình mỗi ngày (chia cho số ngày trong khoảng, ngày không có lượt tính là 0).
    // Chế độ ngắn: cột là các mốc phút (key = epoch ms đã làm tròn theo bước cột), ô = tổng lượt trong mốc.
    const dayCount = short || !from || !to
        ? 1
        : Math.max(1, Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000) + 1);
    const matrix = useMemo(() => {
        const acc = {};
        const step = short ? columnStepMs(preset) : 0;
        data.series.forEach((p) => {
            const t = new Date(p.hourBucket).getTime();
            const h = short ? Math.floor(t / step) * step : new Date(p.hourBucket).getHours();
            acc[p.zoneId] = acc[p.zoneId] || {};
            const cell = acc[p.zoneId][h] || { sum: 0, n: 0 };
            cell.sum += (Number(p.totalCount) || 0);
            cell.n += 1;
            acc[p.zoneId][h] = cell;
        });
        let max = 0;
        const result = {};
        Object.entries(acc).forEach(([zoneId, hours]) => {
            result[zoneId] = {};
            Object.entries(hours).forEach(([h, c]) => {
                const v = c.sum / dayCount;
                result[zoneId][h] = v;
                if (v > max) max = v;
            });
        });
        return { values: result, max };
    }, [data.series, short, preset, dayCount]);

    // Cột hiển thị: giờ trong ngày (chế độ thường) hoặc các mốc phút liên tục (chế độ ngắn).
    const activeHours = useMemo(() => {
        const set = new Set();
        Object.values(matrix.values).forEach((hours) => Object.keys(hours).forEach((h) => set.add(Number(h))));
        if (short) {
            const step = columnStepMs(preset);
            const end = Math.floor(Date.now() / step) * step;
            const cols = [];
            for (let t = end - Math.ceil(SHORT_PRESETS[preset] * 60000 / step) * step + step; t <= end; t += step) cols.push(t);
            return cols;
        }
        if (set.size === 0) return HOURS;
        const min = Math.min(...set);
        const max = Math.max(...set);
        return HOURS.filter((h) => h >= min && h <= max);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [matrix, short, preset, lastUpdated]);

    const columnLabel = (h) => (short ? fmtHM(h) : `${String(h).padStart(2, '0')}h`);
    const heatmapPages = Math.max(1, Math.ceil(activeHours.length / heatmapColumns));
    const safeHeatmapPage = Math.min(heatmapPage, heatmapPages - 1);
    const visibleHours = activeHours.slice(safeHeatmapPage * heatmapColumns, (safeHeatmapPage + 1) * heatmapColumns);

    const busiest = zones[0];
    const totalCount = zones.length ? zones.reduce((s, z) => s + (Number(z.totalCount) || 0), 0) : null;
    const fmtCount = (n) => (n == null ? '—' : Math.round(n).toLocaleString('vi-VN'));
    const peakHour = useMemo(() => {
        const sums = {};
        Object.values(matrix.values).forEach((hours) =>
            Object.entries(hours).forEach(([h, v]) => { sums[h] = (sums[h] || 0) + v; })
        );
        const best = Object.entries(sums).sort((a, b) => b[1] - a[1])[0];
        if (!best) return null;
        // Chế độ ngắn: khóa cột là mốc thời gian (ms) → hiển thị giờ:phút thay vì ép thành 'giờ' (ra số dài vô nghĩa).
        return short ? fmtHM(Number(best[0])) : `${String(best[0]).padStart(2, '0')}:00`;
    }, [matrix, short]);
    const kpiItems = [
        { key: 'zones', label: 'Khu vực có dữ liệu', value: zones.length, icon: MapPin, tone: 'blue', loading },
        { key: 'average', label: 'Tổng lượt qua', value: fmtCount(totalCount), hint: 'Mọi khu, cả khoảng đã chọn', icon: Users, tone: 'green', loading },
        { key: 'busiest', label: 'Khu đông nhất', value: busiest?.zoneName || '—', hint: busiest ? `${fmtCount(busiest.totalCount)} lượt · đỉnh ${busiest.peakOccupancy} lượt/phút` : null, icon: Flame, tone: 'amber', compactValue: true, loading },
        { key: 'peak-hour', label: 'Giờ cao điểm', value: peakHour || '—', hint: 'Toàn khuôn viên', icon: Activity, tone: 'slate', loading },
    ];

    // Bộ lọc đang chọn (có thể nhiều mục) viết thành chữ cho tệp xuất.
    const buildingText = filterValues(building).join(', ');
    const floorText = filterValues(floor).map(floorLabel).join(', ');
    const groupText = groups.filter((g) => filterValues(groupId).includes(g.id)).map((g) => g.group_name).join(', ');

    const handleExport = async (format, extra = {}) => {
        if (!zones.length) {
            toast.error('Chưa có dữ liệu để xuất.');
            return { success: false, message: 'Chưa có dữ liệu để xuất báo cáo.' };
        }
        setBusyFormat(format);
        try {
            const end = short ? new Date() : new Date(`${to}T23:59:59`);
            const begin = short ? new Date(end.getTime() - SHORT_PRESETS[preset] * 60000) : new Date(`${from}T00:00:00`);
            const exportedAt = new Date();
            const zoneMeta = Object.fromEntries(zones.map((z) => [z.zoneId, z]));
            const labelOf = (r) => densityLabel(r || 0).text;
            const fillOf = (r) => (r >= 0.8 ? 'FEE2E2' : r >= 0.5 ? 'FEF3C7' : 'DCFCE7');

            const overview = zones.map((z, i) => ({
                rank: i + 1,
                zone: z.zoneName,
                building: z.building || '',
                floor: z.floor || '',
                total: Number(z.totalCount) || 0,
                peak: z.peakOccupancy,
                peakAt: toDate(z.peakAt),
                density: Math.round((z.relativeDensity || 0) * 100) / 100,
                level: labelOf(z.relativeDensity),
                _ratio: z.relativeDensity || 0,
            }));

            const matrixCols = [
                { header: 'Khu vực', key: 'zone', width: 28 },
                { header: 'Tòa nhà', key: 'building', width: 14 },
                { header: 'Tầng', key: 'floor', width: 8, align: 'center' },
                ...activeHours.map((h) => ({ header: columnLabel(h), key: `c${h}`, width: short ? 9 : 7, align: 'center', numFmt: '0' })),
            ];
            const matrixRows = zones.map((z) => {
                const row = { zone: z.zoneName, building: z.building || '', floor: z.floor || '' };
                activeHours.forEach((h) => {
                    const v = matrix.values[z.zoneId]?.[h];
                    row[`c${h}`] = v == null ? '' : Math.round(v);
                });
                return row;
            });

            const detail = data.series
                .slice()
                .sort((a, b) => a.hourBucket.localeCompare(b.hourBucket) || (zoneName[a.zoneId] || '').localeCompare(zoneName[b.zoneId] || '', 'vi'))
                .map((p, i) => {
                    const z = zoneMeta[p.zoneId] || {};
                    return {
                        stt: i + 1,
                        time: toDate(p.hourBucket),
                        zone: zoneName[p.zoneId] || p.zoneId,
                        building: z.building || '',
                        floor: z.floor || '',
                        group: groupText || 'Tất cả camera',
                        total: Number(p.totalCount) || 0,
                        peak: p.peakOccupancy,
                    };
                });

            await downloadReport({
                format,
                standard: extra,
                period: { from: begin, to: end },
                docTitle: 'Lưu lượng và mật độ người tại các khu vực',
                dataSource: 'Hệ thống VISMA — camera đếm người tại các khu vực công cộng',
                fileName: `Heatmap-luu-luong_${exportedAt.toISOString().slice(0, 16).replace(/[-:T]/g, '')}`,
                title: 'BÁO CÁO LƯU LƯỢNG & BẢN ĐỒ NHIỆT KHU VỰC',
                subtitle: 'Số người ghi nhận bởi camera đếm người tại các khu vực công cộng',
                info: [
                    { section: 'Phạm vi báo cáo' },
                    ['Khoảng thời gian', `${fmtVN(begin)}  →  ${fmtVN(end)}`],
                    ['Độ chi tiết dữ liệu', short ? 'Theo phút (xem diễn biến ngắn hạn)' : 'Theo giờ'],
                    ['Tòa nhà', buildingText || 'Tất cả tòa nhà'],
                    ['Tầng', floorText || 'Tất cả tầng'],
                    ['Nhóm camera', groupText || 'Tất cả camera'],
                    { section: 'Kết quả tổng hợp' },
                    ['Số khu vực có dữ liệu', zones.length],
                    ['Khu đông nhất', busiest ? `${busiest.zoneName} (${fmtCount(busiest.totalCount)} lượt; đỉnh ${busiest.peakOccupancy} lượt/phút lúc ${fmtVN(busiest.peakAt)})` : ''],
                    ['Giờ cao điểm toàn khuôn viên', peakHour],
                    ['Tổng lượt qua (mọi khu)', totalCount],
                    { section: 'Thông tin xuất' },
                    ['Người xuất', currentUserName()],
                    ['Thời điểm xuất', fmtVN(exportedAt)],
                    { section: 'Chú giải' },
                    ['Lượt qua', 'Số lần người đi qua vạch đếm của camera (vào + ra); 1 người đi vào rồi đi ra = 2 lượt'],
                    ['Đỉnh', 'Số lượt qua lớn nhất trong 1 phút'],
                    ['Mật độ tương đối', 'Đỉnh của khu so với khu đông nhất (1.00 = đông nhất). ≥ 0.8: Rất đông · 0.5–0.8: Đông · < 0.5: Bình thường'],
                    ['Rất đông', '≥ 0.8', { fill: 'FEE2E2', color: 'B91C1C' }],
                    ['Đông', '0.5 – 0.8', { fill: 'FEF3C7', color: 'B45309' }],
                    ['Bình thường', '< 0.5', { fill: 'DCFCE7', color: '15803D' }],
                ],
                sheets: [
                    {
                        name: 'Tổng quan khu vực',
                        freezeCols: 2,
                        columns: [
                            { header: 'Hạng', key: 'rank', width: 7, align: 'center' },
                            { header: 'Khu vực', key: 'zone', width: 30 },
                            { header: 'Tòa nhà', key: 'building', width: 14 },
                            { header: 'Tầng', key: 'floor', width: 8, align: 'center' },
                            { header: 'Tổng lượt qua', key: 'total', width: 14, numFmt: '#,##0' },
                            { header: 'Đỉnh (lượt/phút)', key: 'peak', width: 15 },
                            { header: 'Thời điểm đỉnh', key: 'peakAt', width: 20 },
                            { header: 'Mật độ tương đối', key: 'density', width: 16, numFmt: '0.00' },
                            { header: 'Mức độ', key: 'level', width: 14, align: 'center' },
                        ],
                        rows: overview,
                        cellStyle: (row, key) => (key === 'level' || key === 'density' ? { fill: fillOf(row._ratio), bold: key === 'level' } : undefined),
                    },
                    {
                        name: short ? 'Ma trận khu vực × phút' : 'Ma trận khu vực × giờ',
                        note: `${short ? 'Số lượt qua trong từng mốc phút' : dayCount > 1 ? `Số lượt qua trung bình mỗi ngày theo giờ (${dayCount} ngày)` : 'Số lượt qua theo giờ'}; màu đậm = đông hơn (so với ô đông nhất = ${Math.round(matrix.max)} lượt).`,
                        freezeCols: 3,
                        columns: matrixCols,
                        rows: matrixRows,
                        cellStyle: (row, key, v) => {
                            if (!key.startsWith('c')) return undefined;
                            const ratio = v === '' || matrix.max === 0 ? null : v / matrix.max;
                            return { fill: densityColor(ratio), color: ratio >= 0.6 ? 'FFFFFF' : '334155' };
                        },
                    },
                    {
                        name: short ? 'Chi tiết theo phút' : 'Chi tiết theo giờ',
                        freezeCols: 3,
                        columns: [
                            { header: 'STT', key: 'stt', width: 7, align: 'center' },
                            { header: 'Thời gian', key: 'time', width: 20 },
                            { header: 'Khu vực', key: 'zone', width: 30 },
                            { header: 'Tòa nhà', key: 'building', width: 14 },
                            { header: 'Tầng', key: 'floor', width: 8, align: 'center' },
                            { header: 'Nhóm camera lọc', key: 'group', width: 22 },
                            { header: 'Tổng lượt qua', key: 'total', width: 14, numFmt: '#,##0' },
                            { header: 'Đỉnh (lượt/phút)', key: 'peak', width: 15 },
                        ],
                        rows: detail,
                    },
                ],
            });
            toast.success(extra.mode === 'standard' ? `Đã tải bản quy chuẩn (${format.toUpperCase()}).` : format === 'pdf' ? 'Đã mở bản in — chọn “Lưu thành PDF”.' : `Đã xuất báo cáo ${({ xlsx: 'Excel', pdf: 'PDF', docx: 'Word' })[format]}.`);
        } catch (err) {
            return { success: false, message: err?.message || 'Không xuất được báo cáo.' };
        } finally {
            setBusyFormat(null);
        }
    };

    const inputCls = 'px-[0.75rem] py-2 bg-slate-50 border border-platinum-tint rounded-xl text-xs focus:outline-none focus:border-action-blue text-midnight-indigo';

    return (
        <div data-page-surface="wide" className="space-y-6 p-6 max-w-7xl mx-auto">
            {/* Header */}
            <div className="zone-traffic-header border-b border-platinum-tint pb-[1.25rem]">
                <div className="zone-traffic-heading min-w-0 flex-1">
                    <PageHeading badge="Khuôn viên" icon={<Activity className="w-6 h-6 text-action-blue" />} data-page-title className="text-xl font-bold text-midnight-indigo flex items-center gap-2.5">
                        Lưu lượng & Bản đồ nhiệt khu vực công cộng
                    </PageHeading>
                    <p data-page-description className="text-xs text-slate-blue mt-1">
                        Số lượt người đi qua vạch đếm (vào + ra) tại hành lang, sảnh và khu học tập; phát hiện khu vực và khung giờ đông nhất.
                    </p>
                </div>
                <ReportActions>
                    <ExportMenu compact askMode initialRange={short ? undefined : { from, to }} filterSummary={[short ? `${SHORT_PRESETS[preset]} phút gần nhất` : `Từ ${from} đến ${to}`, buildingText ? `Tòa nhà: ${buildingText}` : 'Tất cả tòa nhà', floorText ? `Tầng: ${floorText}` : 'Tất cả tầng', groupText ? `Nhóm camera: ${groupText}` : 'Tất cả nhóm camera']} onExport={handleExport} busyFormat={busyFormat} disabled={loading || !zones.length} disabledReason={loading ? 'Đang tải dữ liệu. Vui lòng chờ.' : undefined} />
                    <RefreshButton
                        type="button"
                        onClick={() => fetchData(false)}
                        busy={loading}
                    />
                </ReportActions>
            </div>

            {/* Filter Bar */}
            <FilterBar variant="card" className="zone-traffic-filters bg-white p-[1rem] rounded-2xl border border-platinum-tint shadow-sm flex flex-wrap gap-[1rem]">
                <div className="camai-filter-field space-y-1">
                    <label htmlFor="zone-traffic-preset" className="block text-[10px] font-bold text-slate-blue uppercase">Bộ lọc nhanh</label>
                    <select id="zone-traffic-preset" value={preset} onChange={event => handlePreset(event.target.value)} className={`${inputCls} font-semibold`}>
                        <option value="5m">5 phút gần nhất</option>
                        <option value="10m">10 phút gần nhất</option>
                        <option value="30m">30 phút gần nhất</option>
                        <option value="1h">1 giờ gần nhất</option>
                        <option value="day">Hôm nay</option>
                        <option value="week">7 ngày gần nhất</option>
                        <option value="month">30 ngày gần nhất</option>
                        <option value="custom">Tùy chọn khoảng</option>
                    </select>
                    {short && (
                        <label className="zone-traffic-auto-refresh flex flex-wrap items-center gap-2 text-xs font-semibold text-midnight-indigo">
                            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
                            Tự làm mới mỗi {AUTO_REFRESH_MS / 1000} giây
                            {lastUpdated && <span className="font-normal text-slate-400">· cập nhật {lastUpdated.toLocaleTimeString('vi-VN')}</span>}
                        </label>
                    )}
                </div>
                {preset === 'custom' && (
                    <>
                        <div className="camai-filter-field space-y-1">
                            <label className="block text-[10px] font-bold text-slate-blue uppercase">Từ ngày</label>
                            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
                        </div>
                        <div className="camai-filter-field space-y-1">
                            <label className="block text-[10px] font-bold text-slate-blue uppercase">Đến ngày</label>
                            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} />
                        </div>
                    </>
                )}
                <div className="camai-filter-field space-y-1">
                    <label className="block text-[10px] font-bold text-slate-blue uppercase">Tòa nhà</label>
                    <FilterMultiSelect value={building} onChange={(e) => handleBuildingChange(e.target.value)} className={inputCls}>
                        <option value="">Tất cả tòa nhà</option>
                        {buildingOptions.map((b) => <option key={b} value={b}>{b}</option>)}
                    </FilterMultiSelect>
                </div>
                <div className="camai-filter-field space-y-1">
                    <label className="block text-[10px] font-bold text-slate-blue uppercase">Tầng</label>
                    <FilterMultiSelect value={floor} onChange={(e) => changePlace(building, e.target.value)} className={inputCls}>
                        <option value="">Tất cả tầng</option>
                        {floorOptions.map((f) => <option key={f} value={f}>{floorLabel(f)}</option>)}
                    </FilterMultiSelect>
                </div>
                <div className="camai-filter-field space-y-1">
                    <label className="block text-[10px] font-bold text-slate-blue uppercase">Nhóm camera</label>
                    <FilterMultiSelect value={groupId} onChange={(e) => setGroupId(e.target.value)} className={inputCls}>
                        <option value="">Tất cả camera</option>
                        {groupOptions.map((g) => <option key={g.id} value={g.id}>{g.group_name}</option>)}
                    </FilterMultiSelect>
                </div>

            </FilterBar>

            {error && (
                <div role="alert" className="p-[1rem] bg-red-50 border border-red-200 text-red-700 rounded-2xl flex items-start text-sm">
                    <Info className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
                    <p>{error}</p>
                </div>
            )}

            {/* Summary Cards */}
            <KpiTiles items={kpiItems} maxVisible={4} ariaLabel="Thống kê lưu lượng khu vực" />

            {/* Heatmap matrix */}
            <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm overflow-hidden">
                <div className="px-6 py-[1rem] border-b border-platinum-tint bg-cloud-mist/30 flex flex-wrap items-center justify-between gap-[0.75rem]">
                    <h3 className="font-bold text-midnight-indigo text-sm">
                        {short ? `Lượt qua theo khu vực × phút (${SHORT_PRESETS[preset]} phút gần nhất)` : dayCount > 1 ? `Lượt qua theo khu vực × giờ (TB mỗi ngày, ${dayCount} ngày)` : 'Lượt qua theo khu vực × giờ'}
                    </h3>
                    <div data-ui-text="primary" className="flex items-center gap-1.5 text-[10px] text-slate-blue font-semibold">
                        Thưa
                        {[0.1, 0.3, 0.5, 0.7, 0.9].map((r) => (
                            <span key={r} className="w-5 h-3 rounded" style={{ backgroundColor: densityColor(r) }} />
                        ))}
                        Đông
                    </div>
                </div>
                <PaginatedCollection items={zones} itemLabel="khu vực">
{(camaiPageItems, camaiStartIndex) => (
<div ref={heatmapRef} className="min-w-0 p-[1rem]">
                    {loading ? (
                        <LoadingState compact />
                    ) : zones.length ? (
                        <table className="w-full table-fixed border-separate" style={{ borderSpacing: 3 }}>
                            <colgroup><col style={{ width: '30%', maxWidth: 160 }} />{visibleHours.map(h => <col key={h} />)}</colgroup>
                            <thead>
                                <tr>
                                    <th className="text-left text-[10px] font-bold text-slate-blue uppercase pr-[0.75rem]">Khu vực</th>
                                    {visibleHours.map((h) => (
                                        <th key={h} className={`text-[10px] font-semibold text-slate-blue text-center ${short ? 'w-12' : 'w-9'}`}>{columnLabel(h)}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {camaiPageItems.map((camaiRecord, camaiIndex) => ((z) => (
                                    <tr key={z.zoneId}>
                                        <td className="text-xs font-bold text-midnight-indigo pr-[0.75rem] whitespace-normal break-words">
                                            {z.zoneName}
                                            {(z.building || z.floor) && (
                                                <span data-ui-text="secondary" className="block text-[10px] font-medium text-slate-400">
                                                    {[z.building, z.floor && floorLabel(z.floor)].filter(Boolean).join(' · ')}
                                                </span>
                                            )}
                                        </td>
                                        {visibleHours.map((h) => {
                                            const v = matrix.values[z.zoneId]?.[h];
                                            const ratio = v == null || matrix.max === 0 ? null : v / matrix.max;
                                            return (
                                                <td
                                                    key={h}
                                                    title={v == null ? 'Không có dữ liệu' : `${z.zoneName} — ${short ? fmtHM(h) : `${String(h).padStart(2, '0')}:00`}: ${dayCount > 1 ? `TB ${round1(v)} lượt/ngày` : `${Math.round(v)} lượt qua`}`}
                                                    className="h-8 rounded-md text-[9px] font-bold text-center"
                                                    style={{ backgroundColor: densityColor(ratio), color: ratio >= 0.6 ? '#fff' : '#334155' }}
                                                >
                                                    {v == null ? '' : fmtCount(Math.round(v))}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))(camaiRecord, camaiStartIndex + camaiIndex, (zones)))}
                            </tbody>
                        </table>
                    ) : (
                        <p className="py-10 text-center text-xs text-slate-400">Không có dữ liệu đếm người trong khoảng thời gian này</p>
                    )}
                </div>
)}
</PaginatedCollection>
                {!loading && zones.length > 0 && heatmapPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 text-xs text-slate-blue" aria-label="Các mốc thời gian bản đồ nhiệt">
                        <span>{columnLabel(visibleHours[0])} – {columnLabel(visibleHours[visibleHours.length - 1])} · {safeHeatmapPage + 1}/{heatmapPages}</span>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="rounded-lg border border-platinum-tint bg-white px-3 py-2 disabled:opacity-40" disabled={safeHeatmapPage === 0} onClick={() => setHeatmapPage(safeHeatmapPage - 1)}>Mốc trước</button>
                            <button type="button" className="rounded-lg border border-platinum-tint bg-white px-3 py-2 disabled:opacity-40" disabled={safeHeatmapPage === heatmapPages - 1} onClick={() => setHeatmapPage(safeHeatmapPage + 1)}>Mốc sau</button>
                        </div>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Line chart */}
                <div className="bg-white p-[1.25rem] rounded-2xl border border-platinum-tint shadow-sm space-y-4 lg:col-span-2">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="font-bold text-midnight-indigo text-sm">Lượt qua theo thời gian (lượt/{short ? 'phút' : 'giờ'})</h3>
                        {hasFocus && (
                            <button
                                type="button"
                                onClick={() => setFocusedZoneIds([])}
                                className="shrink-0 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-action-blue text-[11px] font-bold"
                            >
                                Hiện tất cả khu vực
                            </button>
                        )}
                    </div>
                    <div className="h-72">
                        {loading ? (
                            <LoadingState compact />
                        ) : lineData.length ? (
                            <ResponsiveContainer width="100%" height={288}>
                                <LineChart data={lineData} accessibilityLayer={false}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                    <XAxis
                                        dataKey="hourBucket"
                                        tickFormatter={(v) => (short ? fmtHM(new Date(v).getTime()) : new Date(v).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit' }))}
                                        tickLine={false} axisLine={false} minTickGap={40}
                                        style={{ fontSize: 9, fill: '#64748b' }}
                                    />
                                    <YAxis tickLine={false} axisLine={false} style={{ fontSize: 9, fill: '#64748b' }} />
                                    <Tooltip labelFormatter={(v) => fmtDateTime(v)} />
                                    {zones.map((z, i) => (
                                        <Line
                                            key={z.zoneId}
                                            type="monotone"
                                            dataKey={z.zoneId}
                                            name={zoneName[z.zoneId]}
                                            stroke={LINE_COLORS[i % LINE_COLORS.length]}
                                            strokeWidth={2}
                                            dot={false}
                                            connectNulls
                                            hide={hasFocus && !activeFocusZoneIds.includes(z.zoneId)}
                                        />
                                    ))}
                                </LineChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400">Không có dữ liệu</div>
                        )}
                    </div>
                    {!loading && lineData.length > 0 && (
                        <div className="flex flex-wrap justify-center gap-2">
                            {zones.map((z, i) => {
                                const color = LINE_COLORS[i % LINE_COLORS.length];
                                const selected = activeFocusZoneIds.includes(z.zoneId);
                                const dimmed = hasFocus && !selected;
                                return (
                                    <button
                                        key={z.zoneId}
                                        type="button"
                                        onClick={() => toggleFocusZone(z.zoneId)}
                                        aria-pressed={selected}
                                        title={selected ? 'Bấm để bỏ chọn khu vực này' : 'Bấm để chọn thêm khu vực này'}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all ${selected ? 'border-current bg-white shadow-sm' : 'border-transparent hover:bg-slate-50'} ${dimmed ? 'opacity-40' : ''}`}
                                        style={{ color }}
                                    >
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                        {zoneName[z.zoneId]}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Zone ranking */}
                <div className="bg-white rounded-2xl border border-platinum-tint shadow-sm overflow-hidden">
                    <div className="px-[1.25rem] py-[1rem] border-b border-platinum-tint bg-cloud-mist/30">
                        <h3 className="font-bold text-midnight-indigo text-sm">Mật độ theo khu vực</h3>
                    </div>
                    <div className="divide-y divide-platinum-tint">
                        {loading ? (
                            <LoadingState compact />
                        ) : zones.length ? (
                            zones.map((z) => {
                                const lbl = densityLabel(z.relativeDensity || 0);
                                return (
                                    <div key={z.zoneId} className="px-[1.25rem] py-[0.75rem] space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span data-ui-text="primary" className="text-xs font-bold text-midnight-indigo truncate">{z.zoneName}</span>
                                            <span data-ui-text="badge" className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${lbl.cls}`}>{lbl.text}</span>
                                        </div>
                                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                            <div
                                                className="h-full rounded-full"
                                                style={{ width: `${Math.round((z.relativeDensity || 0) * 100)}%`, backgroundColor: densityColor(z.relativeDensity) }}
                                            />
                                        </div>
                                        <p data-ui-text="secondary" className="text-[10px] text-slate-blue">
                                            {fmtCount(z.totalCount)} lượt · Đỉnh {z.peakOccupancy} lượt/phút lúc {fmtDateTime(z.peakAt)}
                                        </p>
                                    </div>
                                );
                            })
                        ) : (
                            <p className="py-10 text-center text-xs text-slate-400">Không có dữ liệu</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ZoneTrafficAnalytics;
