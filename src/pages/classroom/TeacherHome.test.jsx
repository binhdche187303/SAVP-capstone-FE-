import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TeacherHome from './TeacherHome';
import {
    fetchAttendanceWarnings,
    fetchClassAttendanceClasses,
    fetchClassAttendanceSummary,
    fetchClassSessions,
    fetchTeacherClassAttendanceReport,
} from '../../service/classAttendanceService';
import { getEmployeeSummary } from '../../service/campusService';
import { getMyMeetingHistory, getMySchedule } from '../../service/employeeServices';
import { getMyUserJourney } from '../../service/campusService';
import { useFaceStatus } from '../../components/biometric/FaceMenuItem';

jest.mock('../../service/classAttendanceService', () => ({
    fetchClassAttendanceClasses: jest.fn(),
    fetchClassSessions: jest.fn(),
    fetchClassAttendanceSummary: jest.fn(),
    fetchTeacherClassAttendanceReport: jest.fn(),
    fetchAttendanceWarnings: jest.fn(),
}));

jest.mock('../../service/campusService', () => ({
    getEmployeeSummary: jest.fn(),
    getMyUserJourney: jest.fn(),
}));

jest.mock('../../service/employeeServices', () => ({
    getMySchedule: jest.fn(),
    getMyMeetingHistory: jest.fn(),
}));

jest.mock('../../components/biometric/FaceMenuItem', () => ({
    useFaceStatus: jest.fn(),
}));

jest.mock('../../components/common/DashboardBanner', () => () => null);

beforeEach(() => {
    jest.clearAllMocks();
    useFaceStatus.mockReturnValue({
        label: 'Đã đăng ký',
        className: 'bg-green-50 text-green-700 border-green-200',
    });

    fetchClassAttendanceClasses.mockResolvedValue([
        { id: 'c1', code: '241IT01', subjectCode: 'IT01', subject: 'Lập trình Web', studentCount: 45 },
        { id: 'c2', code: '241IT02', subjectCode: 'IT02', subject: 'Cơ sở dữ liệu', studentCount: 50 },
    ]);

    fetchClassSessions.mockResolvedValue([
        {
            id: 's1',
            classId: 'c1',
            subjectCode: 'IT01',
            classCode: '241IT01',
            subject: 'Lập trình Web',
            semester: 'HK1 2026-2027',
            startTime: '07:30',
            endTime: '10:00',
            room: 'A.302',
            studentCount: 45,
            status: 'scheduled',
        },
    ]);

    fetchClassAttendanceSummary.mockResolvedValue({ total: 45, checkedIn: 40, late: 2, left: 0, missing: 3 });

    fetchTeacherClassAttendanceReport.mockResolvedValue({
        totals: { totalSessions: 200, attended: 176, onTime: 164, late: 12, absent: 24, rate: 88 },
        rows: [
            { id: 'c1', code: '241IT01', subject: 'Lập trình Web', totalSessions: 100, rate: 90 },
            { id: 'c2', code: '241IT02', subject: 'Cơ sở dữ liệu', totalSessions: 100, rate: 86 },
        ],
        trend: [
            { weekStart: '2026-12-01', weekEnd: '2026-12-07', rate: 88 },
        ],
    });

    fetchAttendanceWarnings.mockResolvedValue({
        summary: { exceeded: 1, near: 2, studentsChecked: 95 },
        rows: [
            { code: 'K2340601', name: 'Trần Minh B', classCode: '241IT01', level: 'exceeded', absentRate: 25 },
            { code: 'K2340602', name: 'Lê Thị C', classCode: '241IT02', level: 'near', absentRate: 15 },
        ],
    });

    getEmployeeSummary.mockResolvedValue({
        success: true,
        data: { gateAccessToday: [{ direction: 'enter', accessTime: '2026-12-09T00:15:00Z' }] },
    });

    getMySchedule.mockResolvedValue({ success: true, data: { items: [] } });
    getMyMeetingHistory.mockResolvedValue({ success: true, data: { items: [] } });
    getMyUserJourney.mockResolvedValue({
        success: true,
        data: {
            events: [
                { time: '2026-12-09T00:15:00Z', type: 'gate', direction: 'enter', zoneName: 'Cổng chính', plateNumber: '59A-999.99' },
            ],
        },
    });
});

test('renders teacher KPIs, teaching sessions, class attendance stats, student warnings, and personal tabs', async () => {
    render(
        <MemoryRouter initialEntries={['/teacher']}>
            <TeacherHome />
        </MemoryRouter>,
    );

    const kpis = within(screen.getByRole('region', { name: 'Tổng quan giảng dạy' }));
    expect(await kpis.findByText('95')).toBeInTheDocument();
    expect(screen.getAllByText('88%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lập trình Web').length).toBeGreaterThan(0);
    expect(screen.getByText('Trần Minh B')).toBeInTheDocument();
    expect(screen.getByText('Lê Thị C')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Xu hướng tuần/i }));
    expect(await screen.findByText(/Tỷ lệ có mặt trung bình qua các tuần/i)).toBeInTheDocument();

    expect(screen.queryByRole('tab', { name: /Họp sắp tới/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Chưa có cuộc họp sắp tới trong 7 ngày.')).not.toBeInTheDocument();
    expect(await screen.findByText('Cổng chính')).toBeInTheDocument();
    expect(screen.getByText('59A-999.99')).toBeInTheDocument();
});

 test('chỉ hiện tab họp khi giảng viên có lịch liên quan, di chuyển vẫn được chọn mặc định', async () => {
    const next = new Date(Date.now() + 86400000).toISOString();
    getMySchedule.mockResolvedValue({ success: true, data: { items: [{ id: 'meeting-1', title: 'Họp bộ môn', startTime: next }] } });
    render(<MemoryRouter initialEntries={['/teacher']}><TeacherHome /></MemoryRouter>);
    const meetingTab = await screen.findByRole('tab', { name: /Họp sắp tới/ });
    expect(screen.getByRole('tab', { name: /Di chuyển/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(meetingTab);
    expect(await screen.findByText('Họp bộ môn')).toBeInTheDocument();
});
