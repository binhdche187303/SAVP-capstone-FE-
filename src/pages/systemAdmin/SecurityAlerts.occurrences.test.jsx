import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SecurityAlerts from './SecurityAlerts';
import { getSecurityAlerts, getSecurityAlertSightings } from '../../service/securityAlertService';
import { getZones } from '../../service/zoneServices';

jest.mock('../../service/securityAlertService', () => ({
    getSecurityAlerts: jest.fn(), getSecurityAlertSightings: jest.fn(), acknowledgeSecurityAlert: jest.fn(),
    resolveSecurityAlert: jest.fn(), bulkAcknowledgeSecurityAlerts: jest.fn(),
}));
jest.mock('../../service/zoneServices', () => ({ getZones: jest.fn() }));
jest.mock('../../service/sysAdminServices', () => ({ getUserById: jest.fn() }));
jest.mock('../../utils/socket', () => ({ subscribeToSecurityAlerts: () => () => {} }));
jest.mock('../../components/common/ThumbnailImage', () => ({ eventId }) => <i data-testid="thumb">{eventId}</i>);
jest.mock('../../components/security/EventSnapshotModal', () => () => null);
jest.mock('../../components/anpr/EventPlaybackModal', () => () => null);

const alert = {
    id: 'a1', alert_type: 'unknown_vehicle', severity: 'medium', status: 'new', zone_id: 'z',
    triggered_at: '2026-12-17T01:00:00Z', last_seen_at: '2026-12-18T09:00:00Z', updated_at: '2026-12-18T09:00:00Z',
    source_event_id: 'dau', occurrence_count: 5,
    payload_json: { plateNumber: '59P1', occurrences: [
        { sourceEventId: 'hai', occurredAt: '2026-12-17T05:00:00Z' },
        { sourceEventId: 'ba', occurredAt: '2026-12-18T09:00:00Z' },
    ] },
};

beforeEach(() => {
    getSecurityAlerts.mockResolvedValue({ success: true, data: [alert], meta: { total: 1, page: 1, limit: 10, totalPages: 1 } });
    getZones.mockResolvedValue({ success: true, data: [{ id: 'z', zone_name: 'Cổng 3' }] });
});

const openDialog = async () => {
    render(<MemoryRouter initialEntries={['/system-admin/security-alerts']}><SecurityAlerts /></MemoryRouter>);
    fireEvent.click((await screen.findAllByRole('button', { name: /5 lần/ }))[0]);
    return screen.getByText('Các lượt xe xuất hiện').closest('.max-w-2xl');
};

test('xe: hiện đủ mọi lượt lấy từ sự kiện camera, số lượt khớp số ảnh', async () => {
    getSecurityAlertSightings.mockResolvedValue({ success: true, data: ['dau', 'hai', 'x', 'y', 'ba'].map((sourceEventId, i) => ({ sourceEventId, occurredAt: `2026-12-17T0${i + 1}:00:00Z` })) });
    const dialog = await openDialog();
    await waitFor(() => expect(within(dialog).getAllByTestId('thumb')).toHaveLength(5));
    expect(getSecurityAlertSightings).toHaveBeenCalledWith('a1');
    expect(dialog).toHaveTextContent('Tổng: 5 lượt');
    expect(within(dialog).queryByText(/chỉ được đếm/)).not.toBeInTheDocument();
});

test('không tải được các lượt: hiện phần đã lưu, có cả lượt đầu tiên, và nói rõ số còn thiếu', async () => {
    getSecurityAlertSightings.mockRejectedValue(new Error('mất mạng'));
    const dialog = await openDialog();
    expect(within(dialog).getAllByTestId('thumb').map((n) => n.textContent)).toEqual(['dau', 'hai', 'ba']);
    expect(dialog).toHaveTextContent('Tổng: 5 lượt');
    expect(await within(dialog).findByText('Còn 2 lượt chỉ được đếm, không còn lưu ảnh và giờ.')).toBeInTheDocument();
});
