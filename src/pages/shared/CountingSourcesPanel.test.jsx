import React from 'react';
import { render, screen } from '@testing-library/react';
import CountingSourcesPanel from './CountingSourcesPanel';
import { getZoneTrafficCountingStatus } from '../../service/campusService';

jest.mock('../../service/campusService', () => ({ getZoneTrafficCountingStatus: jest.fn() }));

const ok = (data) => getZoneTrafficCountingStatus.mockResolvedValue({ success: true, data });

describe('CountingSourcesPanel', () => {
    afterEach(() => jest.resetAllMocks());

    it('liệt kê vạch chưa gắn khu vực', async () => {
        ok({ enabled: true, lastTickAt: '2026-12-19T03:00:00Z', lastError: null, lines: [
            { lineId: 'l1', lineName: 'Cửa A', cameraName: 'CAM-1', mapped: true, zoneName: 'Tầng 1', lastIn: 3, lastOut: 2 },
            { lineId: 'l2', lineName: 'Cửa B', cameraName: 'CAM-X', mapped: false },
        ] });
        render(<CountingSourcesPanel />);
        expect(await screen.findByText(/2 vạch đếm · 1 đã gắn khu vực · 1 chưa gắn/)).toBeInTheDocument();
        expect(screen.getByText(/camera CAM-X/)).toBeInTheDocument();
        expect(screen.getByText(/vào 3, ra 2/)).toBeInTheDocument();
    });

    it('báo chưa có vạch đếm', async () => {
        ok({ enabled: true, lastTickAt: '2026-12-19T03:00:00Z', lastError: null, lines: [] });
        render(<CountingSourcesPanel />);
        expect(await screen.findByText(/HGVision chưa có vạch đếm nào/)).toBeInTheDocument();
    });

    it('báo lỗi quyền đọc từ HGVision', async () => {
        ok({ enabled: true, lastTickAt: '2026-12-19T03:00:00Z', lastError: '403 insufficient_scope', lines: [] });
        render(<CountingSourcesPanel />);
        expect(await screen.findByText(/counting:read/)).toBeInTheDocument();
    });

    it('ẩn khi không có quyền gọi API', async () => {
        getZoneTrafficCountingStatus.mockRejectedValue(new Error('403'));
        const { container } = render(<CountingSourcesPanel />);
        await new Promise((r) => setTimeout(r, 0));
        expect(container).toBeEmptyDOMElement();
    });
});
