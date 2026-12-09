import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EmployeeTodayOverview from './EmployeeTodayOverview';
import { getMyAttendanceStats, getMyMeetingHistory, getMySchedule } from '../../service/employeeServices';
import { getEmployeeSummary, getMyUserJourney } from '../../service/campusService';
import { getMyPenaltyReport, getUserPresence } from '../../service/managerServices';
import { useFaceStatus } from '../../components/biometric/FaceMenuItem';

jest.mock('../../service/employeeServices', () => ({
    getMySchedule: jest.fn(),
    getMyMeetingHistory: jest.fn(),
    getMyAttendanceStats: jest.fn(),
}));

jest.mock('../../service/campusService', () => ({
    getMyUserJourney: jest.fn(),
    getEmployeeSummary: jest.fn(),
}));

jest.mock('../../service/managerServices', () => ({
    getUserPresence: jest.fn(),
    getMyPenaltyReport: jest.fn(),
}));

jest.mock('../../components/biometric/FaceMenuItem', () => ({
    useFaceStatus: jest.fn(),
}));

const TZ = 'Asia/Ho_Chi_Minh';
const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const yesterdayKey = new Date(new Date(`${todayKey}T00:00:00+07:00`).getTime() - 86400000).toLocaleDateString('en-CA', { timeZone: TZ });
const tomorrowKey = new Date(new Date(`${todayKey}T00:00:00+07:00`).getTime() + 86400000).toLocaleDateString('en-CA', { timeZone: TZ });

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('user', JSON.stringify({ id: 'emp-1', fullName: 'Nguyễn Văn A' }));
    useFaceStatus.mockReturnValue({
        label: 'Đã đăng ký',
        className: 'bg-green-50 text-green-700 border-green-200',
    });

    getMySchedule.mockResolvedValue({
        success: true,
        data: {
            items: [
                {
                    meetingId: 'm-1',
                    title: 'Họp giao ban tuần',
                    startTime: `${todayKey}T23:00:00+07:00`,
                    endTime: `${todayKey}T23:55:00+07:00`,
                    status: 'scheduled',
                    userRole: 'attendee',
                    calendarType: 'UNIT',
                    room: { roomName: 'Phòng A.102' },
                    host: { fullName: 'Trưởng phòng B' },
                },
                {
                    meetingId: 'm-2',
                    title: 'Họp tổng kết quý',
                    startTime: `${tomorrowKey}T09:00:00+07:00`,
                    endTime: `${tomorrowKey}T10:30:00+07:00`,
                    status: 'scheduled',
                    userRole: 'host',
                    calendarType: 'SCHOOL_LEADERSHIP',
                    room: { roomName: 'Hội trường A' },
                    host: { fullName: 'Nguyễn Văn A' },
                },
            ],
        },
    });

    getMyMeetingHistory.mockResolvedValue({
        success: true,
        data: {
            items: [
                {
                    meetingId: 'h-1',
                    title: 'Họp triển khai kế hoạch',
                    startTime: `${yesterdayKey}T14:00:00+07:00`,
                    endTime: `${yesterdayKey}T15:00:00+07:00`,
                    status: 'completed',
                    room: { roomName: 'Phòng A.114' },
                    organizerName: 'Phòng Hành chính',
                    durationMinutes: 60,
                },
            ],
        },
    });

    getUserPresence.mockResolvedValue({
        success: true,
        data: { duration: { durationMs: 54 * 60000, presentRatio: 0.9 } },
    });

    getMyUserJourney.mockResolvedValue({
        success: true,
        data: {
            events: [
                {
                    time: `${todayKey}T07:45:00+07:00`,
                    type: 'gate',
                    direction: 'enter',
                    zoneName: 'Cổng chính',
                    plateNumber: '59A-123.45',
                    deviceName: 'Cam Cổng 1',
                },
                {
                    time: `${yesterdayKey}T08:10:00+07:00`,
                    type: 'zone',
                    direction: 'appear',
                    zoneName: 'Sảnh Tầng 1',
                    deviceName: 'Cam Sảnh',
                },
            ],
        },
    });

    getMyAttendanceStats.mockResolvedValue({
        success: true,
        data: {
            summary: {
                totalRequired: 10,
                onTimeCount: 9,
                lateCount: 1,
                absentCount: 0,
                onTimeRate: 90,
            },
        },
    });

    getMyPenaltyReport.mockResolvedValue({
        success: true,
        data: {
            summary: { totalMeetings: 10, totalPoints: -1, late: 1, leftEarly: 0, absent: 0, excused: 0 },
        },
    });

    getEmployeeSummary.mockResolvedValue({
        success: true,
        data: {
            gateAccessToday: [{ direction: 'enter', accessTime: `${todayKey}T07:45:00+07:00` }],
            vehicleStatus: { plateNumber: '59A-123.45', status: 'active' },
            meetingsToday: 1,
        },
    });
});

afterEach(() => {
    localStorage.clear();
});

test('renders upcoming meetings, participation history with presence, attendance stats, and campus journey', async () => {
    render(
        <MemoryRouter>
            <EmployeeTodayOverview />
        </MemoryRouter>,
    );

    expect(await screen.findByText('Họp tổng kết quý')).toBeInTheDocument();
    expect(screen.getAllByText('Họp giao ban tuần').length).toBeGreaterThan(0);
    expect(await screen.findByText('Họp triển khai kế hoạch')).toBeInTheDocument();
    expect(await screen.findByText('Có mặt')).toBeInTheDocument();
    expect(screen.getAllByText('90%').length).toBeGreaterThan(0);
    expect(screen.getByText('Cổng chính')).toBeInTheDocument();
    expect(screen.getAllByText('59A-123.45').length).toBeGreaterThan(0);
    expect(screen.getByText(/Trong khuôn viên/)).toBeInTheDocument();
    expect(screen.getByText(/FaceID: Đã đăng ký/)).toBeInTheDocument();

    // Switch campus journey scope to 7 days
    fireEvent.click(screen.getByRole('tab', { name: /7 ngày/i }));
    await waitFor(() => {
        expect(screen.getByText('Sảnh Tầng 1')).toBeInTheDocument();
    });
});

test('handles empty states and partial API failures gracefully without crashing', async () => {
    getMySchedule.mockRejectedValue(new Error('network error'));
    getMyMeetingHistory.mockResolvedValue({ success: true, data: { items: [] } });
    getMyUserJourney.mockResolvedValue({ success: true, data: { events: [] } });
    getMyAttendanceStats.mockResolvedValue({
        success: true,
        data: { summary: { totalRequired: 0, onTimeCount: 0, lateCount: 0, absentCount: 0, onTimeRate: null } },
    });
    getMyPenaltyReport.mockRejectedValue(new Error('offline'));
    getEmployeeSummary.mockRejectedValue(new Error('offline'));

    render(
        <MemoryRouter>
            <EmployeeTodayOverview />
        </MemoryRouter>,
    );

    expect(await screen.findByText(/Không thể tải danh sách lịch họp/i)).toBeInTheDocument();
    expect(screen.getByText('Chưa có lịch sử tham gia cuộc họp')).toBeInTheDocument();
    expect(screen.getByText('Hôm nay chưa ghi nhận di chuyển nào')).toBeInTheDocument();
    expect(screen.getByText('Chưa có dữ liệu điểm danh tháng này')).toBeInTheDocument();
});
