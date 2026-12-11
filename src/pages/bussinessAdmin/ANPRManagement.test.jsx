import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ANPRManagement from './ANPRManagement';
import { getAdminVehicleHistory, getVehicleHistoryCameras } from '../../service/anprService';
import { getZones } from '../../service/sysAdminServices';

jest.mock('../../components/anpr/CameraMapModal', () => () => null);
jest.mock('../../service/sysAdminServices', () => ({ getZones: jest.fn() }));
jest.mock('../../service/anprService', () => ({
    getAdminVehicleHistory: jest.fn(), getVehicleHistoryCameras: jest.fn(),
    getUnknownVehicles: jest.fn(), mockAnprVehicleEvent: jest.fn(), setupMockAnprCamera: jest.fn(),
}));

beforeEach(() => {
    jest.clearAllMocks();
    getVehicleHistoryCameras.mockResolvedValue({ success: true, data: [] });
    getZones.mockResolvedValue({ success: true, data: [], meta: { totalPages: 1 } });
    getAdminVehicleHistory.mockImplementation(async ({ matchState, q }) => ({
        success: true, data: [],
        meta: { total: q ? (matchState === 'matched' ? 3 : matchState === 'unmatched' ? 1 : 4) : (matchState === 'matched' ? 20 : matchState === 'unmatched' ? 5 : 25) },
    }));
});

test('admin cards show totals across pages, apply filters and reset to page 1', async () => {
    render(<MemoryRouter initialEntries={['/system-admin/anpr']}><ANPRManagement /></MemoryRouter>);
    const all = screen.getByRole('button', { name: 'Tất cả lượt xe' });
    const matched = screen.getByRole('button', { name: 'Khớp dữ liệu' });
    const unknown = screen.getByRole('button', { name: 'Biển lạ', exact: true });
    await within(all).findByText('25', { exact: true });
    expect(matched).toHaveTextContent('20');
    expect(unknown).toHaveTextContent('5');
    expect(all).toHaveAttribute('data-tone', 'blue');
    expect(matched).toHaveAttribute('data-tone', 'success');
    expect(unknown).toHaveAttribute('data-tone', 'danger');
    fireEvent.click(screen.getByRole('button', { name: '2', exact: true }));
    await waitFor(() => expect(getAdminVehicleHistory).toHaveBeenCalledWith(expect.objectContaining({ page: 2, limit: 10 })));
    fireEvent.click(matched);
    await waitFor(() => expect(getAdminVehicleHistory).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 10, matchState: 'matched' })));
    expect(matched).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveTextContent('25');
    fireEvent.click(unknown);
    await waitFor(() => expect(getAdminVehicleHistory).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 10, matchState: 'unmatched' })));
    fireEvent.click(unknown);
    expect(all).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByPlaceholderText('Tìm theo biển số hoặc tên chủ xe'), { target: { value: '51A' } });
    await within(all).findByText('4', { exact: true });
    expect(matched).toHaveTextContent('3');
    expect(unknown).toHaveTextContent('1');
    expect(screen.queryByRole('button', { name: /Đăng ký phương tiện/ })).not.toBeInTheDocument();
});
