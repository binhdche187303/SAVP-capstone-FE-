import { changeFilter } from '../../testUtils/filterSelection';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import VehicleRegistrations from './VehicleRegistrations';
import { getAdminVehicleRegistrations, getUsers } from '../../service/sysAdminServices';

jest.mock('../../service/sysAdminServices', () => ({
    getAdminVehicleRegistrations: jest.fn(), getUsers: jest.fn(), getUserById: jest.fn(),
}));
jest.mock('../../components/common/UserAvatar', () => () => <span>Ảnh chủ xe</span>);

beforeEach(() => {
    jest.clearAllMocks();
    getUsers.mockResolvedValue({ success: true, data: [] });
    getAdminVehicleRegistrations.mockImplementation(async filters => ({
        success: true, data: [], meta: { page: filters.page, total: 21, totalPages: 3 },
    }));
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
