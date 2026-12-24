import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PersonalCalendar from './PersonalCalendar';
import { getMySchedule } from '../../service/employeeServices';
import { getMyPenaltyReport } from '../../service/managerServices';

jest.mock('../../config/featureFlags', () => ({ ...jest.requireActual('../../config/featureFlags'), MEETING_CALENDAR_MOCK_ENABLED: false }));
jest.mock('../../service/employeeServices', () => ({ getMySchedule: jest.fn(), getMyMeetingHistory: jest.fn() }));
jest.mock('../../service/managerServices', () => ({ getMyPenaltyReport: jest.fn() }));
jest.mock('../../service/vpdtSyncService', () => ({ getVpdtSyncStatus: () => Promise.resolve(null), refreshVpdtSync: () => Promise.resolve(null) }));

const NOW = new Date('2026-12-24T10:00:00+07:00');
const meeting = (over) => ({ meetingId: 'm1', title: 'Họp', startTime: '2026-12-24T08:00:00+07:00', endTime: '2026-12-24T09:00:00+07:00', status: 'completed', calendarType: 'UNIT', userRole: 'attendee', ...over });
const open = async (items, report) => {
    getMySchedule.mockResolvedValue({ success: true, data: { items } });
    getMyPenaltyReport.mockImplementation(() => (report instanceof Error ? Promise.reject(report) : Promise.resolve({ success: true, data: { items: report } })));
    render(<MemoryRouter initialEntries={[{ pathname: '/employee/schedule', state: { date: NOW.toISOString() } }]}><PersonalCalendar /></MemoryRouter>);
    await waitFor(() => expect(getMySchedule).toHaveBeenCalled());
};
const card = (label) => screen.getByText(label).parentElement.parentElement;

beforeEach(() => { jest.useFakeTimers('modern').setSystemTime(NOW); });
afterEach(() => { jest.useRealTimers(); jest.clearAllMocks(); });

test('số đã tham dự và điểm trừ lấy từ báo cáo chuyên cần, không phải luôn là 0', async () => {
    await open(
        [meeting({}), meeting({ meetingId: 'm2', title: 'Họp vắng', startTime: '2026-12-22T08:00:00+07:00', endTime: '2026-12-22T09:00:00+07:00' }),
            meeting({ meetingId: 'm3', title: 'Họp trễ', startTime: '2026-12-21T08:00:00+07:00', endTime: '2026-12-21T09:00:00+07:00' })],
        [{ meetingId: 'm1', category: 'present', points: 0, phase: 'ended' }, { meetingId: 'm2', category: 'absent', points: -2, phase: 'ended' }, { meetingId: 'm3', category: 'late', points: -1, phase: 'ended' }],
    );
    await waitFor(() => expect(within(card('Đã tham dự')).getByText('2/3')).toBeInTheDocument());
    expect(within(card('Điểm trừ trong tháng')).getByText('-3')).toBeInTheDocument();
    expect(screen.getByText('2 lần vi phạm (trễ / về sớm / vắng)')).toBeInTheDocument();
    expect(getMyPenaltyReport.mock.calls[0][0]).toEqual({ from: '2026-12-01', to: '2026-12-31' });
});

test('về sớm và vắng có lý do hiện đúng nhãn ở lịch trình chi tiết', async () => {
    await open([meeting({}), meeting({ meetingId: 'm2', title: 'Họp B' })],
        [{ meetingId: 'm1', category: 'left_early', points: -1, phase: 'ended' }, { meetingId: 'm2', category: 'excused', points: 0, phase: 'ended' }]);
    expect(await screen.findByText('Về sớm')).toBeInTheDocument();
    expect(screen.getByText('Có lý do')).toBeInTheDocument();
    expect(within(card('Đã tham dự')).getByText('1/2')).toBeInTheDocument();
});

test('không tải được báo cáo chuyên cần thì để gạch ngang, không báo 0 điểm', async () => {
    await open([meeting({})], new Error('mất mạng'));
    await waitFor(() => expect(within(card('Đã tham dự')).getByText('—')).toBeInTheDocument());
    expect(within(card('Điểm trừ trong tháng')).getByText('—')).toBeInTheDocument();
});

test('cuộc họp nhiều ngày hiện ở ngày đang xem và ghi rõ ngày hai đầu', async () => {
    await open([meeting({ title: 'Tập huấn', startTime: '2026-12-23T08:00:00+07:00', endTime: '2026-12-25T17:00:00+07:00', status: 'in_progress' })], []);
    expect(await screen.findByText('Tập huấn')).toBeInTheDocument();
    expect(screen.getByText('08:00 23/12 – 17:00 25/12')).toBeInTheDocument();
});

test('xem theo ngày: hai cuộc họp cùng giờ và cuộc họp buổi tối đều hiện trên lưới giờ', async () => {
    await open([
        meeting({ title: 'Họp A' }), meeting({ meetingId: 'm2', title: 'Họp B', startTime: '2026-12-24T08:30:00+07:00' }),
        meeting({ meetingId: 'm3', title: 'Họp tối', startTime: '2026-12-24T20:00:00+07:00', endTime: '2026-12-24T21:00:00+07:00', status: 'scheduled' }),
    ], []);
    fireEvent.click(await screen.findByRole('button', { name: 'Hôm nay' }));
    await screen.findByText('20:00');
    // Mỗi cuộc họp có mặt ở cả lưới giờ lẫn danh sách bên phải.
    for (const title of ['Họp A', 'Họp B', 'Họp tối']) expect(screen.getAllByText(title)).toHaveLength(2);
});
