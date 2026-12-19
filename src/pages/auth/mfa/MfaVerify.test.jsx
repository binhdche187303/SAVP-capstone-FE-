import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import MfaVerify from './MfaVerify';
import { verifyMfa } from '../../../service/authService';

jest.mock('qrcode.react', () => ({ QRCodeSVG: ({ value }) => <svg data-testid="mfa-qr" data-url={value} /> }));
jest.mock('../../../service/authService', () => ({ verifyMfa: jest.fn() }));
jest.mock('../../../components/auth/AuthLayout', () => ({ children }) => <div>{children}</div>);

const renderAt = () => render(
    <MemoryRouter initialEntries={['/login/mfa']}>
        <Routes>
            <Route path="/login/mfa" element={<MfaVerify />} />
            <Route path="/system-admin" element={<div>ADMIN HOME</div>} />
            <Route path="/login" element={<div>LOGIN PAGE</div>} />
        </Routes>
    </MemoryRouter>,
);
const stash = (extra = {}) => sessionStorage.setItem('mfaChallenge', JSON.stringify({ mfaToken: 't1', setup: null, expiresAt: Date.now() + 60000, ...extra }));

describe('MfaVerify (ISO F15)', () => {
    beforeEach(() => { sessionStorage.clear(); localStorage.clear(); jest.clearAllMocks(); });

    it('lần đầu: hiện QR + mã nhập tay', () => {
        stash({ setup: { secret: 'ABCDEFGHIJKL', otpauthUrl: 'otpauth://totp/x' } });
        renderAt();
        expect(screen.getByTestId('mfa-qr')).toHaveAttribute('data-url', 'otpauth://totp/x');
        expect(screen.getByTestId('mfa-secret')).toHaveTextContent('ABCD EFGH IJKL');
    });

    it('mã đúng → lưu phiên, vào trang quản trị', async () => {
        stash();
        verifyMfa.mockResolvedValue({ success: true, data: { accessToken: 'a', refreshToken: 'r', user: { roles: ['SYSTEM_ADMIN'] } } });
        renderAt();
        fireEvent.change(screen.getByLabelText('Mã xác thực'), { target: { value: '123 456' } });
        fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
        await waitFor(() => expect(screen.getByText('ADMIN HOME')).toBeInTheDocument());
        expect(verifyMfa).toHaveBeenCalledWith('t1', '123456');
        expect(sessionStorage.getItem('mfaChallenge')).toBeNull();
    });

    it('sai mã → báo số lần còn lại', async () => {
        stash();
        verifyMfa.mockRejectedValue({ error: { code: 'AUTH_MFA_CODE_INVALID', details: { remainingAttempts: 3 } } });
        renderAt();
        fireEvent.change(screen.getByLabelText('Mã xác thực'), { target: { value: '000000' } });
        fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
        expect(await screen.findByText('Mã xác thực không đúng. Còn 3 lần thử.')).toBeInTheDocument();
    });

    it('không có phiên → yêu cầu đăng nhập lại', () => {
        renderAt();
        expect(screen.getByText('Quay lại trang đăng nhập')).toBeInTheDocument();
    });
});
