import { currentUserName, DATE_FMT, fmtVN, toDate } from './exportExcel';
import { CATEGORY_MAP, CHECK_IN_METHOD_MAP, excuseText } from '../constants/attendanceLabels';
import { meetingPlace } from './meetingPlace';

/**
 * Dựng nội dung file Excel cho các màn hình điểm danh / chuyên cần cuộc họp.
 * Mỗi hàm trả về cấu hình cho `downloadReport` (utils/exportExcel).
 */

const MINUTE_FMT = 'dd/mm/yyyy hh:mm';
const PERCENT_FMT = '0.0%';
const PHASE_LABEL = { ended: 'Đã kết thúc', in_progress: 'Đang diễn ra', upcoming: 'Sắp diễn ra' };
const MEETING_STATUS_LABEL = { in_progress: 'Đang diễn ra', completed: 'Đã kết thúc', cancelled: 'Đã hủy' };
const ATTENDANCE_STATUS_LABEL = {
    not_checked_in: 'Chưa điểm danh', present: 'Có mặt', late: 'Đi trễ',
    left_early: 'Về sớm', absent: 'Vắng mặt', pending_review: 'Chờ xác minh',
};
const DIRECTION_LABEL = { enter: 'Vào', leave: 'Ra', seen: 'Ghi nhận' };

const RATE_NOTE = 'Tỷ lệ tham dự = (Có mặt + Đi trễ + Về sớm) / số lượt được mời, không tính lượt có lý do đã duyệt.';

const categoryLabel = (category) => CATEGORY_MAP[category]?.label || category || '';
const percent = (value) => (value === undefined || value === null || value === '' ? null : Number(value) / 100);
const dayText = (day) => (day ? day.split('-').reverse().join('/') : '');
const periodText = (from, to) => `${dayText(from)} đến ${dayText(to)}`;
const requireRows = (rows, message) => { if (!rows?.length) throw new Error(message); };
const exportedInfo = () => [
    { section: 'Thông tin xuất' },
    ['Người xuất', currentUserName()],
    ['Thời điểm xuất', fmtVN(new Date())],
];
/** Bỏ ký tự khó dùng trong tên file, giữ tiếng Việt. */
const filePart = (text) => String(text || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

/**
 * Tải hết mọi trang của một danh sách. Báo lỗi khi thiếu dữ liệu: file báo cáo thiếu người mà không ai biết
 * thì tệ hơn là không xuất được.
 */
export const loadAllItems = async (fetchPage, { pageSize = 100 } = {}) => {
    const items = [];
    for (let page = 1; ; page += 1) {
        // eslint-disable-next-line no-await-in-loop
        const res = await fetchPage({ page, limit: pageSize });
        if (!res || res.success === false || !res.data) throw new Error(res?.message || 'Không tải được dữ liệu để xuất');
        const rows = Array.isArray(res.data) ? res.data : (res.data.items || []);
        const total = Number(res.data.total ?? res.data.meta?.total ?? res.meta?.total ?? rows.length);
        items.push(...rows);
        if (items.length >= total) return items;
        if (!rows.length) throw new Error('Chưa tải đủ dữ liệu, vui lòng thử lại');
    }
};

const COUNT_KEY = { present: 'present', late: 'late', left_early: 'leftEarly', absent: 'absent', excused: 'excused', not_arrived: 'notArrived', upcoming: 'notArrived' };
const emptyCounts = () => ({ invited: 0, present: 0, late: 0, leftEarly: 0, absent: 0, excused: 0, notArrived: 0, lateMinutes: 0, points: 0 });
const addRecord = (row, record) => {
    row.invited += 1;
    const key = COUNT_KEY[record.category];
    if (key) row[key] += 1;
    if (record.category === 'late') row.lateMinutes += Number(record.lateMinutes) || 0;
    row.points += Number(record.points) || 0;
};
const attendanceRate = (row) => {
    const base = row.invited - row.excused;
    return base > 0 ? (row.present + row.late + row.leftEarly) / base : null;
};
const numbered = (rows) => rows.map((row, index) => ({ stt: index + 1, ...row }));

const STT = { header: 'STT', key: 'stt', width: 6, align: 'center' };
const PERSON_COLUMNS = [
    { header: 'Họ tên', key: 'name', width: 26 },
    { header: 'Mã cán bộ', key: 'code', width: 14 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Đơn vị', key: 'department', width: 28 },
];
const COUNT_COLUMNS = [
    { header: 'Có mặt', key: 'present', width: 10 },
    { header: 'Đi trễ', key: 'late', width: 10 },
    { header: 'Về sớm', key: 'leftEarly', width: 10 },
    { header: 'Vắng mặt', key: 'absent', width: 10 },
    { header: 'Có lý do', key: 'excused', width: 10 },
];
const personOf = (i) => ({ name: i.fullName || '', code: i.employeeCode || '', email: i.email || '', department: i.departmentName || '' });

/** Danh sách điểm danh của mọi cuộc họp trong kỳ: theo cuộc họp, theo nhân sự (tính KPI) và từng lượt. */
export const buildAttendanceListReport = ({ records, from, to, departmentLabel = '', search = '' }) => {
    requireRows(records, 'Không có dữ liệu điểm danh trong khoảng thời gian đang chọn');
    const meetings = new Map();
    const people = new Map();
    records.forEach((r) => {
        if (!meetings.has(r.meetingId)) {
            meetings.set(r.meetingId, {
                code: r.meetingCode || '', title: r.title || '', start: toDate(r.startTime), end: toDate(r.endTime),
                room: r.roomName || '', host: r.hostName || '', ended: r.phase === 'ended', phase: PHASE_LABEL[r.phase] || '', ...emptyCounts(),
            });
        }
        addRecord(meetings.get(r.meetingId), r);
        if (r.phase !== 'ended') return;
        if (!people.has(r.userId)) people.set(r.userId, { ...personOf(r), ...emptyCounts() });
        addRecord(people.get(r.userId), r);
    });
    const meetingRows = [...meetings.values()].map((m) => ({ ...m, rate: m.ended ? attendanceRate(m) : null, points: m.ended ? m.points : null }));
    const peopleRows = [...people.values()].map((p) => ({ ...p, rate: attendanceRate(p) }))
        .sort((a, b) => a.department.localeCompare(b.department, 'vi') || a.name.localeCompare(b.name, 'vi'));

    return {
        format: 'xlsx',
        fileName: `danh-sach-diem-danh_${from}_${to}`,
        title: 'Danh sách điểm danh cuộc họp',
        subtitle: `Từ ${periodText(from, to)}`,
        info: [
            { section: 'Phạm vi' },
            ['Khoảng thời gian', periodText(from, to)],
            ['Phòng ban', departmentLabel],
            ['Từ khóa', search],
            { section: 'Tổng hợp' },
            ['Số cuộc họp', meetingRows.length],
            ['Số người (cuộc họp đã kết thúc)', peopleRows.length],
            ['Số lượt được mời', records.length],
            { section: 'Cách tính' },
            ['Tỷ lệ tham dự', RATE_NOTE],
            ['Điểm', 'Theo quy định chuyên cần cuộc họp. Cuộc họp chưa kết thúc thì chưa tính vắng và chưa tính điểm.'],
            ['Không có trong file', 'Cuộc họp không bật điểm danh, chưa có danh sách người tham dự, đã hủy, hoặc diễn ra sau hôm nay.'],
            ...exportedInfo(),
        ],
        sheets: [
            {
                name: 'Theo cuộc họp', note: RATE_NOTE, rows: numbered(meetingRows),
                columns: [STT,
                    { header: 'Mã cuộc họp', key: 'code', width: 18 }, { header: 'Cuộc họp', key: 'title', width: 44, wrap: true },
                    { header: 'Bắt đầu', key: 'start', width: 17, numFmt: MINUTE_FMT }, { header: 'Kết thúc', key: 'end', width: 17, numFmt: MINUTE_FMT },
                    { header: 'Phòng', key: 'room', width: 20 }, { header: 'Chủ trì', key: 'host', width: 24 }, { header: 'Trạng thái', key: 'phase', width: 14 },
                    { header: 'Được mời', key: 'invited', width: 10 }, ...COUNT_COLUMNS, { header: 'Chưa đến', key: 'notArrived', width: 10 },
                    { header: 'Tỷ lệ tham dự', key: 'rate', width: 12, numFmt: PERCENT_FMT }, { header: 'Tổng điểm', key: 'points', width: 10 },
                ],
            },
            {
                name: 'Theo nhân sự', note: `Chỉ tính cuộc họp đã kết thúc. ${RATE_NOTE}`, rows: numbered(peopleRows),
                columns: [STT, ...PERSON_COLUMNS, { header: 'Số cuộc họp được mời', key: 'invited', width: 14 }, ...COUNT_COLUMNS,
                    { header: 'Tổng phút trễ', key: 'lateMinutes', width: 12 }, { header: 'Tỷ lệ tham dự', key: 'rate', width: 12, numFmt: PERCENT_FMT },
                    { header: 'Tổng điểm', key: 'points', width: 10 },
                ],
            },
            {
                name: 'Danh sách điểm danh',
                rows: records.map((r, index) => ({
                    stt: index + 1, date: toDate(r.startTime), meetingCode: r.meetingCode || '', title: r.title || '',
                    start: toDate(r.startTime), end: toDate(r.endTime), room: r.roomName || '', host: r.hostName || '', ...personOf(r),
                    checkIn: toDate(r.checkInTime), checkOut: toDate(r.checkOutTime), status: categoryLabel(r.category),
                    lateMinutes: r.category === 'late' ? Number(r.lateMinutes) || 0 : null,
                    points: r.phase === 'ended' ? Number(r.points) || 0 : null, reason: excuseText(r), note: r.note || '',
                })),
                columns: [STT,
                    { header: 'Ngày họp', key: 'date', width: 12, numFmt: DATE_FMT }, { header: 'Mã cuộc họp', key: 'meetingCode', width: 18 },
                    { header: 'Cuộc họp', key: 'title', width: 44, wrap: true }, { header: 'Bắt đầu', key: 'start', width: 17, numFmt: MINUTE_FMT },
                    { header: 'Kết thúc', key: 'end', width: 17, numFmt: MINUTE_FMT }, { header: 'Phòng', key: 'room', width: 20 },
                    { header: 'Chủ trì', key: 'host', width: 24 }, ...PERSON_COLUMNS,
                    { header: 'Giờ vào', key: 'checkIn', width: 17, numFmt: MINUTE_FMT }, { header: 'Giờ ra', key: 'checkOut', width: 17, numFmt: MINUTE_FMT },
                    { header: 'Tình trạng', key: 'status', width: 14 }, { header: 'Số phút trễ', key: 'lateMinutes', width: 10 },
                    { header: 'Điểm', key: 'points', width: 8 }, { header: 'Lý do', key: 'reason', width: 36, wrap: true }, { header: 'Ghi chú', key: 'note', width: 30, wrap: true },
                ],
            },
        ],
    };
};

const meetingInfo = (meeting = {}) => [
    { section: 'Cuộc họp' },
    ['Cuộc họp', meeting.title],
    ['Bắt đầu', toDate(meeting.startTime), { numFmt: MINUTE_FMT }],
    ['Kết thúc', toDate(meeting.endTime), { numFmt: MINUTE_FMT }],
    ['Phòng', meeting.roomName],
];
const meetingFileName = (prefix, meeting = {}) => {
    const start = toDate(meeting.startTime);
    const day = start ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(start) : '';
    return [prefix, day, filePart(meeting.title)].filter(Boolean).join('_');
};

/** Danh sách điểm danh của một cuộc họp; có `presence` thì thêm thời lượng có mặt do camera, máy điểm danh ghi nhận. */
export const buildMeetingAttendanceReport = ({ meeting, attendance = [], presence }) => {
    const people = new Map(attendance.map((item) => [item.userId, item]));
    (presence || []).forEach((p) => people.set(p.userId, { ...p, ...people.get(p.userId), employeeCode: p.employeeCode, email: p.email, presence: p }));
    const rows = [...people.values()].map((i, index) => ({
        stt: index + 1, ...personOf(i),
        status: i.excuseStatus === 'approved' ? CATEGORY_MAP.excused.label : ATTENDANCE_STATUS_LABEL[i.attendanceStatus] || ATTENDANCE_STATUS_LABEL.not_checked_in,
        checkIn: toDate(i.checkInTime), method: CHECK_IN_METHOD_MAP[i.checkInMethod] || '',
        lateMinutes: i.attendanceStatus === 'late' ? Number(i.lateMinutes) || 0 : null, points: i.penaltyPoints ?? null, reason: excuseText(i),
        minutes: i.presence ? Math.round((Number(i.presence.durationMs) || 0) / 6000) / 10 : null,
        ratio: i.presence ? Number(i.presence.presentRatio) || 0 : null, segments: i.presence ? Number(i.presence.segmentCount) || 0 : null,
    }));
    requireRows(rows, 'Cuộc họp chưa có danh sách người tham dự để xuất');
    const count = (label) => rows.filter((r) => r.status === label).length;
    return {
        format: 'xlsx',
        fileName: meetingFileName('diem-danh', meeting),
        title: 'Danh sách điểm danh cuộc họp',
        subtitle: meeting?.title,
        info: [
            ...meetingInfo(meeting),
            { section: 'Tổng hợp' },
            ['Số người', rows.length],
            ...[...new Set(rows.map((r) => r.status))].map((label) => [label, count(label)]),
            ...exportedInfo(),
        ],
        sheets: [{
            name: 'Danh sách điểm danh', rows,
            // Danh sách điểm danh không kèm mã cán bộ và email; chỉ có khi ghép với dữ liệu hiện diện.
            columns: [STT, ...PERSON_COLUMNS.filter((c) => presence || !['code', 'email'].includes(c.key)),
                { header: 'Tình trạng', key: 'status', width: 16 }, { header: 'Giờ điểm danh', key: 'checkIn', width: 17, numFmt: MINUTE_FMT },
                { header: 'Cách điểm danh', key: 'method', width: 20 }, { header: 'Số phút trễ', key: 'lateMinutes', width: 10 }, { header: 'Điểm', key: 'points', width: 8 },
                ...(presence ? [
                    { header: 'Thời lượng có mặt (phút)', key: 'minutes', width: 14, numFmt: '0.0' }, { header: 'Tỷ lệ hiện diện', key: 'ratio', width: 12, numFmt: PERCENT_FMT },
                    { header: 'Số đoạn có mặt', key: 'segments', width: 12 },
                ] : []),
                { header: 'Lý do', key: 'reason', width: 36, wrap: true },
            ],
        }],
    };
};

/** Tỷ lệ đúng giờ: bảng phòng ban (toàn trường) và bảng từng nhân sự. */
export const buildOnTimeReport = ({ from, to, departmentLabel = '', summary = {}, departments, people = [] }) => {
    if (!departments?.length) requireRows(people, 'Không có dữ liệu chuyên cần trong khoảng thời gian đang chọn');
    return {
        format: 'xlsx',
        fileName: `ty-le-dung-gio_${from}_${to}`,
        title: 'Tỷ lệ đúng giờ',
        subtitle: `Từ ${periodText(from, to)}`,
        info: [
            { section: 'Phạm vi' },
            ['Khoảng thời gian', periodText(from, to)],
            ['Phòng ban', departmentLabel],
            { section: 'Tổng hợp' },
            ['Tỷ lệ đúng giờ', percent(summary.onTimeRate), { numFmt: PERCENT_FMT }],
            ['Tổng lượt tham dự bắt buộc', summary.totalRequiredParticipants ?? null],
            ['Lượt đúng giờ', summary.onTimeCount ?? null],
            ['Lượt đi muộn', summary.lateCount ?? null],
            ['Lượt vắng mặt', summary.absentCount ?? null],
            ...exportedInfo(),
        ],
        sheets: [
            ...(departments ? [{
                name: 'Theo phòng ban',
                rows: departments.map((d, index) => ({ stt: index + 1, department: d.departmentName || '', total: d.totalRequiredParticipants, late: d.lateCount, lateRate: percent(d.lateRate) })),
                columns: [STT, { header: 'Phòng ban', key: 'department', width: 40 }, { header: 'Lượt tham dự bắt buộc', key: 'total', width: 16 },
                    { header: 'Lượt đi muộn', key: 'late', width: 14 }, { header: 'Tỷ lệ đi muộn', key: 'lateRate', width: 14, numFmt: PERCENT_FMT }],
            }] : []),
            {
                name: 'Theo nhân sự',
                rows: people.map((p, index) => ({
                    stt: index + 1, ...personOf(p), total: p.totalRequired ?? p.totalMeetings, onTime: p.onTimeCount, late: p.lateCount, absent: p.absentCount,
                    onTimeRate: percent(p.onTimeRate), lateRate: percent(p.lateRate),
                })),
                columns: [STT, ...PERSON_COLUMNS, { header: 'Số cuộc họp bắt buộc', key: 'total', width: 14 }, { header: 'Đúng giờ', key: 'onTime', width: 10 },
                    { header: 'Đi muộn', key: 'late', width: 10 }, { header: 'Vắng mặt', key: 'absent', width: 10 },
                    { header: 'Tỷ lệ đúng giờ', key: 'onTimeRate', width: 14, numFmt: PERCENT_FMT }, { header: 'Tỷ lệ đi muộn', key: 'lateRate', width: 14, numFmt: PERCENT_FMT }],
            },
        ],
    };
};

/** Lịch sử cuộc họp của người đang đăng nhập. */
export const buildMeetingHistoryReport = ({ items, filters = [] }) => {
    requireRows(items, 'Không có cuộc họp phù hợp với bộ lọc');
    return {
        format: 'xlsx',
        fileName: `lich-su-cuoc-hop_${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())}`,
        title: 'Lịch sử cuộc họp',
        subtitle: currentUserName(),
        info: [{ section: 'Phạm vi' }, ['Bộ lọc', filters.join('; ')], ['Số cuộc họp', items.length], ...exportedInfo()],
        sheets: [{
            name: 'Lịch sử cuộc họp',
            rows: items.map((i, index) => ({
                stt: index + 1, title: i.title || '', start: toDate(i.startTime), end: toDate(i.endTime), room: meetingPlace(i),
                organizer: i.organizerName || 'Chưa cung cấp', status: MEETING_STATUS_LABEL[i.status] || MEETING_STATUS_LABEL.completed, mine: categoryLabel(i.myAttendance?.category),
                checkIn: toDate(i.myAttendance?.checkInTime), checkOut: toDate(i.myAttendance?.checkOutTime),
                lateMinutes: i.myAttendance?.category === 'late' ? Number(i.myAttendance.lateMinutes) || 0 : null,
            })),
            columns: [STT, { header: 'Cuộc họp', key: 'title', width: 44, wrap: true }, { header: 'Bắt đầu', key: 'start', width: 17, numFmt: MINUTE_FMT },
                { header: 'Kết thúc', key: 'end', width: 17, numFmt: MINUTE_FMT }, { header: 'Phòng', key: 'room', width: 20 }, { header: 'Người tổ chức', key: 'organizer', width: 26 },
                { header: 'Trạng thái', key: 'status', width: 14 }, { header: 'Tình trạng của tôi', key: 'mine', width: 18 }, { header: 'Giờ vào', key: 'checkIn', width: 17, numFmt: MINUTE_FMT },
                { header: 'Giờ ra', key: 'checkOut', width: 17, numFmt: MINUTE_FMT }, { header: 'Số phút trễ', key: 'lateMinutes', width: 10 }],
        }],
    };
};

/** Một cuộc họp trong lịch sử: tình trạng từng người và các lượt ra vào được ghi nhận. */
export const buildMeetingHistoryDetailReport = ({ meeting, items }) => {
    requireRows(items, 'Không có lịch sử phù hợp');
    const showPoints = meeting?.status !== 'cancelled';
    const events = items.flatMap((i) => (i.accessEvents || []).map((e) => ({
        ...personOf(i), time: toDate(e.eventTime), direction: DIRECTION_LABEL[e.direction] || '', source: e.source === 'kiosk' ? CHECK_IN_METHOD_MAP.kiosk : e.source === 'camera' ? 'Camera' : '',
        device: [e.deviceName, e.deviceCode && e.deviceName ? `(${e.deviceCode})` : e.deviceCode].filter(Boolean).join(' '),
    })));
    return {
        format: 'xlsx',
        fileName: meetingFileName('lich-su-cuoc-hop', meeting),
        title: 'Chi tiết lịch sử cuộc họp',
        subtitle: meeting?.title,
        info: [...meetingInfo(meeting), ['Chủ trì', meeting?.hostName], ['Số người', items.length], ...exportedInfo()],
        sheets: [
            {
                name: 'Danh sách điểm danh',
                rows: items.map((i, index) => ({
                    stt: index + 1, ...personOf(i), firstIn: toDate(i.firstEntryTime ?? i.checkInTime), lastOut: toDate(i.lastExitTime ?? i.checkOutTime), status: categoryLabel(i.category),
                    lateMinutes: i.category === 'late' ? Number(i.lateMinutes) || 0 : null, points: i.points ?? null, reason: excuseText(i), note: i.note || '',
                })),
                columns: [STT, ...PERSON_COLUMNS, { header: 'Vào lần đầu', key: 'firstIn', width: 17, numFmt: MINUTE_FMT }, { header: 'Ra lần cuối', key: 'lastOut', width: 17, numFmt: MINUTE_FMT },
                    { header: 'Tình trạng', key: 'status', width: 16 }, { header: 'Số phút trễ', key: 'lateMinutes', width: 10 }, ...(showPoints ? [{ header: 'Điểm', key: 'points', width: 8 }] : []),
                    { header: 'Lý do', key: 'reason', width: 36, wrap: true }, { header: 'Ghi chú', key: 'note', width: 30, wrap: true }],
            },
            {
                name: 'Lượt ra vào', rows: numbered(events),
                columns: [STT, { header: 'Họ tên', key: 'name', width: 26 }, { header: 'Mã cán bộ', key: 'code', width: 14 }, { header: 'Thời gian', key: 'time', width: 20 },
                    { header: 'Hướng', key: 'direction', width: 12 }, { header: 'Nguồn', key: 'source', width: 16 }, { header: 'Thiết bị', key: 'device', width: 30 }],
            },
        ],
    };
};

/** Thống kê tham dự và điểm chuyên cần của người đang đăng nhập. */
export const buildPersonalStatsReport = ({ from, to, userName = currentUserName(), stats, points }) => ({
    format: 'xlsx',
    fileName: `thong-ke-ca-nhan_${from}_${to}`,
    title: 'Thống kê cá nhân',
    subtitle: [userName, `từ ${periodText(from, to)}`].filter(Boolean).join(', '),
    info: [
        { section: 'Tổng quan tham dự' },
        ['Khoảng thời gian', periodText(from, to)],
        ['Cuộc họp bắt buộc', stats.totalRequired],
        ['Đúng giờ', stats.onTimeCount],
        ['Đi muộn', stats.lateCount],
        ['Vắng mặt', stats.absentCount],
        ['Tỷ lệ đúng giờ', stats.totalRequired ? percent(stats.onTimeRate) : null, { numFmt: PERCENT_FMT }],
        ['Tổng điểm chuyên cần', points.summary?.totalPoints],
        ...exportedInfo(),
    ],
    sheets: [{
        name: 'Các cuộc họp',
        rows: (points.items || []).map((i, index) => ({
            stt: index + 1, code: i.meetingCode || '', title: i.title || '', start: toDate(i.startTime), end: toDate(i.endTime), phase: PHASE_LABEL[i.phase] || '', status: categoryLabel(i.category),
            lateMinutes: i.category === 'late' ? Number(i.lateMinutes) || 0 : null, points: i.phase === 'ended' ? Number(i.points) || 0 : null, reason: excuseText(i),
        })),
        columns: [STT, { header: 'Mã cuộc họp', key: 'code', width: 18 }, { header: 'Cuộc họp', key: 'title', width: 44, wrap: true },
            { header: 'Bắt đầu', key: 'start', width: 17, numFmt: MINUTE_FMT }, { header: 'Kết thúc', key: 'end', width: 17, numFmt: MINUTE_FMT }, { header: 'Trạng thái', key: 'phase', width: 14 },
            { header: 'Tình trạng', key: 'status', width: 16 }, { header: 'Số phút trễ', key: 'lateMinutes', width: 10 }, { header: 'Điểm', key: 'points', width: 8 },
            { header: 'Lý do', key: 'reason', width: 36, wrap: true }],
    }],
});
