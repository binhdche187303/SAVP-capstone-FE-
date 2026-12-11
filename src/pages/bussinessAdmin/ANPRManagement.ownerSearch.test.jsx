import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ANPRManagement from './ANPRManagement';
import { getUsers } from '../../service/employeeServices';
import { adminRegisterVehicle, getVehicleHistoryCameras } from '../../service/anprService';

// This test covers owner search; the Leaflet map is a separate UI dependency.
jest.mock('../../components/anpr/CameraMapModal', () => () => null);

jest.mock('../../service/employeeServices', () => ({ getUsers: jest.fn() }));
jest.mock('../../service/anprService', () => ({
    getVehicleHistoryCameras: jest.fn(async () => ({ success: true, data: [] })),
    getAdminVehicleHistory: jest.fn(async () => ({ success: true, data: [], meta: { total: 0 } })),
    adminRegisterVehicle: jest.fn(async () => ({ success: true })),
    getUnknownVehicles: jest.fn(async () => ({ success: true, data: [], meta: { total: 0 } })),
    mockAnprVehicleEvent: jest.fn(),
    setupMockAnprCamera: jest.fn(),
}));

beforeEach(() => {
    jest.clearAllMocks();
    getVehicleHistoryCameras.mockResolvedValue({ success: true, data: [] });
    adminRegisterVehicle.mockResolvedValue({ success: true });
});

test('chọn chủ xe: tìm theo tên trên toàn bộ người dùng, không chỉ 100 người đầu', async () => {
    getVehicleHistoryCameras.mockResolvedValue({ success: true, data: [] });
    getUsers.mockImplementation(async ({ search }) => ({
        success: true,
        data: search ? [{ id: 'u-z', fullName: 'Võ Thị Xuân', email: 'xuanvt@uel.edu.vn' }] : [],
    }));
    render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký phương tiện/ }));
    fireEvent.change(await screen.findByPlaceholderText('Gõ tên, email hoặc mã nhân viên...'), { target: { value: 'x' } });
    await waitFor(() => expect(getUsers).toHaveBeenCalledWith(expect.objectContaining({ search: 'x', staffOnly: true })));
    fireEvent.click(await screen.findByRole('option', { name: /Võ Thị Xuân.*xuanvt@uel.edu.vn/ }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tìm người theo tên, email hoặc mã' })).toHaveValue('Võ Thị Xuân');
    fireEvent.change(screen.getByPlaceholderText('VD: 30A-123.45'), { target: { value: '30A12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận Đăng ký' }));
    await waitFor(() => expect(adminRegisterVehicle).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u-z' })));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Tìm người theo tên, email hoặc mã' })).toHaveValue(''));
});

test('chỉ hiện gợi ý sau khi gõ và giữ bộ lọc sinh viên theo lựa chọn', async () => {
    getUsers.mockResolvedValue({ success: true, data: [] });
    render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký phương tiện/ }));
    fireEvent.focus(screen.getByPlaceholderText('Gõ tên, email hoặc mã nhân viên...'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bao gồm sinh viên' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Tìm người theo tên, email hoặc mã' }), { target: { value: 'a' } });
    await screen.findByText('Không tìm thấy ai phù hợp');
    expect(getUsers).toHaveBeenLastCalledWith({ search: 'a', page: 1, limit: 20 });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bao gồm sinh viên' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Tìm người theo tên, email hoặc mã' }), { target: { value: 'a' } });
    await waitFor(() => expect(getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'a', staffOnly: true })));
});

test('hiện lỗi tải thay vì im lặng để danh sách trống', async () => {
    getUsers.mockRejectedValue(new Error('Không có quyền tra cứu người dùng.'));
    render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký phương tiện/ }));
    fireEvent.change(screen.getByPlaceholderText('Gõ tên, email hoặc mã nhân viên...'), { target: { value: 'a' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Không có quyền tra cứu người dùng.');
});


test('xe nhà trường gửi đăng ký không cần chọn nhân viên', async () => {
    getVehicleHistoryCameras.mockResolvedValue({ success: true, data: [] });
    adminRegisterVehicle.mockResolvedValue({ success: true });
    getUsers.mockResolvedValue({ success: true, data: [] });
    render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký phương tiện/ }));
    fireEvent.change(screen.getByLabelText('Chủ sở hữu *'), { target: { value: 'school' } });
    expect(screen.queryByPlaceholderText('Gõ tên, email hoặc mã nhân viên...')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Tên chủ sở hữu')).toHaveValue('Trường Đại học Kinh tế – Luật');
    fireEvent.change(screen.getByPlaceholderText('VD: 30A-123.45'), { target: { value: '30A12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận Đăng ký' }));
    await waitFor(() => expect(adminRegisterVehicle).toHaveBeenCalledWith(expect.objectContaining({
        owner_type: 'school', user_id: undefined, plate_raw: '30A12345',
    })));
});
