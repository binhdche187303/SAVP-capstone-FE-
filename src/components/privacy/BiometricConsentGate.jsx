import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck } from 'lucide-react';
import ConfirmDialog from '../common/ConfirmDialog';
import BiometricConsentTerms from './BiometricConsentTerms';
import {
    CONSENT_CHANGED_EVENT,
    getBiometricConsent,
    grantBiometricConsent,
    withdrawBiometricConsent,
} from '../../service/privacyService';
import { BIOMETRIC_STATUS_EVENT } from '../../service/avatarService';

export const AUTH_SESSION_SAVED_EVENT = 'auth-session-saved';

const mustChangePassword = () => {
    try {
        return JSON.parse(localStorage.getItem('user') || 'null')?.mustChangePassword === true;
    } catch {
        return false;
    }
};

/**
 * ISO F14 — người dùng có dữ liệu khuôn mặt (kể cả do quản trị nhập hộ) mà chưa TỰ đồng ý
 * phiên bản điều khoản hiện hành → hộp thoại bắt buộc chọn: Đồng ý, hoặc Không đồng ý (xoá dữ liệu khuôn mặt).
 */
const BiometricConsentGate = () => {
    const [consent, setConsent] = useState(null);
    const [busy, setBusy] = useState(false);
    const [confirmWithdraw, setConfirmWithdraw] = useState(false);
    const [error, setError] = useState(null);

    const check = useCallback(async () => {
        if (!localStorage.getItem('accessToken') || mustChangePassword()) {
            setConsent(null);
            return;
        }
        try {
            const res = await getBiometricConsent();
            setConsent(res?.data?.confirmationRequired ? res.data : null);
        } catch {
            setConsent(null);
        }
    }, []);

    useEffect(() => {
        check();
        const events = [AUTH_SESSION_SAVED_EVENT, CONSENT_CHANGED_EVENT, BIOMETRIC_STATUS_EVENT];
        events.forEach((e) => window.addEventListener(e, check));
        return () => events.forEach((e) => window.removeEventListener(e, check));
    }, [check]);

    if (!consent || !localStorage.getItem('accessToken')) return null;

    const act = async (fn) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
            setConsent(null);
            window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
        } catch (e) {
            setError(e?.error?.message || e?.message || 'Không lưu được lựa chọn. Vui lòng thử lại.');
            check();
        } finally {
            setBusy(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-midnight-indigo/40 p-4" role="dialog" aria-modal="true" aria-label="Đồng ý xử lý dữ liệu khuôn mặt">
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-sm-2">
                <div className="flex items-center gap-3 border-b border-platinum-tint px-6 py-4">
                    <ShieldCheck className="h-5 w-5 text-action-blue" />
                    <h3 className="font-bold text-midnight-indigo">Đồng ý xử lý dữ liệu khuôn mặt</h3>
                </div>
                <div className="min-h-0 space-y-4 overflow-y-auto px-6 py-5">
                    <p className="text-sm text-midnight-indigo">
                        Tài khoản của bạn đang có dữ liệu khuôn mặt để nhận diện tự động. Vui lòng đọc và cho biết bạn có đồng ý hay không.
                    </p>
                    <BiometricConsentTerms version={consent.termsVersion} />
                    {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                </div>
                <div className="flex flex-col-reverse gap-2 border-t border-platinum-tint px-6 py-4 sm:flex-row sm:justify-end">
                    <button type="button" disabled={busy} onClick={() => setConfirmWithdraw(true)} className="rounded-xl border border-platinum-tint px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60">
                        Không đồng ý, xoá dữ liệu khuôn mặt
                    </button>
                    <button type="button" disabled={busy} onClick={() => act(() => grantBiometricConsent(consent.termsVersion))} className="rounded-xl bg-action-blue px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60">
                        {busy ? 'Đang lưu...' : 'Tôi đồng ý'}
                    </button>
                </div>
            </div>
            <ConfirmDialog
                isOpen={confirmWithdraw}
                message={'Ảnh và đặc trưng khuôn mặt của bạn sẽ bị xoá. Hệ thống sẽ không nhận diện bạn bằng khuôn mặt nữa (ra/vào, điểm danh). Bạn có thể đăng ký lại sau.'}
                confirmLabel="Xoá dữ liệu khuôn mặt"
                onConfirm={() => { setConfirmWithdraw(false); act(withdrawBiometricConsent); }}
                onCancel={() => setConfirmWithdraw(false)}
            />
        </div>,
        document.body,
    );
};

export default BiometricConsentGate;
