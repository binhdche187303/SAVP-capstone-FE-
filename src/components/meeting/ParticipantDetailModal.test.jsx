import { render, screen } from '@testing-library/react';
import ParticipantDetailModal from './ParticipantDetailModal';
import { getUserById, getUserPublicProfile } from '../../service/employeeServices';

jest.mock('../../service/employeeServices', () => ({
    getUserById: jest.fn(),
    getUserPublicProfile: jest.fn(),
}));

const participant = { userId: 'u-long', fullName: 'Trần Quang Long', email: 'longtq@uel.edu.vn' };
const open = () => render(<ParticipantDetailModal isOpen participant={participant} onClose={() => {}} />);

beforeEach(() => jest.resetAllMocks());

test('người tham dự thường: không có quyền hồ sơ đầy đủ → hiện hồ sơ công khai, không báo lỗi', async () => {
    getUserById.mockRejectedValue({ success: false, status: 403, error: { message: 'Bạn không có quyền xem hồ sơ của nhân sự này.' } });
    getUserPublicProfile.mockResolvedValue({
        success: true,
        data: { id: 'u-long', fullName: 'Trần Quang Long', email: 'longtq@uel.edu.vn', employeeCode: 'NV001', department: { id: 'd1', departmentName: 'Phòng Đào tạo' }, avatarUrl: null },
    });
    open();
    expect(await screen.findByText('Phòng Đào tạo')).toBeInTheDocument();
    expect(screen.getByText('NV001')).toBeInTheDocument();
    // Không pop-up (skipToast) và không dòng lỗi / trạng thái "Không rõ" / số điện thoại trống.
    expect(getUserById).toHaveBeenCalledWith('u-long', { skipToast: true });
    expect(getUserPublicProfile).toHaveBeenCalledWith('u-long', { skipToast: true });
    expect(screen.queryByText(/lỗi|Không tải được/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Không rõ')).not.toBeInTheDocument();
    expect(screen.queryByText('Số điện thoại')).not.toBeInTheDocument();
});

test('người có quyền: hiện hồ sơ đầy đủ, không gọi hồ sơ công khai', async () => {
    getUserById.mockResolvedValue({
        success: true,
        data: { id: 'u-long', fullName: 'Trần Quang Long', email: 'longtq@uel.edu.vn', phoneNumber: '0912345678', employmentStatus: 'active', department: { departmentName: 'Phòng Đào tạo' } },
    });
    open();
    expect(await screen.findByText('0912345678')).toBeInTheDocument();
    expect(screen.getByText('Đang làm việc')).toBeInTheDocument();
    expect(getUserPublicProfile).not.toHaveBeenCalled();
});

test('cả hai API lỗi: hiện thông tin có sẵn trong cuộc họp kèm ghi chú nhẹ', async () => {
    getUserById.mockRejectedValue(new Error('network'));
    getUserPublicProfile.mockRejectedValue(new Error('network'));
    open();
    expect(await screen.findByText(/Không tải được hồ sơ/)).toBeInTheDocument();
    expect(screen.getByText('longtq@uel.edu.vn')).toBeInTheDocument();
});
