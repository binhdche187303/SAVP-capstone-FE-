import { get, post } from '../utils/request';

/** ISO F14 — đồng ý xử lý dữ liệu khuôn mặt do chính người dùng xác nhận. */
export const getBiometricConsent = async () => get('/me/biometric-consent', { skipToast: true });
export const grantBiometricConsent = async (termsVersion) => post('/me/biometric-consent', { termsVersion });
/** Rút lại đồng ý → BE xoá ảnh/hồ sơ khuôn mặt và gỡ khỏi thiết bị nhận diện. */
export const withdrawBiometricConsent = async () => post('/me/biometric-consent/withdraw', {});
/** Dữ liệu cá nhân của tôi (JSON). */
export const exportMyData = async () => get('/me/data-export');

export const CONSENT_CHANGED_EVENT = 'biometric-consent-changed';

export const downloadJson = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
