import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AttendanceListExportButton from './AttendanceListExportButton';
import MeetingAttendanceExportButton from './MeetingAttendanceExportButton';
import MeetingPresenceIVSS from './MeetingPresenceIVSS';
import { downloadReport } from '../../utils/exportExcel';
import { getMeetingAttendance, getMeetingPresence, getPenaltyRecords } from '../../service/managerServices';

jest.mock('../../service/managerServices', () => ({
    getPenaltyRecords: jest.fn(), getMeetingAttendance: jest.fn(), getMeetingPresence: jest.fn(), getUserPresence: jest.fn(), getMeetingPresenceReport: jest.fn(),
}));
jest.mock('../../utils/exportExcel', () => ({ ...jest.requireActual('../../utils/exportExcel'), downloadReport: jest.fn() }));

const wrap = node => render(<MemoryRouter initialEntries={['/business-admin/meeting-attendance']}>{node}</MemoryRouter>);
const exportNow = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xuất file' }));
};
beforeEach(() => jest.clearAllMocks());

describe('danh sách điểm danh nhiều cuộc họp', () => {
    const record = { meetingId: 'm1', title: 'Họp giao ban', phase: 'ended', userId: 'u1', fullName: 'Nguyễn An', category: 'present', points: 0 };
    test('xuất đúng khoảng ngày, phòng ban và từ khóa đang chọn', async () => {
        getPenaltyRecords.mockResolvedValue({ success: true, data: [record] });
        wrap(<AttendanceListExportButton from="2026-12-01" to="2026-12-24" departmentId="d1" departmentLabel="Phòng Công nghệ" search=" giao ban " />);
        exportNow();
        await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
        expect(getPenaltyRecords).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-24', departmentId: 'd1', search: 'giao ban' });
        expect(downloadReport.mock.calls[0][0].sheets).toHaveLength(3);
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
    test.each([['', ''], ['2026-12-24', '2026-12-01']])('thiếu hoặc ngược ngày (%s, %s) thì nhắc chọn ngày, không gọi máy chủ', async (from, to) => {
        wrap(<AttendanceListExportButton from={from} to={to} />);
        exportNow();
        expect(await screen.findByText(/Vui lòng chọn đủ Từ ngày/)).toBeInTheDocument();
        expect(getPenaltyRecords).not.toHaveBeenCalled();
        expect(downloadReport).not.toHaveBeenCalled();
    });
    test('máy chủ báo lỗi hoặc không có dữ liệu thì hiện lý do trong hộp thoại', async () => {
        getPenaltyRecords.mockResolvedValue({ success: true, data: [] });
        wrap(<AttendanceListExportButton from="2026-12-01" to="2026-12-24" />);
        exportNow();
        expect(await screen.findByText('Không có dữ liệu điểm danh trong khoảng thời gian đang chọn')).toBeInTheDocument();
        expect(downloadReport).not.toHaveBeenCalled();
    });
});

const attendancePages = total => async (id, { page, pageSize }) => ({ success: true, data: {
    meeting: { id, title: 'Họp giao ban', startTime: '2026-12-01T01:00:00Z', endTime: '2026-12-01T03:00:00Z' },
    items: Array.from({ length: Math.max(0, Math.min(pageSize, total - (page - 1) * pageSize)) }, (_, i) => ({ userId: `u${(page - 1) * pageSize + i}`, fullName: `Người ${(page - 1) * pageSize + i}`, attendanceStatus: 'present' })),
    meta: { page, pageSize, total },
} });

test('một cuộc họp: xuất đủ mọi người, kể cả khi hơn 100 người', async () => {
    getMeetingAttendance.mockImplementation(attendancePages(130));
    wrap(<MeetingAttendanceExportButton meetingId="m1" roomName="A.102" />);
    exportNow();
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    const cfg = downloadReport.mock.calls[0][0];
    expect(cfg.sheets[0].rows).toHaveLength(130);
    expect(cfg.fileName).toBe('diem-danh_2026-12-01_Họp giao ban');
    expect(cfg.info).toContainEqual(['Phòng', 'A.102']);
});

test('không tải được điểm danh thì báo lỗi, không xuất file thiếu', async () => {
    getMeetingAttendance.mockResolvedValue({ success: false, message: 'Bạn không có quyền xem' });
    wrap(<MeetingAttendanceExportButton meetingId="m1" />);
    exportNow();
    expect(await screen.findByText('Bạn không có quyền xem')).toBeInTheDocument();
    expect(downloadReport).not.toHaveBeenCalled();
});

test('bảng đối soát hiện diện: hiện đúng tình trạng của người thứ 101 trở đi và có nút xuất Excel kèm thời lượng', async () => {
    getMeetingAttendance.mockImplementation(attendancePages(101));
    getMeetingPresence.mockResolvedValue({ success: true, data: { participants: [{ userId: 'u100', fullName: 'Người 100', durationMs: 60000, presentRatio: 0.5, segmentCount: 1 }] } });
    wrap(<MeetingPresenceIVSS meetingId="m1" meetingStartTime="2026-12-01T01:00:00Z" meetingEndTime="2026-12-01T03:00:00Z" />);
    expect(await screen.findByText('Đã điểm danh')).toBeInTheDocument();
    exportNow();
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    const rows = downloadReport.mock.calls[0][0].sheets[0].rows;
    expect(rows).toHaveLength(101);
    expect(rows.find(r => r.name === 'Người 100')).toMatchObject({ status: 'Có mặt', minutes: 1, ratio: 0.5 });
});

test('đã điểm danh nhưng chưa có lượt camera nào: không ghi là Vắng mặt, không tính vào số người vắng', async () => {
    getMeetingAttendance.mockResolvedValue({ success: true, data: { items: [
        { userId: 'u1', attendanceStatus: 'present' }, { userId: 'u2', attendanceStatus: 'not_checked_in' },
    ], meta: { page: 1, pageSize: 100, total: 2 } } });
    getMeetingPresence.mockResolvedValue({ success: true, data: { participants: [
        { userId: 'u1', fullName: 'Người điểm danh tay', durationMs: 0, presentRatio: 0, segmentCount: 0 },
        { userId: 'u2', fullName: 'Người không đến', durationMs: 0, presentRatio: 0, segmentCount: 0 },
    ] } });
    wrap(<MeetingPresenceIVSS meetingId="m1" meetingStartTime="2026-12-01T01:00:00Z" meetingEndTime="2026-12-01T03:00:00Z" />);
    const row = name => screen.getByText(name).closest('tr');
    await screen.findByText('Đã điểm danh');
    expect(row('Người điểm danh tay')).toHaveTextContent('Chưa có lượt camera');
    expect(row('Người điểm danh tay')).not.toHaveTextContent('Vắng mặt');
    expect(row('Người không đến')).toHaveTextContent('Vắng mặt');
    expect(screen.getByText('Đăng ký nhưng vắng').parentElement.parentElement).toHaveTextContent('1 người');
});
