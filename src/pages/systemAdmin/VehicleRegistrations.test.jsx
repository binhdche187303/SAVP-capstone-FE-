import { changeFilter } from '../../testUtils/filterSelection';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import VehicleRegistrations from './VehicleRegistrations';
import { getAdminVehicleRegistrations, getUsers, getPendingVehicleApprovals, bulkReviewVehicles, reviewVehicleRegistration, updateVehicleEditWindow, emergencyVehicleChange, emergencyVehicleDelete } from '../../service/sysAdminServices';
import { adminRegisterVehicle, getVehicleEditWindow } from '../../service/anprService';

jest.mock('../../service/sysAdminServices', () => ({
    getAdminVehicleRegistrations: jest.fn(), getUsers: jest.fn(), getUserById: jest.fn(),
    getPendingVehicleApprovals: jest.fn(), bulkReviewVehicles: jest.fn(),
    reviewVehicleRegistration: jest.fn(), reviewVehicleChange: jest.fn(),
    updateVehicleEditWindow: jest.fn(),
    emergencyVehicleChange: jest.fn(), emergencyVehicleDelete: jest.fn(),
}));
jest.mock('../../service/anprService', () => ({ getVehicleEditWindow: jest.fn(), adminRegisterVehicle: jest.fn() }));
jest.mock('../../components/common/UserAvatar', () => () => <span>Ảnh chủ xe</span>);

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    getUsers.mockResolvedValue({ success: true, data: [] });
    getPendingVehicleApprovals.mockResolvedValue({ success: true, data: { registrations: [], changes: [] } });
    getVehicleEditWindow.mockResolvedValue({ success: true, data: { enabled: false } });
    adminRegisterVehicle.mockResolvedValue({ success: true });
    getAdminVehicleRegistrations.mockImplementation(async filters => ({
        success: true, data: [], meta: { page: filters.page, total: 21, totalPages: 3 },
    }));
});

test('nút đăng ký nằm trước đồng bộ, mở form và cập nhật danh sách sau khi đăng ký xe trường', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register'] }));
    render(<VehicleRegistrations />);
    const register = await screen.findByRole('button', { name: 'Đăng ký phương tiện' });
    const sync = screen.getByRole('button', { name: 'Đồng bộ nhận diện' });
    expect(register.compareDocumentPosition(sync) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(register);
    expect(screen.getByRole('dialog', { name: 'Đăng ký phương tiện' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Chủ sở hữu *'), { target: { value: 'school' } });
    fireEvent.change(screen.getByPlaceholderText('VD: 30A-123.45'), { target: { value: '50A12345' } });
    const previousLoads = getAdminVehicleRegistrations.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Xác nhận Đăng ký' })); });
    expect(adminRegisterVehicle).toHaveBeenCalledWith(expect.objectContaining({ owner_type: 'school', plate_raw: '50A12345', user_id: undefined }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Đăng ký phương tiện' })).not.toBeInTheDocument());
    expect(getAdminVehicleRegistrations.mock.calls.length).toBeGreaterThan(previousLoads);
});

test('Duyệt tất cả mở popup tóm tắt và chỉ gọi API sau xác nhận', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register'] }));
    getPendingVehicleApprovals.mockResolvedValue({ success: true, data: {
        registrations: [{ id: 'v1', full_name: 'Giảng viên A', plate_raw: '30A-12345' }], changes: [],
    } });
    bulkReviewVehicles.mockResolvedValue({ success: true, data: [{ id: 'v1', success: true }] });
    render(<VehicleRegistrations />);
    fireEvent.click(screen.getByText('Duyệt đăng ký và thay đổi xe'));
    expect(await screen.findByText('1 đăng ký, 0 thay đổi đang chờ')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Từ chối' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem & duyệt (1)' }));
    const dialog = screen.getByRole('dialog', { name: 'Xác nhận duyệt hàng loạt' });
    expect(dialog).toHaveTextContent('Giảng viên A');
    expect(dialog).toHaveTextContent('1 đăng ký mới, 0 sửa và 0 xóa');
    expect(bulkReviewVehicles).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Xác nhận duyệt 1 yêu cầu' })); });
    await waitFor(() => expect(bulkReviewVehicles).toHaveBeenCalledWith({ ids: ['v1'], decision: 'approved' }));
});

test('Từ chối bắt buộc ghi lý do và gửi lý do lên API', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register'] }));
    getPendingVehicleApprovals.mockResolvedValue({ success: true, data: {
        registrations: [{ id: 'v1', full_name: 'Giảng viên A', plate_raw: '30A-12345' }], changes: [],
    } });
    reviewVehicleRegistration.mockResolvedValue({ success: true });
    render(<VehicleRegistrations />);
    fireEvent.click(screen.getByText('Duyệt đăng ký và thay đổi xe'));
    await screen.findByText('1 đăng ký, 0 thay đổi đang chờ');
    fireEvent.click(screen.getByRole('button', { name: 'Xem & duyệt (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }));
    const confirm = screen.getByRole('button', { name: 'Xác nhận từ chối' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Lý do từ chối'), { target: { value: '  Biển không khớp giấy tờ ' } });
    await act(async () => { fireEvent.click(confirm); });
    await waitFor(() => expect(reviewVehicleRegistration).toHaveBeenCalledWith('v1', { decision: 'rejected', comment: 'Biển không khớp giấy tờ' }));
});

test('lịch sửa xe dùng bộ chọn ngày chung của hệ thống', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register'] }));
    render(<VehicleRegistrations />);
    fireEvent.click(screen.getByText('Duyệt đăng ký và thay đổi xe'));
    expect(screen.getByText('Lịch sửa thông tin xe')).toHaveClass('text-sm');
    expect(screen.getByText('Lịch sửa thông tin xe')).not.toHaveClass('border');
    const from = screen.getAllByPlaceholderText('dd/MM/yyyy')[0];
    fireEvent.click(from);
    await waitFor(() => expect(document.querySelector('.camai-filter-calendar')).toBeInTheDocument());
});

test('trạng thái inactive hiển thị tiếng Việt và lọc được', async () => {
    getAdminVehicleRegistrations.mockImplementation(async filters => ({
        success: true,
        data: [{ id: 'inactive-1', plate_number: '29B176543', vehicle_type: 'motorbike', status: 'inactive' }],
        meta: { page: filters.page, total: 1, totalPages: 1 },
    }));
    render(<VehicleRegistrations />);
    await waitFor(() => expect(screen.getAllByText('Không hoạt động').length).toBeGreaterThan(1));
    changeFilter(screen.getByLabelText('Trạng thái'), { target: { value: 'inactive' } });
    await waitFor(() => expect(getAdminVehicleRegistrations).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'inactive' })));
});

const loaded = () => waitFor(() => expect(screen.getByRole('button', { name: '2' })).toBeEnabled());

test('status cards filter through the API, reset pagination and toggle off', async () => {
    render(<VehicleRegistrations />);
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    await waitFor(() => expect(getAdminVehicleRegistrations).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    fireEvent.click(screen.getByRole('button', { name: /Đang hoạt động/ }));
    await waitFor(() => expect(getAdminVehicleRegistrations).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, status: 'active' })));
    expect(screen.getByLabelText('Trạng thái')).toHaveValue('active');
    expect(screen.getByRole('button', { name: /Đang hoạt động/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Vô hiệu/ }));
    await waitFor(() => expect(getAdminVehicleRegistrations).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'disabled' })));
    fireEvent.click(screen.getByRole('button', { name: /Vô hiệu/ }));
    await waitFor(() => expect(getAdminVehicleRegistrations).toHaveBeenLastCalledWith(expect.objectContaining({ status: '' })));
});

test('thẻ Số chủ xe đưa con trỏ vào ô Tìm kiếm, không mở thêm ô lọc chủ xe', async () => {
    render(<VehicleRegistrations />);
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: /Số chủ xe/ }));
    expect(screen.getByRole('textbox', { name: 'Tìm kiếm' })).toHaveFocus();
    expect(screen.queryByRole('textbox', { name: 'Chủ xe' })).not.toBeInTheDocument();
});

test('total card clears combined filters to show all vehicles', async () => {
    render(<VehicleRegistrations />);
    await loaded();
    changeFilter(screen.getByRole('textbox', { name: 'Tìm kiếm' }), { target: { value: '30A' } });
    changeFilter(screen.getByLabelText('Loại phương tiện'), { target: { value: 'car' } });
    fireEvent.click(screen.getByRole('button', { name: /Đang hoạt động/ }));
    await waitFor(() => expect(getAdminVehicleRegistrations).toHaveBeenLastCalledWith(expect.objectContaining({ search: '30A', vehicleType: 'car', status: 'active' })));
    fireEvent.click(screen.getByRole('button', { name: /Tổng phương tiện/ }));
    await waitFor(() => expect(getAdminVehicleRegistrations).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, search: '', vehicleType: '', status: '' })));
    expect(screen.getByRole('button', { name: /Tổng phương tiện/ })).toHaveAttribute('aria-pressed', 'true');
});

test('thẻ thống kê lấy số trên toàn bộ dữ liệu từ meta.summary, không đếm theo trang', async () => {
    // Trang 1 chỉ có 2 xe (1 hoạt động, 1 vô hiệu, 1 chủ) nhưng toàn bộ có 30 xe / 24 / 6 / 18 chủ.
    getAdminVehicleRegistrations.mockImplementation(async filters => ({
        success: true,
        data: [
            { id: 'v1', plateNumber: '51K10137', plateRaw: '51K-101.37', status: 'active', owner: { userId: 'u1', fullName: 'A' } },
            { id: 'v2', plateNumber: '51K10274', plateRaw: '51K-102.74', status: 'disabled', owner: { userId: 'u1', fullName: 'A' } },
        ],
        meta: { page: filters.page, limit: 10, total: 30, totalPages: 3, summary: { total: 30, active: 24, disabled: 6, owners: 18 } },
    }));
    render(<VehicleRegistrations />);
    await loaded();
    const card = (name) => screen.getByRole('button', { name });
    await waitFor(() => expect(card(/Đang hoạt động/)).toHaveTextContent('24'));
    expect(card(/Tổng phương tiện/)).toHaveTextContent('30');
    expect(card(/Vô hiệu/)).toHaveTextContent('6');
    expect(card(/Số chủ xe/)).toHaveTextContent('18');
    expect(screen.queryByText('Trong trang hiện tại')).not.toBeInTheDocument();
});

test('ảnh chủ xe lấy từ API danh sách xe, không tải trước danh sách người dùng', async () => {
    getAdminVehicleRegistrations.mockResolvedValue({
        success: true,
        data: [{ id: 'v1', plate_number: '51K99902', status: 'active', owner: { user_id: 'uz', full_name: 'Zz Chủ xe', email: 'z@x.vn', avatar_url: '/uploads/avatars/z.jpg' } }],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
    render(<VehicleRegistrations />);
    expect(await screen.findByText('Zz Chủ xe')).toBeInTheDocument();
    expect(getUsers).not.toHaveBeenCalled();
});

test('Admin có thể duyệt từng yêu cầu lẻ trong popup duyệt hàng loạt', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register'] }));
    getPendingVehicleApprovals.mockResolvedValue({ success: true, data: {
        registrations: [{ id: 'v1', full_name: 'Giảng viên A', plate_raw: '30A-12345' }], changes: [],
    } });
    reviewVehicleRegistration.mockResolvedValue({ success: true });
    render(<VehicleRegistrations />);
    fireEvent.click(screen.getByText('Duyệt đăng ký và thay đổi xe'));
    await screen.findByText('1 đăng ký, 0 thay đổi đang chờ');
    fireEvent.click(screen.getByRole('button', { name: 'Xem & duyệt (1)' }));
    const approveBtn = await screen.findByRole('button', { name: 'Duyệt' });
    await act(async () => { fireEvent.click(approveBtn); });
    await waitFor(() => expect(reviewVehicleRegistration).toHaveBeenCalledWith('v1', { decision: 'approved' }));
});

test('Nút Tắt lịch sửa hiện khi cửa sổ đang mở và gọi API tắt', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register'] }));
    getVehicleEditWindow.mockResolvedValue({
        success: true,
        data: { enabled: true, starts_at: '2026-12-11T00:00:00.000Z', ends_at: '2026-12-15T23:59:59.000Z' },
    });
    updateVehicleEditWindow.mockResolvedValue({ success: true, data: { enabled: false } });
    render(<VehicleRegistrations />);
    fireEvent.click(screen.getByText('Duyệt đăng ký và thay đổi xe'));
    const disableBtn = await screen.findByRole('button', { name: 'Tắt lịch sửa' });
    await act(async () => { fireEvent.click(disableBtn); });
    await waitFor(() => expect(updateVehicleEditWindow).toHaveBeenCalledWith({ enabled: false }));
});

const BULK_ROWS = [
    { id: 'r1', plate_raw: '51A-11111', vehicle_type: 'car', status: 'active', created_at: '2026-12-20T02:00:00Z' },
    { id: 'r2', plate_raw: '51A-22222', vehicle_type: 'car', status: 'disabled', created_at: '2026-12-20T02:00:00Z' },
    { id: 'r3', plate_raw: '51A-33333', vehicle_type: 'car', status: 'pending', created_at: '2026-12-20T02:00:00Z' },
];

test('chọn nhiều xe bằng checkbox rồi xóa cùng lúc với một lý do chung', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register', 'anpr.vehicle.admin_delete'] }));
    getAdminVehicleRegistrations.mockResolvedValue({ success: true, data: BULK_ROWS, meta: { page: 1, total: 3, totalPages: 1 } });
    emergencyVehicleDelete.mockResolvedValue({ success: true });
    render(<VehicleRegistrations />);
    await screen.findByLabelText('Chọn xe 51A-11111');
    expect(screen.queryByLabelText('Chọn xe 51A-33333')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Chọn tất cả xe trên trang'));
    expect(screen.getByText('Đã chọn 2 xe')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tạm dừng \(1\)/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kích hoạt lại \(1\)/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xóa \(2\)/ }));
    const dialog = screen.getByRole('dialog', { name: 'Xóa 2 phương tiện' });
    expect(dialog).toHaveTextContent('51A-11111');
    expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Lý do \(dùng chung/), { target: { value: 'Xe đã thanh lý' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' })); });
    await waitFor(() => expect(emergencyVehicleDelete).toHaveBeenCalledTimes(2));
    expect(emergencyVehicleDelete).toHaveBeenCalledWith('r1', { action: 'delete', reason: 'Xe đã thanh lý' });
    expect(emergencyVehicleDelete).toHaveBeenCalledWith('r2', { action: 'delete', reason: 'Xe đã thanh lý' });
});

test('tạm dừng hàng loạt chỉ áp dụng cho xe đang hoạt động trong số đã chọn', async () => {
    localStorage.setItem('user', JSON.stringify({ permissions: ['anpr.vehicle.admin_register'] }));
    getAdminVehicleRegistrations.mockResolvedValue({ success: true, data: BULK_ROWS, meta: { page: 1, total: 3, totalPages: 1 } });
    emergencyVehicleChange.mockResolvedValue({ success: true });
    render(<VehicleRegistrations />);
    fireEvent.click(await screen.findByLabelText('Chọn xe 51A-11111'));
    fireEvent.click(screen.getByLabelText('Chọn xe 51A-22222'));
    expect(screen.queryByRole('button', { name: /^Xóa/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tạm dừng \(1\)/ }));
    fireEvent.change(screen.getByLabelText(/Lý do \(dùng chung/), { target: { value: 'Tạm khóa' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' })); });
    await waitFor(() => expect(emergencyVehicleChange).toHaveBeenCalledTimes(1));
    expect(emergencyVehicleChange).toHaveBeenCalledWith('r1', { action: 'status', reason: 'Tạm khóa', new_status: 'disabled' });
});
