import { useCallback, useEffect, useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import ConfirmDialog from '../common/ConfirmDialog';
import SimpleModal from '../common/SimpleModal';
import BiometricConsentTerms from './BiometricConsentTerms';
import {
    CONSENT_CHANGED_EVENT,
    downloadJson,
    exportMyData,
    getBiometricConsent,
    withdrawBiometricConsent,
} from '../../service/privacyService';
import { BIOMETRIC_STATUS_EVENT } from '../../service/avatarService';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN') : '');

/** ISO F14 — trang Hồ sơ cá nhân: trạng thái đồng ý, rút lại đồng ý, tải dữ liệu cá nhân. */
const MyPrivacyCard = () => {
    const [consent, setConsent] = useState(null);
    const [busy, setBusy] = useState(null);
    const [message, setMessage] = useState(null);
    const [confirmWithdraw, setConfirmWithdraw] = useState(false);
    const [showTerms, setShowTerms] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await getBiometricConsent();
            setConsent(res?.data || null);
        } catch {
            setConsent(null);
        }
    }, []);

    useEffect(() => {
        load();
        window.addEventListener(CONSENT_CHANGED_EVENT, load);
        window.addEventListener(BIOMETRIC_STATUS_EVENT, load);
        return () => {
            window.removeEventListener(CONSENT_CHANGED_EVENT, load);
            window.removeEventListener(BIOMETRIC_STATUS_EVENT, load);
        };
    }, [load]);

    const onExport = async () => {
        setBusy('export');
        setMessage(null);
        try {
            const res = await exportMyData();
            downloadJson(res?.data ?? res, `du-lieu-ca-nhan-${new Date().toISOString().slice(0, 10)}.json`);
        } catch {
            setMessage({ type: 'error', text: 'Không tải được dữ liệu. Vui lòng thử lại.' });
        } finally {
            setBusy(null);
        }
    };

    const onWithdraw = async () => {
        setConfirmWithdraw(false);
        setBusy('withdraw');
        setMessage(null);
        try {
            await withdrawBiometricConsent();
            setMessage({ type: 'success', text: 'Đã rút lại đồng ý và xoá dữ liệu khuôn mặt.' });
            window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
            window.dispatchEvent(new Event(BIOMETRIC_STATUS_EVENT));
        } catch {
            setMessage({ type: 'error', text: 'Không rút lại được. Vui lòng thử lại.' });
        } finally {
            setBusy(null);
        }
    };

    let statusText = 'Chưa có dữ liệu khuôn mặt';
    if (consent?.hasBiometricData) {
        statusText = consent.status === 'granted' && !consent.confirmationRequired
            ? `Đã đồng ý lúc ${fmt(consent.decidedAt)}`
            : 'Chưa xác nhận đồng ý';
    } else if (consent?.status === 'withdrawn') {
        statusText = `Đã rút lại đồng ý lúc ${fmt(consent.decidedAt)}`;
    }

    return (
        <div className="bg-white p-6 rounded-2xl border border-platinum-tint shadow-sm-2">
            <div className="border-b border-platinum-tint/60 pb-4 mb-4 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-action-blue" />
                <h2 className="text-base font-bold text-midnight-indigo">Dữ liệu cá nhân của tôi</h2>
            </div>
            <div className="space-y-4">
                <div>
                    <span className="block text-xs font-bold text-slate-blue uppercase">Đồng ý xử lý dữ liệu khuôn mặt</span>
                    <span data-testid="consent-status" className="text-sm font-semibold text-midnight-indigo mt-1 block">{statusText}</span>
                    <button type="button" onClick={() => setShowTerms(true)} className="mt-1 text-xs font-semibold text-action-blue hover:underline">Xem điều khoản</button>
                </div>
                {message && (
                    <p className={`rounded-lg px-3 py-2 text-sm ${message.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>{message.text}</p>
                )}
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={onExport} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-xl border border-platinum-tint px-4 py-2 text-sm font-semibold text-midnight-indigo hover:bg-cloud-mist disabled:opacity-60">
                        <Download className="w-4 h-4" />
                        {busy === 'export' ? 'Đang chuẩn bị...' : 'Tải dữ liệu của tôi'}
                    </button>
                    {consent?.hasBiometricData && (
                        <button type="button" onClick={() => setConfirmWithdraw(true)} disabled={!!busy} className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60">
                            {busy === 'withdraw' ? 'Đang xoá...' : 'Rút lại đồng ý và xoá dữ liệu khuôn mặt'}
                        </button>
                    )}
                </div>
            </div>
            <ConfirmDialog
                isOpen={confirmWithdraw}
                message={'Ảnh và đặc trưng khuôn mặt của bạn sẽ bị xoá. Hệ thống sẽ không nhận diện bạn bằng khuôn mặt nữa (ra/vào, điểm danh). Bạn có thể đăng ký lại sau.'}
                confirmLabel="Xoá dữ liệu khuôn mặt"
                onConfirm={onWithdraw}
                onCancel={() => setConfirmWithdraw(false)}
            />
            <SimpleModal isOpen={showTerms} title="Điều khoản xử lý dữ liệu khuôn mặt" onClose={() => setShowTerms(false)}>
                <BiometricConsentTerms version={consent?.termsVersion} />
            </SimpleModal>
        </div>
    );
};

export default MyPrivacyCard;
