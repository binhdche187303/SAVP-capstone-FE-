import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { REPORT_DEFINITIONS } from '../../../config/reportDefinitions';
import { getReportLookups, getReportPreview } from '../../../service/reportCenterService';
import ReportViewer from './ReportViewer';

jest.mock('../../../service/reportCenterService', () => ({
    ...jest.requireActual('../../../service/reportCenterService'),
    getReportPreview: jest.fn(),
    getReportLookups: jest.fn(),
}));
jest.mock('recharts', () => ({ ...jest.requireActual('recharts'), ResponsiveContainer: () => null }));

const NOTE = 'Có 1.985 buổi đã diễn ra nhưng cả lớp chưa có lượt điểm danh nào; các buổi này không tính vào số liệu.';
const open = async (notes) => {
    getReportLookups.mockResolvedValue({ success: true, data: {} });
    getReportPreview.mockResolvedValue({
        success: true,
        data: { kpis: REPORT_DEFINITIONS['student-attendance'].kpis.map((k) => ({ key: k.key, value: 0 })), charts: [], rows: [], total: 0, notes },
    });
    render(<MemoryRouter initialEntries={['/business-admin/reports/student-attendance']}><Routes><Route path="/business-admin/reports/:type" element={<ReportViewer />} /></Routes></MemoryRouter>);
    await screen.findByText('Lượt vắng');
};

test('hiện cách tính ngay dưới các con số, để 0% không bị hiểu nhầm', async () => {
    await open([NOTE]);
    expect(within(screen.getByRole('list', { name: 'Cách tính số liệu' })).getByText(NOTE)).toBeInTheDocument();
});

test('báo cáo không có ghi chú thì không hiện khung trống', async () => {
    await open([]);
    expect(screen.queryByRole('list', { name: 'Cách tính số liệu' })).not.toBeInTheDocument();
});
