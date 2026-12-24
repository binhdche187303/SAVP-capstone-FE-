import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import MeetingAttendanceBoard from './MeetingAttendanceBoard';
import { getMeetingAttendance, invalidateAttendanceRecord, manualAttendanceCheckIn, updateAttendanceStatus } from '../../service/managerServices';

jest.mock('../../service/managerServices', () => ({
    getMeetingAttendance: jest.fn(), updateAttendanceStatus: jest.fn(), invalidateAttendanceRecord: jest.fn(),
    manualAttendanceCheckIn: jest.fn(), submitAttendanceExcuse: jest.fn(), reviewAttendanceExcuse: jest.fn(),
}));
jest.mock('../../utils/socket', () => ({ getSocket: () => ({ on: () => {}, off: () => {} }), subscribeToMeeting: () => () => {} }));
jest.mock('./MeetingAttendanceExportButton', () => () => null);

const start = new Date(2026, 11, 24, 9, 0).toISOString();
const end = new Date(2026, 11, 24, 10, 0).toISOString();
const open = async (item) => {
    getMeetingAttendance.mockResolvedValue({ success: true, data: {
        meeting: { id: 'm', startTime: start, endTime: end }, permissions: { canViewAttendanceSource: true }, summary: {}, meta: { total: 1, totalPages: 1 },
        items: [{ userId: 'u1', fullName: 'Nguyễn An', participantRole: 'attendee', ...item }],
    } });
    manualAttendanceCheckIn.mockResolvedValue({ success: true });
    updateAttendanceStatus.mockResolvedValue({ success: true });
    render(<MeetingAttendanceBoard meetingId="m" />);
    fireEvent.click(await screen.findByTitle('Đổi trạng thái'));
    return within((await screen.findByText('Cập nhật điểm danh')).closest('div.bg-white'));
};
const save = (modal) => fireEvent.click(modal.getByRole('button', { name: /Lưu trạng thái/ }));
const absent = { id: null, attendanceStatus: 'absent' };

test('người chưa có bản ghi: chọn sẵn Có mặt và gửi đúng trạng thái, không gửi giờ hiện tại', async () => {
    const modal = await open(absent);
    expect(modal.getByLabelText('Trạng thái mới')).toHaveValue('present');
    save(modal);
    await waitFor(() => expect(manualAttendanceCheckIn).toHaveBeenCalledWith('m', { userId: 'u1', attendanceStatus: 'present' }));
});

test('Đến muộn: phải nhập giờ đến, gửi theo ngày họp', async () => {
    const modal = await open(absent);
    fireEvent.change(modal.getByLabelText('Trạng thái mới'), { target: { value: 'late' } });
    expect(modal.getByRole('button', { name: /Lưu trạng thái/ })).toBeDisabled();
    fireEvent.change(modal.getByLabelText(/Giờ đến/), { target: { value: '09:25' } });
    save(modal);
    await waitFor(() => expect(manualAttendanceCheckIn).toHaveBeenCalledWith('m', {
        userId: 'u1', attendanceStatus: 'late', checkInTime: new Date(2026, 11, 24, 9, 25).toISOString(),
    }));
});

test('Về sớm: người chưa có bản ghi cũng phải có ghi chú', async () => {
    const modal = await open(absent);
    fireEvent.change(modal.getByLabelText('Trạng thái mới'), { target: { value: 'left_early' } });
    expect(modal.getByRole('button', { name: /Lưu trạng thái/ })).toBeDisabled();
    fireEvent.change(modal.getByLabelText(/Ghi chú/), { target: { value: 'Rời phòng 9:20' } });
    save(modal);
    await waitFor(() => expect(manualAttendanceCheckIn).toHaveBeenCalledWith('m', { userId: 'u1', attendanceStatus: 'left_early', note: 'Rời phòng 9:20' }));
});

test('đã có bản ghi: sửa trạng thái như cũ', async () => {
    const modal = await open({ id: 'r1', attendanceStatus: 'late', checkInTime: start });
    fireEvent.change(modal.getByLabelText('Trạng thái mới'), { target: { value: 'present' } });
    save(modal);
    await waitFor(() => expect(updateAttendanceStatus).toHaveBeenCalledWith('m', 'r1', { attendanceStatus: 'present' }));
    expect(manualAttendanceCheckIn).not.toHaveBeenCalled();
});

const cancel = async () => {
    await open({ id: 'r1', attendanceStatus: 'present', checkInTime: start });
    fireEvent.click(screen.getByTitle('Hủy hiệu lực check-in'));
    const box = within((await screen.findByText('Hủy hiệu lực điểm danh?')).closest('div.bg-white'));
    getMeetingAttendance.mockClear();
    fireEvent.click(box.getByRole('button', { name: 'Đồng ý hủy' }));
};

test('hủy phần ghi tay, camera đã nhận ra: báo trở về kết quả của camera', async () => {
    invalidateAttendanceRecord.mockResolvedValue({ success: true, data: { attendanceStatus: 'late' } });
    await cancel();
    expect(await screen.findByText('Đã bỏ phần ghi tay, trở về kết quả của camera.')).toBeInTheDocument();
    expect(getMeetingAttendance).toHaveBeenCalled();
});

test('hủy hẳn: báo đã hủy', async () => {
    invalidateAttendanceRecord.mockResolvedValue({ success: true, data: { attendanceStatus: 'invalidated' } });
    await cancel();
    expect(await screen.findByText('Đã hủy hiệu lực bản ghi điểm danh.')).toBeInTheDocument();
});

test('hủy lỗi (người khác vừa hủy): đóng hộp thoại, tải lại bảng và vẫn hiện lỗi', async () => {
    invalidateAttendanceRecord.mockResolvedValue({ success: false, message: 'Kết quả điểm danh này đã được hủy trước đó.' });
    await cancel();
    await waitFor(() => expect(getMeetingAttendance).toHaveBeenCalled());
    expect(await screen.findByText('Kết quả điểm danh này đã được hủy trước đó.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Hủy hiệu lực điểm danh?')).toBeNull());
});

test('không có bản ghi thì không có nút hủy hiệu lực', async () => {
    await open(absent);
    expect(screen.queryByTitle('Hủy hiệu lực check-in')).toBeNull();
});
