import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import GuestJoin from './GuestJoin';
import { getGuestInvite } from '../../service/guestService';

jest.mock('../../service/guestService', () => ({
    getGuestInvite: jest.fn(), sendGuestOtp: jest.fn(), verifyGuestOtp: jest.fn(), getGuestMeeting: jest.fn(), clearGuestSession: jest.fn(),
}));

test('link mời hỏng: báo đúng lý do máy chủ trả về, ngay trong trang', async () => {
    getGuestInvite.mockRejectedValue({ message: 'Link mời không hợp lệ.', error: { code: 'BAD_REQUEST' } });
    render(<MemoryRouter initialEntries={['/guest/join/abc']}><Routes><Route path="/guest/join/:token" element={<GuestJoin />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Link mời không hợp lệ.');
    expect(screen.getByRole('img', { name: 'Logo UEL' })).toBeInTheDocument();
});
