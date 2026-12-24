import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AttendancePenaltyReport, { matchesCardFilter, ParticipantRows } from './AttendancePenaltyReport';
import { getMyPenaltyReport, getPenaltyMeetingDetail, getPenaltyMeetingSummary, getPenaltyReportScope, getPenaltySummary } from '../../service/managerServices';

jest.mock('../../service/managerServices', () => ({
    getMyPenaltyReport: jest.fn(), getPenaltyMeetingSummary: jest.fn(), getPenaltyReportScope: jest.fn(), getPenaltySummary: jest.fn(),
    getUserPenaltyReport: jest.fn(), getPenaltyMeetingDetail: jest.fn(),
}));

const counts = { totalMeetings: 3, present: 1, late: 0, leftEarly: 0, absent: 2, excused: 0, totalPoints: -4 };
const people = ['Nguyễn An', 'Trần Bình'].map((fullName, index) => ({ ...counts, userId: `user-${index}`, fullName }));
const meetings = [1, 2, 3].map(index => ({ ...counts, meetingId: `meeting-${index}`, title: `Cuộc họp ${index}`, invited: 3, startTime: '2026-11-01T08:00:00Z' }));

beforeEach(() => {
    jest.clearAllMocks();
    getPenaltyReportScope.mockResolvedValue({ data: { scope: 'school' } });
    getMyPenaltyReport.mockResolvedValue({ data: { summary: counts, items: [] } });
    getPenaltySummary.mockImplementation(async ({ search }) => ({ data: {
        rows: search ? people.slice(0, 1) : people, departments: [], totals: { ...counts, people: search ? 1 : 2 },
    } }));
    getPenaltyMeetingSummary.mockImplementation(async ({ search }) => ({ data: {
        rows: search ? meetings.slice(0, 1) : meetings, departments: [], totals: { ...counts, meetings: search ? 1 : 3 },
    } }));
});

test('thẻ dùng số liệu thật, lọc chế độ xem và cập nhật số đếm theo tìm kiếm', async () => {
    render(<MemoryRouter initialEntries={['/business-admin/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    const peopleCard = await screen.findByRole('button', { name: 'Tổng hợp toàn trường · Theo nhân sự' });
    await within(peopleCard).findByText('2', { exact: true });
    const meetingsCard = screen.getByRole('button', { name: 'Theo cuộc họp', exact: true });
    expect(within(meetingsCard).getByText('3', { exact: true })).toBeInTheDocument();
    expect(meetingsCard).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('Cuộc họp 1', { exact: true })).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn An')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: 'An' } });
    await waitFor(() => expect(getPenaltyMeetingSummary).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'An' })));
    await within(meetingsCard).findByText('1', { exact: true });
    fireEvent.click(peopleCard);
    expect(await screen.findByText('Nguyễn An')).toBeInTheDocument();
    expect(screen.queryByText('Trần Bình')).not.toBeInTheDocument();
    expect(getMyPenaltyReport).not.toHaveBeenCalled();
});

test('tài khoản chỉ có phạm vi cá nhân không gọi báo cáo tổng hợp', async () => {
    getPenaltyReportScope.mockResolvedValue({ data: { scope: null } });
    render(<MemoryRouter initialEntries={['/employee/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    expect(await screen.findByText('Số buổi họp')).toBeInTheDocument();
    expect(getMyPenaltyReport).toHaveBeenCalled();
    expect(getPenaltySummary).not.toHaveBeenCalled();
    expect(getPenaltyMeetingSummary).not.toHaveBeenCalled();
});

test('personal cards filter actual categories and negative scores, keep totals, and reset pagination', async () => {
    getPenaltyReportScope.mockResolvedValue({ data: { scope: null } });
    const items = [
        ...Array.from({ length: 12 }, (_, index) => ({ meetingId: `late-${index}`, title: `Đi trễ ${index + 1}`, category: 'late', points: -1 })),
        { meetingId: 'early', title: 'Buổi về sớm', category: 'left_early', points: -2 },
        { meetingId: 'absent', title: 'Buổi vắng mặt', category: 'absent', points: -2 },
        { meetingId: 'excused', title: 'Buổi có lý do', category: 'excused', points: 0 },
        { meetingId: 'present', title: 'Buổi có mặt', category: 'present', points: 0 },
    ];
    getMyPenaltyReport.mockResolvedValue({ data: { summary: { totalMeetings: 16, late: 12, leftEarly: 1, absent: 1, excused: 1, totalPoints: -16 }, items } });
    render(<MemoryRouter initialEntries={['/employee/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    const all = await screen.findByRole('button', { name: 'Số buổi họp', exact: true });
    fireEvent.click(screen.getByRole('button', { name: 'Đi trễ', exact: true }));
    expect(screen.queryByText('Buổi có lý do')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '2', exact: true }));
    expect(await screen.findByText('Đi trễ 12', { exact: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Vắng mặt', exact: true }));
    expect(await screen.findByText('Buổi vắng mặt')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Phân trang' })).not.toBeInTheDocument();
    expect(within(all).getByText('16', { exact: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Về sớm', exact: true }));
    expect(await screen.findByText('Buổi về sớm')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Có lý do', exact: true }));
    expect(await screen.findByText('Buổi có lý do')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tổng điểm trừ', exact: true }));
    expect(screen.queryByText('Buổi có lý do')).not.toBeInTheDocument();
    fireEvent.click(all);
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('Đi trễ 1', { exact: true })).toBeInTheDocument();
});

test('tab Theo nhân sự và Theo cuộc họp có thẻ tổng hợp từ totals, bấm thẻ để lọc bảng', async () => {
    render(<MemoryRouter initialEntries={['/business-admin/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Tổng hợp toàn trường · Theo nhân sự' }));
    const peopleCard = await screen.findByRole('button', { name: 'Nhân sự' });
    expect(peopleCard).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'Vắng mặt' })).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'Tổng điểm trừ' })).toHaveTextContent('-4');
    expect(await screen.findByText('Nguyễn An')).toBeInTheDocument();
    // Không ai đi trễ → bảng trống với thông báo lọc; Vắng mặt → cả 2 người.
    fireEvent.click(screen.getByRole('button', { name: 'Đi trễ' }));
    expect(screen.getByRole('button', { name: 'Đi trễ' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Không có dòng phù hợp với thẻ đang chọn.')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn An')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Vắng mặt' }));
    expect(screen.getByText('Nguyễn An')).toBeInTheDocument();
    expect(screen.getByText('Trần Bình')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Theo cuộc họp', exact: true }));
    expect(await screen.findByRole('button', { name: 'Cuộc họp' })).toHaveTextContent('3');
});

test('matchesCardFilter theo loại vi phạm và điểm trừ', () => {
    const row = { late: 0, leftEarly: 1, absent: 0, excused: 0, totalPoints: -1 };
    expect(matchesCardFilter(row, 'all')).toBe(true);
    expect(matchesCardFilter(row, 'left_early')).toBe(true);
    expect(matchesCardFilter(row, 'late')).toBe(false);
    expect(matchesCardFilter(row, 'deducted')).toBe(true);
    expect(matchesCardFilter({ ...row, totalPoints: 0 }, 'deducted')).toBe(false);
});


test('mở từng nhật ký ra vào nhiều lần và thu gọn mà không đổi điểm danh', () => {
    const items = [{ userId: 'u1', fullName: 'Nguyễn An', category: 'present', points: 0,
        firstEntryTime: '2026-12-11T07:00:00Z', lastExitTime: '2026-12-11T09:00:00Z',
        accessEvents: [
            { id: '1', source: 'camera', deviceId: 'cam-1', deviceName: 'Camera cửa A.102', deviceCode: 'CAM-A102', direction: 'enter', eventTime: '2026-12-11T07:00:00Z' },
            { id: '2', source: 'camera', direction: 'leave', eventTime: '2026-12-11T07:30:00Z' },
            { id: '3', source: 'attendance', direction: 'enter', eventTime: '2026-12-11T08:00:00Z' },
            { id: '4', source: 'attendance', direction: 'leave', eventTime: '2026-12-11T09:00:00Z' },
        ] }];
    render(<MemoryRouter><ParticipantRows items={items} /></MemoryRouter>);
    expect(screen.getByRole('columnheader', { name: 'Vào lần đầu' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Ra lần cuối' })).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem', exact: true }));
    const history = screen.getByRole('region', { name: 'Lịch sử · Nguyễn An' });
    const historyTable = within(history).getByRole('table', { name: 'Nhật ký ra/vào · Nguyễn An' });
    expect(within(historyTable).getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['Thời gian', 'Hướng', 'Ảnh', 'Camera']);
    expect(within(historyTable).getAllByRole('row')).toHaveLength(5);
    expect(within(history).getByText('Camera cửa A.102 (CAM-A102)')).toHaveAttribute('title', 'cam-1');
    expect(within(history).getByText('Camera chưa xác định')).toBeInTheDocument();
    expect(within(history).getAllByText('Điểm danh', { exact: true })).toHaveLength(2);
    expect(within(history).getAllByText('Vào', { exact: true })).toHaveLength(2);
    expect(within(history).getAllByText('Ra', { exact: true })).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
});

test('thiếu nhật ký thì hiển thị chưa ghi nhận, không dựng lượt vào ra từ cặp giờ tổng hợp', () => {
    render(<MemoryRouter><ParticipantRows items={[{ userId: 'u2', fullName: 'Trần Bình', category: 'present', points: 0, checkInTime: '2026-12-11T07:00:00Z' }]} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Xem', exact: true }));
    expect(screen.getByText('Chưa ghi nhận nhật ký ra/vào chi tiết.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByText('Chưa ghi nhận', { exact: true })).toBeInTheDocument();
});

test('thẻ trong chi tiết cuộc họp lọc người tham dự, bấm lại bỏ lọc và mở lại đặt về tất cả', async () => {
    getPenaltyMeetingDetail.mockResolvedValue({ data: {
        meeting: {}, summary: counts,
        items: [
            { userId: 'a', fullName: 'Người đi trễ', category: 'late', points: -1 },
            { userId: 'b', fullName: 'Người vắng', category: 'absent', points: -2 },
            { userId: 'c', fullName: 'Người có lý do', category: 'excused', points: 0 },
        ],
    } });
    const { container } = render(<MemoryRouter initialEntries={['/system-admin/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Cuộc họp 1', { exact: true }));
    await screen.findByText('Người đi trễ');
    const modal = container.ownerDocument.body.lastElementChild;
    const card = name => within(modal).getByRole('button', { name, exact: true });
    fireEvent.click(card('Đi trễ'));
    expect(within(modal).queryByText('Người vắng')).not.toBeInTheDocument();
    expect(within(modal).getByText('Người đi trễ')).toBeInTheDocument();
    fireEvent.click(card('Đi trễ'));
    expect(within(modal).getByText('Người vắng')).toBeInTheDocument();
    fireEvent.click(card('Tổng điểm trừ'));
    expect(within(modal).queryByText('Người có lý do')).not.toBeInTheDocument();
    fireEvent.click(card('Có lý do'));
    expect(within(modal).getByText('Người có lý do')).toBeInTheDocument();
    fireEvent.click(card('Được mời'));
    expect(within(modal).getByText('Người vắng')).toBeInTheDocument();
});

describe('MeetingRows — cuộc họp trong ngày chưa kết thúc', () => {
    it('hiện Chưa đến / Chưa diễn ra, nhãn trạng thái và chưa chốt điểm', () => {
        const { MeetingRows } = require('./AttendancePenaltyReport');
        const { MemoryRouter } = require('react-router-dom');
        const { render, screen } = require('@testing-library/react');
        render(<MemoryRouter><MeetingRows basePath="/x" items={[
            { meetingId: 'm1', title: 'Họp đang diễn ra', meetingCode: 'A', startTime: '2026-12-19T08:00:00+07:00', phase: 'in_progress', category: 'not_arrived', points: 0 },
            { meetingId: 'm2', title: 'Họp chiều', meetingCode: 'B', startTime: '2026-12-19T14:00:00+07:00', phase: 'upcoming', category: 'upcoming', points: 0 },
            { meetingId: 'm3', title: 'Họp hôm qua', meetingCode: 'C', startTime: '2026-12-18T08:00:00+07:00', phase: 'ended', category: 'absent', points: -2 },
        ]} /></MemoryRouter>);
        expect(screen.getByText('Chưa đến')).toBeInTheDocument();
        expect(screen.getByText('Chưa diễn ra')).toBeInTheDocument();
        expect(screen.getByText('Đang diễn ra')).toBeInTheDocument();
        expect(screen.getByText('Sắp diễn ra')).toBeInTheDocument();
        expect(screen.getAllByTitle('Điểm được chốt khi cuộc họp kết thúc')).toHaveLength(2);
        expect(screen.getByText('Vắng mặt')).toBeInTheDocument();
        expect(screen.getByText('-2')).toBeInTheDocument();
    });
});

test('hộp chi tiết cuộc họp: đủ tên, nút xuất, nút mở cuộc họp và đóng được bằng nút Đóng', async () => {
    getPenaltyMeetingDetail.mockResolvedValue({ data: { meeting: { hostName: 'Trần Bình' }, summary: counts, items: [] } });
    render(<MemoryRouter initialEntries={['/business-admin/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Cuộc họp 1', { exact: true }));
    expect(await screen.findByRole('heading', { name: 'Cuộc họp 1' })).toBeInTheDocument();
    expect(await screen.findByText(/Chủ trì: Trần Bình/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở cuộc họp' })).toHaveAttribute('href', '/business-admin/meeting/meeting-1');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('link', { name: 'Mở cuộc họp' })).not.toBeInTheDocument();
});

test('xuất Excel trong cửa sổ chi tiết cuộc họp: hộp thoại xuất nằm trên cửa sổ đó', async () => {
    getPenaltyMeetingDetail.mockResolvedValue({ data: { meeting: {}, summary: counts, items: [{ userId: 'u1', fullName: 'Nguyễn An', category: 'absent', points: -2 }] } });
    render(<MemoryRouter initialEntries={['/system-admin/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Cuộc họp 1', { exact: true }));
    const detail = (await screen.findByRole('link', { name: 'Mở cuộc họp' })).closest('.fixed');
    await waitFor(() => expect(within(detail).getByRole('button', { name: 'Xuất Excel' })).toBeEnabled());
    fireEvent.click(within(detail).getByRole('button', { name: 'Xuất Excel' }));
    const layer = node => Number(node.className.match(/z-\[(\d+)\]/)[1]);
    expect(layer(screen.getByRole('dialog', { name: 'Xuất báo cáo' }))).toBeGreaterThan(layer(detail));
});

test('cuộc họp nhiều ngày ghi rõ ngày ở cả hai đầu, cuộc họp trong ngày chỉ ghi giờ', async () => {
    getPenaltyMeetingSummary.mockResolvedValue({ data: { departments: [], totals: { ...counts, meetings: 2 }, rows: [
        { ...counts, meetingId: 'dai', title: 'Tập huấn', invited: 3, startTime: '2026-12-23T08:00:00+07:00', endTime: '2026-12-25T17:00:00+07:00' },
        { ...counts, meetingId: 'ngan', title: 'Giao ban', invited: 3, startTime: '2026-12-24T07:30:00+07:00', endTime: '2026-12-24T09:00:00+07:00' },
    ] } });
    render(<MemoryRouter initialEntries={['/business-admin/attendance-points']}><AttendancePenaltyReport /></MemoryRouter>);
    expect(await screen.findByText('08:00 23/12 – 17:00 25/12')).toBeInTheDocument();
    expect(screen.getByText('07:30 – 09:00')).toBeInTheDocument();
});
