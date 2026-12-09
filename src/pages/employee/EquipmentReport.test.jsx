import { fireEvent, render, screen } from '@testing-library/react';
import EquipmentReport from './EquipmentReport';
import { getEquipments, getEquipmentReportRooms } from '../../service/equipmentServices';

jest.mock('../../service/equipmentServices', () => ({
    getEquipments: jest.fn(), getEquipmentReportRooms: jest.fn(), reportEquipmentFault: jest.fn(),
}));
beforeEach(() => jest.clearAllMocks());

test('không báo danh sách trống khi tải phòng thất bại', async () => {
    getEquipmentReportRooms.mockRejectedValue(new Error('Không thể tải danh sách phòng.'));
    render(<EquipmentReport />);
    expect(await screen.findByText('Không thể tải danh sách phòng.')).toBeInTheDocument();
    expect(screen.queryByText('0 phòng')).not.toBeInTheDocument();
});

test('bảo vệ thấy và tìm được phòng dù phòng chưa có thiết bị', async () => {
    getEquipmentReportRooms.mockResolvedValue({ success: true, data: { scope: 'all', rooms: [
        { id: 'r1', roomName: 'Phòng A101', roomCode: 'A101', location: 'Tòa A' },
        { id: 'r2', roomName: 'Phòng B202', roomCode: 'B202', location: 'Tòa B' },
    ] } });
    render(<EquipmentReport />);
    expect(await screen.findByText('Phòng B202')).toBeInTheDocument();
    expect(screen.getByText('Báo cáo thiết bị hỏng')).toBeInTheDocument();
    expect(getEquipments).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText('Tìm theo tên, mã phòng hoặc vị trí…'), { target: { value: 'B202' } });
    expect(screen.queryByText('Phòng A101')).not.toBeInTheDocument();
    expect(screen.getByText('Phòng B202')).toBeInTheDocument();
});

test('phạm vi cá nhân không tự lấy thêm phòng ngoài danh sách được phép', async () => {
    getEquipmentReportRooms.mockResolvedValue({ success: true, data: { scope: 'personal', rooms: [
        { id: 'r1', roomName: 'Phòng giảng dạy', roomCode: 'A101' },
    ] } });
    render(<EquipmentReport />);
    expect(await screen.findByText('Phòng giảng dạy')).toBeInTheDocument();
    expect(screen.getByText('1 phòng')).toBeInTheDocument();
    expect(getEquipments).not.toHaveBeenCalled();
});

test('thông báo rõ khi chưa có phòng đã họp hoặc giảng dạy', async () => {
    getEquipmentReportRooms.mockResolvedValue({ success: true, data: { scope: 'personal', rooms: [] } });
    render(<EquipmentReport />);
    expect(await screen.findByText('Chưa có phòng đã họp hoặc phòng bạn giảng dạy.')).toBeInTheDocument();
});

test.each(['A301', 'a301', 'A.301'])('tìm phòng có dấu chấm bằng %s', async (query) => {
    getEquipmentReportRooms.mockResolvedValue({ success: true, data: { scope: 'all', rooms: [
        { id: 'r1', roomName: 'A.301', roomCode: 'R001' },
        { id: 'r2', roomName: 'A.308', roomCode: 'R002' },
    ] } });
    render(<EquipmentReport />);
    await screen.findByText('A.301');
    fireEvent.change(screen.getByPlaceholderText('Tìm theo tên, mã phòng hoặc vị trí…'), { target: { value: query } });
    expect(screen.getByText('A.301')).toBeInTheDocument();
    expect(screen.queryByText('A.308')).not.toBeInTheDocument();
});
