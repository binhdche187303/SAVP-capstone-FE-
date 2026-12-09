import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StudentHome from './StudentHome';
import {
    fetchClassAttendanceClasses,
    fetchClassSessions,
    fetchStudentAttendanceReport,
} from '../../service/classAttendanceService';
import { useFaceStatus } from '../../components/biometric/FaceMenuItem';

jest.mock('../../service/classAttendanceService', () => ({
    fetchClassAttendanceClasses: jest.fn(),
    fetchClassSessions: jest.fn(),
    fetchStudentAttendanceReport: jest.fn(),
}));

jest.mock('../../components/biometric/FaceMenuItem', () => ({
    useFaceStatus: jest.fn(),
}));

jest.mock('../../components/common/DashboardBanner', () => () => null);

const toDateKey = (date) => (
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const buildFixtures = () => {
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const todayKey = toDateKey(today);
    const tomorrowKey = toDateKey(tomorrow);

    return {
        todayKey,
        tomorrowKey,
        classes: [
            {
                id: 'c1',
                code: '241IT01',
                subjectCode: 'IT01',
                subject: 'Trí tuệ nhân tạo',
                semester: 'HK1 2026-2027',
                teacher: 'TS. Nguyễn Văn A',
            },
            {
                id: 'c2',
                code: '241IT02',
                subjectCode: 'IT02',
                subject: 'Phân tích dữ liệu',
                semester: 'HK1 2026-2027',
                teacher: 'ThS. Trần Thị B',
            },
            {
                id: 'c3',
                code: '241IT03',
                subjectCode: 'IT03',
                subject: 'An toàn hệ thống',
                semester: 'HK1 2026-2027',
                teacher: 'TS. Lê Minh C',
            },
        ],
        sessions: [
            {
                id: 's-today',
                classId: 'c1',
                date: todayKey,
                startTime: '22:00',
                endTime: '23:30',
                subject: 'Trí tuệ nhân tạo',
                subjectCode: 'IT01',
                classCode: '241IT01',
                room: 'A.305',
                teacher: 'TS. Nguyễn Văn A',
                status: 'scheduled',
            },
            {
                id: 's-tomorrow',
                classId: 'c2',
                date: tomorrowKey,
                startTime: '08:00',
                endTime: '10:30',
                subject: 'Phân tích dữ liệu',
                subjectCode: 'IT02',
                classCode: '241IT02',
                room: 'B1.201',
                teacher: 'ThS. Trần Thị B',
                status: 'scheduled',
            },
        ],
        weekReport: {
            period: { from: todayKey, to: todayKey },
            summary: {
                totalSessions: 5,
                attended: 4,
                onTime: 3,
                late: 1,
                absent: 1,
                attendanceRate: 80,
            },
            entries: [],
        },
        monthReport: {
            period: { from: '2026-12-01', to: todayKey },
            summary: {
                totalSessions: 12,
                attended: 11,
                onTime: 10,
                late: 1,
                absent: 1,
                attendanceRate: 92,
            },
            entries: [
                {
                    id: 'rec-1',
                    dateText: '08/12/2026',
                    className: 'IT01 - Trí tuệ nhân tạo',
                    schedule: '07:30 - 10:00',
                    room: 'A.305',
                    checkInText: '07:25',
                    checkOutText: '10:02',
                    status: 'on_time',
                    statusLabel: 'Đúng giờ',
                },
            ],
        },
    };
};

beforeEach(() => {
    jest.clearAllMocks();
    const fixtures = buildFixtures();
    useFaceStatus.mockReturnValue({
        label: 'Đã đăng ký',
        className: 'bg-green-50 text-green-700 border-green-200',
        needsAction: false,
    });

    fetchClassAttendanceClasses.mockResolvedValue(fixtures.classes);
    fetchClassSessions.mockResolvedValue(fixtures.sessions);
    fetchStudentAttendanceReport.mockImplementation(async ({ mode }) => (
        mode === 'month' ? fixtures.monthReport : fixtures.weekReport
    ));
});

test('renders student KPIs, context status, schedule spotlight, attendance chart, and recent logs without subjects card', async () => {
    render(
        <MemoryRouter initialEntries={['/student']}>
            <StudentHome />
        </MemoryRouter>,
    );

    const kpiRegion = within(screen.getByRole('region', { name: 'Chỉ số học tập sinh viên' }));
    expect(await kpiRegion.findByText('80%')).toBeInTheDocument();
    expect(kpiRegion.getByText('3')).toBeInTheDocument();
    expect(kpiRegion.getByText('4')).toBeInTheDocument();
    expect(kpiRegion.getByText('1')).toBeInTheDocument();

    expect(screen.getByText('Khuôn mặt: Đã đăng ký')).toBeInTheDocument();
    expect(screen.getByText('1 buổi học hôm nay')).toBeInTheDocument();

    const scheduleSection = within(screen.getByRole('region', { name: 'Lịch học sắp tới' }));
    expect(scheduleSection.getByText(/Buổi học kế tiếp/i)).toBeInTheDocument();
    expect(scheduleSection.getAllByText('Trí tuệ nhân tạo').length).toBeGreaterThan(0);
    expect(scheduleSection.getByText('Phân tích dữ liệu')).toBeInTheDocument();

    const recentSection = within(screen.getByRole('region', { name: 'Lịch sử điểm danh gần đây' }));
    expect(recentSection.getByText('IT01 - Trí tuệ nhân tạo')).toBeInTheDocument();
    expect(recentSection.getByText('Đúng giờ')).toBeInTheDocument();

    expect(screen.queryByRole('region', { name: 'Các lớp học phần đang theo học' })).not.toBeInTheDocument();
});

test('supports toggling schedule filter (Today vs 14 days) and attendance period (Week vs Month)', async () => {
    render(
        <MemoryRouter initialEntries={['/student']}>
            <StudentHome />
        </MemoryRouter>,
    );

    const kpiRegion = within(screen.getByRole('region', { name: 'Chỉ số học tập sinh viên' }));
    expect(await kpiRegion.findByText('80%')).toBeInTheDocument();

    // Switch schedule filter to Today
    fireEvent.click(screen.getByRole('tab', { name: /Hôm nay/i }));
    const scheduleSection = within(screen.getByRole('region', { name: 'Lịch học sắp tới' }));
    expect(scheduleSection.queryByText('Phân tích dữ liệu')).not.toBeInTheDocument();
    expect(scheduleSection.getAllByText('Trí tuệ nhân tạo').length).toBeGreaterThan(0);

    // Switch back to 14 days
    fireEvent.click(screen.getByRole('tab', { name: /14 ngày/i }));
    expect(scheduleSection.getByText('Phân tích dữ liệu')).toBeInTheDocument();

    // Switch attendance mode to Month
    fireEvent.click(screen.getByRole('tab', { name: /Tháng này/i }));
    expect(await kpiRegion.findByText('92%')).toBeInTheDocument();
    const attendanceSection = within(screen.getByRole('region', { name: 'Thống kê chuyên cần sinh viên' }));
    expect(attendanceSection.getByText(/11\/12 buổi đã ghi nhận điểm danh/i)).toBeInTheDocument();
});

test('shows alert banner on full API failure and supports empty state gracefully', async () => {
    fetchStudentAttendanceReport.mockRejectedValue(new Error('Network error'));
    fetchClassAttendanceClasses.mockRejectedValue(new Error('Network error'));
    fetchClassSessions.mockRejectedValue(new Error('Network error'));

    render(
        <MemoryRouter initialEntries={['/student']}>
            <StudentHome />
        </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/Không thể tải dữ liệu học tập/i);
    expect(screen.getByText(/Không có buổi học nào trong 14 ngày tới/i)).toBeInTheDocument();
    expect(screen.getByText(/Chưa có lịch sử điểm danh tháng này/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Các lớp học phần đang theo học' })).not.toBeInTheDocument();
});
