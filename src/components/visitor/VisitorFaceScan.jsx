import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { RotateCcw, ScanFace } from 'lucide-react';
import { POSE_KEYS } from '../biometric/faceScan/config';
import SimpleModal from '../common/SimpleModal';
import { readFaceImage } from './FaceCapture';
import { btnGhost, btnPrimary } from '../common/uiClasses';

const FaceEnrollmentPanel = lazy(() => import('../biometric/FaceEnrollmentPanel'));
const VISITOR_CONSENT = {
    purpose: 'Hệ thống nhận diện thông minh - VISMA IVA thu thập bộ ảnh khuôn mặt của khách để đăng ký FaceID, xác thực và kiểm soát ra vào trong thời gian chuyến thăm đã được phê duyệt.',
    storage: 'Ảnh được lưu trong hồ sơ sinh trắc của khách. Thời gian lưu giữ và việc xóa ảnh áp dụng theo chính sách quản lý khách của nhà trường.',
    revoke: 'Bạn có thể liên hệ bộ phận tiếp đón hoặc quản trị hệ thống để yêu cầu hỗ trợ và rút lại sự đồng thuận về dữ liệu khuôn mặt.',
};

export default function VisitorFaceScan({ value, onChange }) {
    const [open, setOpen] = useState(false);
    const mounted = useRef(true);
    const attempt = useRef(0);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; attempt.current += 1; };
    }, []);
    const close = () => { attempt.current += 1; setOpen(false); };
    useEffect(() => {
        if (!open) return undefined;
        const focused = document.activeElement;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        // aria-label đổi sang tiếng Anh khi chọn EN (domTranslator) → tìm theo cả hai nhãn.
        const dialog = document.querySelector('[role="dialog"][aria-label="Đăng ký FaceID cho khách"], [role="dialog"][aria-label="Register visitor FaceID"]');
        dialog?.setAttribute('tabindex', '-1');
        dialog?.focus();
        const keydown = event => {
            if (event.key === 'Escape') { event.preventDefault(); close(); }
            if (event.key !== 'Tab') return;
            const controls = dialog?.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex="0"]');
            if (!controls?.length) return;
            const first = controls[0], last = controls[controls.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        };
        document.addEventListener('keydown', keydown);
        return () => {
            document.body.style.overflow = overflow;
            document.removeEventListener('keydown', keydown);
            focused?.focus?.();
        };
        // close only uses refs and a stable state setter.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);
    const complete = async (captures, consent) => {
        const current = attempt.current;
        if (!consent || captures.length !== POSE_KEYS.length
            || !POSE_KEYS.every(pose => captures.find(capture => capture.pose === pose)?.blob)) {
            throw new Error('Vui lòng quét đủ 5 góc khuôn mặt');
        }
        const samples = await Promise.all(POSE_KEYS.map(async pose => ({
            pose, photo: await readFaceImage(captures.find(capture => capture.pose === pose).blob),
        })));
        if (mounted.current && current === attempt.current) {
            onChange(samples[0].photo, samples, true);
            close();
        }
    };

    return (
        <div className="min-w-0 space-y-3">
            {value && <img src={value} alt="Ảnh khuôn mặt đã chụp" className="mx-auto h-48 w-36 rounded-2xl border border-platinum-tint object-cover" />}
            <div className="flex justify-center">
                <button type="button" className={value ? btnGhost : btnPrimary} onClick={() => setOpen(true)}>
                    {value ? <RotateCcw className="h-4 w-4" /> : <ScanFace className="h-4 w-4" />}
                    {value ? 'Quét lại' : 'Bắt đầu quét khuôn mặt'}
                </button>
            </div>
            {open && (
                <SimpleModal isOpen={open} onClose={close} title="Đăng ký FaceID cho khách" showHeader={false} size="lg">
                    <Suspense fallback={<p role="status" className="text-center text-sm">Đang tải đăng ký khuôn mặt…</p>}>
                        <FaceEnrollmentPanel
                            onCapture={complete}
                            onCancel={close}
                            cancelLabel="Quay lại đăng ký"
                            onScanStart={() => { attempt.current += 1; onChange(null, [], false); }}
                            consentCopy={VISITOR_CONSENT}
                            phoneInstructions="Quét mã để mở trang đăng nhập UEL và đăng ký FaceID bằng tài khoản của bạn trên điện thoại. Ảnh quét trên điện thoại không tự chuyển về form đăng ký khách trên máy tính."
                            scanSize={250}
                        />
                    </Suspense>
                </SimpleModal>
            )}
        </div>
    );
}
