import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BiometricConsentGate from './BiometricConsentGate';
import MyPrivacyCard from './MyPrivacyCard';
import * as svc from '../../service/privacyService';

jest.mock('../../service/privacyService', () => ({
    ...jest.requireActual('../../service/privacyService'),
    getBiometricConsent: jest.fn(),
    grantBiometricConsent: jest.fn(),
    withdrawBiometricConsent: jest.fn(),
    exportMyData: jest.fn(),
    downloadJson: jest.fn(),
}));

const required = { termsVersion: '2026-12-19', hasBiometricData: true, status: 'none', decidedAt: null, confirmationRequired: true };

describe('ISO F14 — đồng ý sinh trắc', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.setItem('accessToken', 'x');
        localStorage.setItem('user', JSON.stringify({ roles: ['EMPLOYEE'] }));
    });

    it('chưa tự xác nhận → hiện hộp bắt buộc; Đồng ý gửi đúng phiên bản', async () => {
        svc.getBiometricConsent.mockResolvedValue({ data: required });
        svc.grantBiometricConsent.mockResolvedValue({ data: {} });
        render(<BiometricConsentGate />);
        fireEvent.click(await screen.findByRole('button', { name: 'Tôi đồng ý' }));
        await waitFor(() => expect(svc.grantBiometricConsent).toHaveBeenCalledWith('2026-12-19'));
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Tôi đồng ý' })).toBeNull());
    });

    it('Không đồng ý → hỏi lại rồi rút đồng ý', async () => {
        svc.getBiometricConsent.mockResolvedValue({ data: required });
        svc.withdrawBiometricConsent.mockResolvedValue({ data: {} });
        render(<BiometricConsentGate />);
        fireEvent.click(await screen.findByRole('button', { name: 'Không đồng ý, xoá dữ liệu khuôn mặt' }));
        fireEvent.click(screen.getByRole('button', { name: 'Xoá dữ liệu khuôn mặt' }));
        await waitFor(() => expect(svc.withdrawBiometricConsent).toHaveBeenCalled());
    });

    it('đã đồng ý / không có dữ liệu → không hiện', async () => {
        svc.getBiometricConsent.mockResolvedValue({ data: { ...required, confirmationRequired: false } });
        render(<BiometricConsentGate />);
        await waitFor(() => expect(svc.getBiometricConsent).toHaveBeenCalled());
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('Hồ sơ: hiện trạng thái, tải dữ liệu của tôi', async () => {
        svc.getBiometricConsent.mockResolvedValue({ data: { ...required, status: 'granted', confirmationRequired: false, decidedAt: '2026-12-19T03:00:00Z' } });
        svc.exportMyData.mockResolvedValue({ data: { profile: { email: 'a@b' } } });
        render(<MyPrivacyCard />);
        await waitFor(() => expect(screen.getByTestId('consent-status')).toHaveTextContent('Đã đồng ý lúc'));
        fireEvent.click(screen.getByRole('button', { name: /Tải dữ liệu của tôi/ }));
        await waitFor(() => expect(svc.downloadJson).toHaveBeenCalledWith({ profile: { email: 'a@b' } }, expect.stringMatching(/^du-lieu-ca-nhan-/)));
        expect(screen.getByRole('button', { name: 'Rút lại đồng ý và xoá dữ liệu khuôn mặt' })).toBeInTheDocument();
    });
});
