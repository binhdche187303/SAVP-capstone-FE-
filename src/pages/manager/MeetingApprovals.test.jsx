import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MeetingApprovals from './MeetingApprovals';
import { getPendingMeetingRequests, approveMeetingRequest, rejectMeetingRequest } from '../../service/managerServices';

jest.mock('../../service/managerServices', () => ({
    getPendingMeetingRequests: jest.fn(), approveMeetingRequest: jest.fn(), rejectMeetingRequest: jest.fn(),
}));
jest.mock('../../utils/socket', () => ({ subscribeToMeetingRequestUpdates: () => () => {} }));

test('status cards show API totals, filter requests and reset pagination', async () => {
    const totals = { pending: 23, approved: 31, rejected: 7, expired: 2, all: 63 };
    getPendingMeetingRequests.mockImplementation(async ({ approvalStatus, page, limit }) => ({
        success: true,
        data: [{
            id: `${approvalStatus}-${page}`, requestCode: `${approvalStatus}-${page}`,
            approvalStatus: approvalStatus === 'all' ? 'pending' : approvalStatus,
            requestedStartTime: '2026-11-18T01:00:00Z', requestedEndTime: '2026-11-18T02:00:00Z',
            meeting: { title: 'Cuộc họp kiểm tra' }, requestedBy: { fullName: 'Nguyễn Văn An' },
        }],
        meta: { total: totals[approvalStatus], totalPages: Math.ceil(totals[approvalStatus] / limit) },
    }));
    render(<MemoryRouter initialEntries={['/manager/meeting-approvals']}><MeetingApprovals /></MemoryRouter>);

    const pending = screen.getByRole('button', { name: /^Chờ phê duyệt/ });
    await waitFor(() => expect(within(pending).getByText('23')).toBeInTheDocument());
    expect(pending).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Dạng thẻ' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Grid' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sau', exact: true }));
    await waitFor(() => expect(getPendingMeetingRequests).toHaveBeenCalledWith(expect.objectContaining({ approvalStatus: 'pending', page: 2, limit: 10 })));
    const approved = screen.getByRole('button', { name: /^Đã phê duyệt/ });
    fireEvent.click(approved);
    await waitFor(() => expect(getPendingMeetingRequests).toHaveBeenLastCalledWith(expect.objectContaining({ approvalStatus: 'approved', page: 1, limit: 10 })));
    expect(approved).toHaveAttribute('aria-pressed', 'true');
    expect(within(approved).getByText('31')).toBeInTheDocument();
    expect(pending).toHaveAttribute('aria-pressed', 'false');
    expect(approveMeetingRequest).not.toHaveBeenCalled();
    expect(rejectMeetingRequest).not.toHaveBeenCalled();
});

test('chọn nhiều yêu cầu: duyệt hàng loạt bỏ qua yêu cầu trùng lịch, từ chối cần lý do chung', async () => {
    const base = { approvalStatus: 'pending', requestedStartTime: '2026-11-18T01:00:00Z', requestedEndTime: '2026-11-18T02:00:00Z', requestedBy: { fullName: 'A' } };
    getPendingMeetingRequests.mockResolvedValue({
        success: true,
        data: [
            { ...base, id: 'q1', requestCode: 'REQ-1', meeting: { title: 'Họp 1' } },
            { ...base, id: 'q2', requestCode: 'REQ-2', meeting: { title: 'Họp 2' }, conflictDetails: [{ meetingId: 'x' }] },
        ],
        meta: { total: 2, totalPages: 1 },
    });
    approveMeetingRequest.mockResolvedValue({ success: true });
    rejectMeetingRequest.mockResolvedValue({ success: true });
    render(<MemoryRouter initialEntries={['/manager/meeting-approvals']}><MeetingApprovals /></MemoryRouter>);
    fireEvent.click(await screen.findByLabelText('Chọn yêu cầu REQ-1'));
    fireEvent.click(screen.getByLabelText('Chọn yêu cầu REQ-2'));
    expect(screen.getByText('Đã chọn 2 yêu cầu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Phê duyệt \(1\)/ }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Phê duyệt 1 yêu cầu' })).getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() => expect(approveMeetingRequest).toHaveBeenCalledTimes(1));
    expect(approveMeetingRequest).toHaveBeenCalledWith('q1', '');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Phê duyệt 1 yêu cầu' })).not.toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Chọn yêu cầu REQ-2'));
    fireEvent.click(screen.getByRole('button', { name: /Từ chối \(/ }));
    const dialog = screen.getByRole('dialog', { name: /Từ chối \d+ yêu cầu/ });
    const confirm = within(dialog).getByRole('button', { name: 'Xác nhận' });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Phòng bận' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(rejectMeetingRequest).toHaveBeenCalledWith('q2', 'Phòng bận'));
});
