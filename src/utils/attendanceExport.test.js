import {
    loadAllItems, buildAttendanceListReport, buildMeetingAttendanceReport, buildOnTimeReport,
    buildMeetingHistoryReport, buildMeetingHistoryDetailReport, buildPersonalStatsReport,
} from './attendanceExport';

const record = (extra) => ({
    meetingId: 'm1', meetingCode: 'MT-01', title: 'Họp giao ban', startTime: '2026-12-01T01:00:00Z', endTime: '2026-12-01T03:00:00Z',
    phase: 'ended', roomName: 'A.102', hostName: 'Lê Chủ Trì', userId: 'u1', fullName: 'Nguyễn An', employeeCode: 'CB01', email: 'an@uel.edu.vn',
    departmentName: 'Phòng Công nghệ', checkInTime: null, checkOutTime: null, category: 'present', lateMinutes: 0, points: 0,
    excuseStatus: null, excuseReason: null, excuseReviewNote: null, note: null, ...extra,
});
const sheet = (cfg, name) => cfg.sheets.find(s => s.name === name);
const infoOf = (cfg, label) => cfg.info.find(item => Array.isArray(item) && item[0] === label)?.[1];

describe('loadAllItems', () => {
    const pages = total => jest.fn(async ({ page, limit }) => ({ success: true, data: {
        items: Array.from({ length: Math.max(0, Math.min(limit, total - (page - 1) * limit)) }, (_, i) => ({ id: (page - 1) * limit + i })), total,
    } }));
    test('tải đủ mọi trang', async () => {
        const fetchPage = pages(120);
        const items = await loadAllItems(fetchPage, { pageSize: 50 });
        expect(items).toHaveLength(120);
        expect(new Set(items.map(i => i.id)).size).toBe(120);
        expect(fetchPage).toHaveBeenCalledTimes(3);
    });
    test('một trang lỗi hoặc thiếu dòng thì báo lỗi, không trả danh sách thiếu', async () => {
        const failing = jest.fn(async ({ page }) => page === 1 ? { success: true, data: { items: [{ id: 1 }], total: 2 } } : { success: false, message: 'Hết phiên' });
        await expect(loadAllItems(failing, { pageSize: 1 })).rejects.toThrow('Hết phiên');
        const short = jest.fn(async ({ page }) => ({ success: true, data: { items: page === 1 ? [{ id: 1 }] : [], total: 2 } }));
        await expect(loadAllItems(short, { pageSize: 1 })).rejects.toThrow('Chưa tải đủ dữ liệu');
    });
    test('đọc được tổng số nằm trong meta', async () => {
        const fetchPage = jest.fn(async ({ page }) => ({ success: true, data: { items: [{ id: page }], meta: { total: 2 } } }));
        await expect(loadAllItems(fetchPage, { pageSize: 1 })).resolves.toHaveLength(2);
    });
});

describe('danh sách điểm danh nhiều cuộc họp', () => {
    const records = [
        record({ category: 'present' }),
        record({ userId: 'u2', fullName: 'Trần Bình', category: 'late', lateMinutes: 7, points: -1, checkInTime: '2026-12-01T01:07:00Z' }),
        record({ meetingId: 'm2', title: 'Họp khoa', category: 'absent', points: -2 }),
        record({ meetingId: 'm3', title: 'Họp chuyên đề', category: 'excused', excuseStatus: 'approved', excuseReason: 'Đi công tác' }),
        record({ meetingId: 'm4', title: 'Họp chiều nay', phase: 'in_progress', category: 'not_arrived' }),
    ];
    const cfg = buildAttendanceListReport({ records, from: '2026-12-01', to: '2026-12-24', departmentLabel: 'Tất cả phòng ban', search: '' });

    test('có đủ ba bảng', () => {
        expect(cfg.sheets.map(s => s.name)).toEqual(['Theo cuộc họp', 'Theo nhân sự', 'Danh sách điểm danh']);
        expect(cfg.fileName).toBe('danh-sach-diem-danh_2026-12-01_2026-12-24');
    });
    test('mỗi cuộc họp một dòng, đếm theo tình trạng', () => {
        const rows = sheet(cfg, 'Theo cuộc họp').rows;
        expect(rows).toHaveLength(4);
        expect(rows[0]).toMatchObject({ title: 'Họp giao ban', invited: 2, present: 1, late: 1, absent: 0, points: -1, rate: 1, phase: 'Đã kết thúc' });
        // Chưa kết thúc thì chưa chốt vắng, chưa có tỷ lệ.
        expect(rows[3]).toMatchObject({ title: 'Họp chiều nay', notArrived: 1, absent: 0, rate: null, phase: 'Đang diễn ra' });
    });
    test('mỗi người một dòng để tính KPI: chỉ cuộc họp đã kết thúc, không tính cuộc đã duyệt lý do vào tỷ lệ', () => {
        const rows = sheet(cfg, 'Theo nhân sự').rows;
        expect(rows).toHaveLength(2);
        expect(rows.find(r => r.name === 'Nguyễn An')).toMatchObject({ invited: 3, present: 1, absent: 1, excused: 1, points: -2, rate: 0.5 });
        expect(rows.find(r => r.name === 'Trần Bình')).toMatchObject({ invited: 1, late: 1, lateMinutes: 7, points: -1, rate: 1 });
        expect(sheet(cfg, 'Theo nhân sự').note).toMatch(/đã kết thúc/);
    });
    test('danh sách chi tiết giữ giờ dạng ngày giờ và ghi tình trạng, lý do bằng chữ', () => {
        const rows = sheet(cfg, 'Danh sách điểm danh').rows;
        expect(rows).toHaveLength(5);
        expect(rows[1]).toMatchObject({ name: 'Trần Bình', code: 'CB01', status: 'Đi trễ', lateMinutes: 7, points: -1 });
        expect(rows[1].checkIn).toEqual(new Date('2026-12-01T01:07:00Z'));
        expect(rows[0].checkIn).toBeNull();
        expect(rows[3]).toMatchObject({ status: 'Có lý do', reason: 'Lý do đã duyệt: Đi công tác' });
        // Chưa kết thúc: chưa có điểm.
        expect(rows[4]).toMatchObject({ status: 'Chưa đến', points: null });
    });
    test('không có dữ liệu thì báo lỗi thay vì tạo file trống', () => {
        expect(() => buildAttendanceListReport({ records: [], from: '2026-12-01', to: '2026-12-24' })).toThrow('Không có dữ liệu điểm danh');
    });
});

test('một cuộc họp: ghép điểm danh với thời lượng có mặt, không bỏ sót người chỉ có ở một bên', () => {
    const cfg = buildMeetingAttendanceReport({
        meeting: { title: 'Họp giao ban', startTime: '2026-12-01T01:00:00Z', endTime: '2026-12-01T03:00:00Z', roomName: 'A.102' },
        attendance: [
            { userId: 'u1', fullName: 'Nguyễn An', departmentName: 'Phòng Công nghệ', attendanceStatus: 'late', checkInTime: '2026-12-01T01:07:00Z', checkInMethod: 'kiosk', lateMinutes: 7, penaltyPoints: -1 },
            { userId: 'u2', fullName: 'Trần Bình', attendanceStatus: 'absent', excuseStatus: 'approved', excuseReason: 'Đi công tác', penaltyPoints: 0 },
        ],
        presence: [
            { userId: 'u1', fullName: 'Nguyễn An', employeeCode: 'CB01', email: 'an@uel.edu.vn', durationMs: 5400000, presentRatio: 0.75, segmentCount: 2 },
            { userId: 'u3', fullName: 'Lê Cường', durationMs: 0, presentRatio: 0, segmentCount: 0 },
        ],
    });
    const rows = cfg.sheets[0].rows;
    expect(rows.map(r => r.name)).toEqual(['Nguyễn An', 'Trần Bình', 'Lê Cường']);
    expect(rows[0]).toMatchObject({ code: 'CB01', status: 'Đi trễ', method: 'Máy điểm danh', lateMinutes: 7, points: -1, minutes: 90, ratio: 0.75 });
    expect(rows[1]).toMatchObject({ status: 'Có lý do', reason: 'Lý do đã duyệt: Đi công tác' });
    expect(rows[2]).toMatchObject({ status: 'Chưa điểm danh', minutes: 0 });
    expect(infoOf(cfg, 'Cuộc họp')).toBe('Họp giao ban');
    expect(infoOf(cfg, 'Số người')).toBe(3);
    // Không truyền thời lượng thì không có cột thời lượng trống.
    const plain = buildMeetingAttendanceReport({ meeting: { title: 'X' }, attendance: [{ userId: 'u1', fullName: 'An', attendanceStatus: 'present' }] });
    expect(plain.sheets[0].columns.map(c => c.key)).not.toContain('minutes');
    expect(plain.sheets[0].columns.map(c => c.key)).not.toContain('email');
});

test('tỷ lệ đúng giờ: bảng phòng ban và bảng nhân sự', () => {
    const cfg = buildOnTimeReport({
        from: '2026-12-01', to: '2026-12-24', departmentLabel: 'Tất cả phòng ban',
        summary: { onTimeRate: 80, totalRequiredParticipants: 10, onTimeCount: 8, lateCount: 1, absentCount: 1 },
        departments: [{ departmentName: 'Phòng Công nghệ', totalRequiredParticipants: 10, lateCount: 1, lateRate: 10 }],
        people: [{ fullName: 'Nguyễn An', employeeCode: 'CB01', email: 'an@uel.edu.vn', departmentName: 'Phòng Công nghệ', totalRequired: 10, onTimeCount: 8, lateCount: 1, absentCount: 1, onTimeRate: 80, lateRate: 10 }],
    });
    expect(cfg.sheets.map(s => s.name)).toEqual(['Theo phòng ban', 'Theo nhân sự']);
    expect(sheet(cfg, 'Theo phòng ban').rows[0]).toMatchObject({ department: 'Phòng Công nghệ', total: 10, late: 1, lateRate: 0.1 });
    expect(sheet(cfg, 'Theo nhân sự').rows[0]).toMatchObject({ name: 'Nguyễn An', onTimeRate: 0.8, lateRate: 0.1, absent: 1 });
    // Trưởng đơn vị chỉ có bảng nhân sự.
    expect(buildOnTimeReport({ from: '2026-12-01', to: '2026-12-24', summary: {}, people: [{ fullName: 'A' }] }).sheets.map(s => s.name)).toEqual(['Theo nhân sự']);
});

test('lịch sử cuộc họp của tôi', () => {
    const cfg = buildMeetingHistoryReport({ filters: ['Tháng 12'], items: [
        { meetingId: 'm1', title: 'Họp giao ban', startTime: '2026-12-01T01:00:00Z', endTime: '2026-12-01T03:00:00Z', room: { roomName: 'A.102' }, organizerName: 'Lê Chủ Trì', status: 'completed', myAttendance: { category: 'late', lateMinutes: 7, checkInTime: '2026-12-01T01:07:00Z', checkOutTime: null } },
        { meetingId: 'm2', title: 'Họp khoa', startTime: '2026-12-02T01:00:00Z', endTime: null, room: null, organizerName: null, status: 'cancelled', myAttendance: null },
    ] });
    const rows = cfg.sheets[0].rows;
    expect(rows[0]).toMatchObject({ title: 'Họp giao ban', room: 'A.102', status: 'Đã kết thúc', mine: 'Đi trễ', lateMinutes: 7 });
    expect(rows[1]).toMatchObject({ room: 'Chưa gắn phòng', organizer: 'Chưa cung cấp', status: 'Đã hủy', mine: '' });
});

test('chi tiết lịch sử cuộc họp: danh sách người và lượt ra vào', () => {
    const cfg = buildMeetingHistoryDetailReport({
        meeting: { title: 'Họp giao ban', startTime: '2026-12-01T01:00:00Z', endTime: '2026-12-01T03:00:00Z', status: 'completed' },
        items: [{ userId: 'u1', fullName: 'Nguyễn An', category: 'present', points: 0, firstEntryTime: '2026-12-01T00:55:00Z', lastExitTime: null,
            accessEvents: [{ eventTime: '2026-12-01T00:55:00Z', direction: 'enter', source: 'camera', deviceName: 'T1-4' }, { eventTime: '2026-12-01T00:56:00Z', direction: 'seen', source: 'kiosk', deviceName: 'Máy 1' }] }],
    });
    expect(sheet(cfg, 'Danh sách điểm danh').rows[0]).toMatchObject({ name: 'Nguyễn An', status: 'Có mặt', points: 0, firstIn: new Date('2026-12-01T00:55:00Z'), lastOut: null });
    expect(sheet(cfg, 'Lượt ra vào').rows).toHaveLength(2);
    expect(sheet(cfg, 'Lượt ra vào').rows[0]).toMatchObject({ name: 'Nguyễn An', direction: 'Vào', device: 'T1-4' });
    expect(sheet(cfg, 'Lượt ra vào').rows[1]).toMatchObject({ direction: 'Ghi nhận', device: 'Máy 1' });
    // Cuộc họp đã hủy không hiện điểm.
    const cancelled = buildMeetingHistoryDetailReport({ meeting: { title: 'X', status: 'cancelled' }, items: [{ fullName: 'A', category: 'cancelled', points: 0 }] });
    expect(cancelled.sheets[0].columns.map(c => c.key)).not.toContain('points');
});

test('thống kê cá nhân', () => {
    const cfg = buildPersonalStatsReport({
        from: '2026-12-01', to: '2026-12-24', userName: 'Nguyễn An',
        stats: { totalRequired: 4, onTimeCount: 2, lateCount: 1, absentCount: 1, onTimeRate: 50 },
        points: { summary: { totalPoints: -3 }, items: [record({ category: 'late', lateMinutes: 7, points: -1 })] },
    });
    expect(infoOf(cfg, 'Cuộc họp bắt buộc')).toBe(4);
    expect(infoOf(cfg, 'Tổng điểm chuyên cần')).toBe(-3);
    expect(cfg.sheets[0].rows[0]).toMatchObject({ title: 'Họp giao ban', status: 'Đi trễ', points: -1 });
});
