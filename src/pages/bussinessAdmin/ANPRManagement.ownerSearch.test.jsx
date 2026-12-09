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

test('chọn chủ xe: tìm theo tên trên toàn bộ người dùng, không chỉ 100 người đầu', async () => {
    getVehicleHistoryCameras.mockResolvedValue({ success: true, data: [] });
    getUsers.mockImplementation(async ({ search }) => ({
        success: true,
        data: search ? [{ id: 'u-z', fullName: 'Võ Thị Xuân', email: 'xuanvt@uel.edu.vn' }] : [],
    }));
    render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký phương tiện/ }));
    fireEvent.change(await screen.findByPlaceholderText('Gõ tên, email hoặc mã nhân viên...'), { target: { value: 'Xuân' } });
    await waitFor(() => expect(getUsers).toHaveBeenCalledWith(expect.objectContaining({ search: 'Xuân', staffOnly: true })));
    expect(await screen.findByRole('option', { name: 'Võ Thị Xuân - xuanvt@uel.edu.vn' })).toBeInTheDocument();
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
