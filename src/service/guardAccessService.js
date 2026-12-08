import { buildQuery, get, post } from '../utils/request';
import GUARD_DEMO_FACES from '../assets/guardDemoFaces';

export const guardGates = [
    { id: 'main-in', name: 'Cổng chính', direction: 'in', cameraName: 'Camera cổng chính - vào' },
    { id: 'main-out', name: 'Cổng chính', direction: 'out', cameraName: 'Camera cổng chính - ra' },
    { id: 'side-in', name: 'Cổng phụ', direction: 'in', cameraName: 'Camera cổng phụ - vào' },
    { id: 'side-out', name: 'Cổng phụ', direction: 'out', cameraName: 'Camera cổng phụ - ra' }
];

const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const startOfLocalDay = (value) => {
    const date = value ? new Date(`${value}T00:00:00`) : new Date();
    if (Number.isNaN(date.getTime())) {
        const fallback = new Date();
        fallback.setHours(0, 0, 0, 0);
        return fallback;
    }
    date.setHours(0, 0, 0, 0);
    return date;
};

const addDays = (date, days) => {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
};

const getPresenceRange = ({ fromDate, toDate, rangeMode = 'day', anchorDate = todayKey() } = {}) => {
    if (fromDate && toDate) {
        return { start: startOfLocalDay(fromDate), end: addDays(startOfLocalDay(toDate), 1) };
    }
    const anchor = startOfLocalDay(anchorDate);
    if (rangeMode === 'week') {
        const day = anchor.getDay();
        const mondayOffset = day === 0 ? -6 : 1 - day;
        const start = addDays(anchor, mondayOffset);
        const end = addDays(start, 7);
        return { start, end };
    }
    return { start: anchor, end: addDays(anchor, 1) };
};

const isEventInRange = (event, range) => {
    const time = new Date(event?.occurredAt).getTime();
    return Number.isFinite(time) && time >= range.start.getTime() && time < range.end.getTime();
};

export const filterGuardGateEvents = (events, options = {}) => {
    const range = getPresenceRange(options);
    return events.filter(event => isEventInRange(event, range));
};

const formatTime = (date) => new Date(date).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
});

const formatDate = (date) => new Date(date).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
});

const formatDuration = (minutes) => {
    const safeMinutes = Math.max(0, Math.round(minutes || 0));
    const hours = Math.floor(safeMinutes / 60);
    const mins = safeMinutes % 60;
    if (!hours) return `${mins} phút`;
    if (!mins) return `${hours} giờ`;
    return `${hours} giờ ${mins} phút`;
};

const buildSnapshot = (person, gate, status, plateNumber = person.plateNumber) => {
    const color = status === 'authorized' ? '#059669' : '#dc2626';
    const initial = (person.name || '?').trim().charAt(0).toUpperCase();
    const face = GUARD_DEMO_FACES[person.id];
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="360" height="210" viewBox="0 0 360 210">
            <rect width="360" height="210" rx="16" fill="#101827"/>
            <rect x="16" y="16" width="328" height="178" rx="12" fill="#1f2937" stroke="#334155"/>
            <text x="180" y="34" text-anchor="middle" font-family="Arial" font-size="10" font-weight="700" fill="#93c5fd">CAMAI GATE FACEID</text>
            ${face
                ? `<defs><clipPath id="faceClip"><circle cx="180" cy="94" r="32"/></clipPath></defs>
            <image href="${face}" x="148" y="62" width="64" height="64" preserveAspectRatio="xMidYMid slice" clip-path="url(#faceClip)"/>
            <circle cx="180" cy="94" r="34" fill="none" stroke="${color}" stroke-width="3"/>`
                : `<circle cx="180" cy="94" r="34" fill="${color}"/>
            <text x="180" y="105" text-anchor="middle" font-family="Arial" font-size="32" font-weight="700" fill="#fff">${initial}</text>`}
            <text x="180" y="145" text-anchor="middle" font-family="Arial" font-size="18" font-weight="700" fill="#fff">${person.code}</text>
            <text x="180" y="164" text-anchor="middle" font-family="Arial" font-size="13" font-weight="700" fill="#bfdbfe">${plateNumber || '--'}</text>
            <text x="180" y="181" text-anchor="middle" font-family="Arial" font-size="11" fill="#cbd5e1">${gate.name} - ${gate.direction === 'in' ? 'VÀO' : 'RA'}</text>
            <text x="180" y="195" text-anchor="middle" font-family="Arial" font-size="9" fill="#94a3b8">${new Date().toLocaleString('vi-VN')}</text>
        </svg>
    `;
    return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
};

export const fetchGuardGateEvents = async (params = {}) => {
    const response = await get(`/admin/gate-access-logs${buildQuery({
        page: params.page || 1,
        limit: params.limit || 100,
        from: params.from,
        to: params.to
    })}`, { skipToast: true });
    const rows = Array.isArray(response?.data) ? response.data : [];
    return rows.map(item => {
        const meta = item.metadata_json || {};
        const direction = item.direction === 'leave' ? 'out' : 'in';
        const occurredAt = item.access_time || new Date().toISOString();
        const status = meta.accessStatus || 'authorized';
        const gate = guardGates.find(candidate => candidate.id === meta.gateId);
        return {
            id: item.id,
            userId: item.user?.user_id || null,
            personCode: meta.personCode || item.user?.employee_code || item.user?.email || '--',
            personName: item.user?.full_name || (status === 'denied' ? 'Người lạ chưa xác định' : 'Người dùng'),
            personRole: meta.personRole || item.user?.position_title || 'Người dùng',
            gateId: meta.gateId || item.zone_id || 'api-gate',
            gateName: item.zone_name || 'Cổng ra vào',
            cameraName: gate?.cameraName || (item.zone_name ? `Camera ${item.zone_name}` : 'Camera cổng'),
            direction,
            occurredAt,
            dateText: formatDate(occurredAt),
            timeText: formatTime(occurredAt),
            status,
            statusLabel: status === 'authorized' ? 'Hợp lệ' : 'Từ chối',
            reason: meta.reason || 'Dữ liệu lấy từ nhật ký ra/vào cổng trên backend.',
            accessMatched: status === 'authorized',
            plateNumber: item.plate_number || null,
            plateStatus: meta.scenario === 'plate_mismatch' ? 'mismatch' : item.plate_number ? 'matched' : 'unknown',
            snapshot: meta.snapshotImageBase64 || null,
            presenceDurationMinutes: item.duration_seconds ? Math.round(Number(item.duration_seconds) / 60) : null,
            presenceDurationText: item.duration_seconds ? formatDuration(Number(item.duration_seconds) / 60) : '--'
        };
    });
};

// The list API caps each page at 100; collect the selected interval for statistics and CSV.
export const fetchGuardGateEventsInRange = async (fromDate, toDate) => {
    const range = getPresenceRange({ fromDate, toDate });
    const params = {
        from: range.start.toISOString(),
        to: new Date(range.end.getTime() - 1).toISOString(),
        limit: 100
    };
    const events = [];
    for (let page = 1; ; page += 1) {
        const batch = await fetchGuardGateEvents({ ...params, page });
        events.push(...batch);
        if (batch.length < params.limit) return events;
    }
};

export const scanGuardGateEvent = async ({ gateId = 'main-in', scenario = 'authorized', snapshotImageBase64 } = {}) => {
    const gate = guardGates.find(item => item.id === gateId) || guardGates[0];
    const response = await post('/admin/gate-access-logs/scan', {
        gateId,
        direction: gate.direction,
        scenario,
        snapshotImageBase64
    }, { skipToast: true });
    const event = response?.data?.event;
    if (!event) {
        return {
            success: response?.success !== false,
            warning: Boolean(response?.data?.warning),
            duplicate: Boolean(response?.data?.duplicate),
            duplicateReason: response?.data?.duplicateReason,
            retryAfterSeconds: response?.data?.retryAfterSeconds,
            message: response?.message || response?.data?.message
        };
    }
    const meta = event.metadata_json || {};
    const direction = event.direction === 'leave' ? 'out' : 'in';
    const occurredAt = event.access_time || new Date().toISOString();
    const status = meta.accessStatus || 'authorized';
    return {
        success: true,
        event: {
            id: event.id,
            userId: event.user_id || null,
            personCode: event.person_code || '--',
            personName: event.person_name || 'Người dùng',
            personRole: event.person_role || 'Người dùng',
            gateId,
            gateName: event.zone_name || gate.name,
            cameraName: gate.cameraName,
            direction,
            occurredAt,
            dateText: formatDate(occurredAt),
            timeText: formatTime(occurredAt),
            status,
            statusLabel: status === 'authorized' ? 'Hợp lệ' : 'Từ chối',
            reason: meta.reason || response?.message || 'Đã ghi nhận lượt qua cổng.',
            accessMatched: status === 'authorized',
            plateNumber: event.plate_number || null,
            plateStatus: meta.scenario === 'plate_mismatch' ? 'mismatch' : event.plate_number ? 'matched' : 'unknown',
            snapshot: meta.snapshotImageBase64 || snapshotImageBase64 || buildSnapshot({ name: event.person_name || 'Người dùng', code: event.person_code || '--' }, gate, status, event.plate_number),
            recognitionProvider: meta.recognitionProvider || 'demo-fallback',
            source: snapshotImageBase64 ? 'webcam' : 'backend-camera',
            presenceDurationMinutes: null,
            presenceDurationText: '--'
        }
    };
};

const buildPersonPresence = (events, person, now = Date.now(), range = getPresenceRange()) => {
    const rangeEvents = events
        .filter(event => event.userId === person.id && event.status === 'authorized' && isEventInRange(event, range))
        .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
    let lastEntry = null;
    let totalMinutes = 0;
    let lastEvent = null;

    rangeEvents.forEach(event => {
        lastEvent = event;
        if (event.direction === 'in') {
            lastEntry = event;
            return;
        }
        if (event.direction === 'out' && lastEntry) {
            totalMinutes += (new Date(event.occurredAt).getTime() - new Date(lastEntry.occurredAt).getTime()) / 60000;
            lastEntry = null;
        }
    });

    if (lastEntry) {
        const rangeEndTime = Math.min(now, range.end.getTime());
        totalMinutes += (rangeEndTime - new Date(lastEntry.occurredAt).getTime()) / 60000;
    }
    const rangeIncludesNow = range.start.getTime() <= now && now < range.end.getTime();

    return {
        userId: person.id,
        personCode: person.code,
        personName: person.name,
        personRole: person.role,
        isPresent: Boolean(lastEntry) && rangeIncludesNow,
        isOpenInRange: Boolean(lastEntry),
        lastDirection: lastEvent?.direction || null,
        lastGateName: lastEvent?.gateName || '--',
        plateNumber: person.plateNumber,
        lastSeenAt: lastEvent?.occurredAt || null,
        lastSeenText: lastEvent ? `${formatTime(lastEvent.occurredAt)} · ${lastEvent.direction === 'in' ? 'Vào' : 'Ra'}` : 'Chưa ghi nhận hôm nay',
        totalPresenceMinutes: Math.max(0, Math.round(totalMinutes)),
        totalPresenceText: totalMinutes > 0 ? formatDuration(totalMinutes) : '--'
    };
};

export const buildGuardSummary = (events, options = {}) => {
    const range = getPresenceRange(options);
    const rangeEvents = events.filter(event => isEventInRange(event, range));
    const authorizedEvents = rangeEvents.filter(event => event.status === 'authorized');
    const entries = authorizedEvents.filter(event => event.direction === 'in').length;
    const exits = authorizedEvents.filter(event => event.direction === 'out').length;
    const alerts = rangeEvents.filter(event => event.status === 'denied').length;
    const now = Date.now();
    // Danh sách người lấy từ chính các lượt hợp lệ (dữ liệu thật từ API), không dùng danh sách mẫu.
    const people = new Map();
    authorizedEvents.forEach(event => {
        if (!event.userId || people.has(event.userId)) return;
        people.set(event.userId, {
            id: event.userId, code: event.personCode, name: event.personName,
            role: event.personRole, plateNumber: event.plateNumber
        });
    });
    const presenceByPerson = [...people.values()].map(person => buildPersonPresence(events, person, now, range));
    const peopleWithPresence = presenceByPerson.filter(person => person.lastDirection);
    const totalPresenceMinutes = peopleWithPresence.reduce((sum, person) => sum + person.totalPresenceMinutes, 0);
    const presentPeople = peopleWithPresence.filter(person => person.isPresent);
    return {
        entries,
        exits,
        alerts,
        present: presentPeople.length,
        presenceMinutes: totalPresenceMinutes,
        presenceText: formatDuration(totalPresenceMinutes),
        presencePeopleCount: peopleWithPresence.length,
        presenceByPerson: peopleWithPresence
    };
};

export const exportGuardGateEventsCsv = (events = []) => {
    const rows = [
        ['Thời gian', 'Ngày', 'Người qua cổng', 'Mã', 'Vai trò', 'Cổng', 'Camera', 'Hướng', 'Biển số', 'Trạng thái biển số', 'Đối chiếu', 'Thời gian hiện diện'],
        ...events.map(event => [
            event.timeText,
            event.dateText,
            event.personName,
            event.personCode,
            event.personRole,
            event.gateName,
            event.cameraName,
            event.direction === 'in' ? 'Vào' : 'Ra',
            event.plateNumber || '',
            event.plateStatus === 'matched' ? 'Khớp' : event.plateStatus === 'mismatch' ? 'Sai biển số' : 'Chưa xác minh',
            event.statusLabel,
            event.presenceDurationText || '--'
        ])
    ];
    const csv = rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nhat-ky-ra-vao-cong-${todayKey()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
};
