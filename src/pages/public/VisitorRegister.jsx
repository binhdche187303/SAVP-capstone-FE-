import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2 } from 'lucide-react';
import { getPublicPurposes, getPublicHost, createPublicRegistration, requestReturningVisitorVerification, verifyReturningVisitor } from '../../service/visitorService';
import PublicShell from '../../components/visitor/PublicShell';
import FaceCapture from '../../components/visitor/FaceCapture';
import HostPicker from '../../components/visitor/HostPicker';
import VisitQr from '../../components/visitor/VisitQr';
import VisitStatusBadge from '../../components/visitor/VisitStatusBadge';
import { Field, defaultSchedule, emptyVisitor, CONSENT_TEXT } from '../../components/visitor/formKit';
import { fmtTimeRange, fromLocalInput } from '../../components/visitor/visitLabels';
import { cardCls, inputCls, btnPrimary, btnGhost } from '../../components/common/uiClasses';
import { STEP_FIELDS, validateVisitorFields } from '../../components/visitor/visitorValidation';

// S1 (2.10): khách tự đăng ký trực tuyến, 4 bước. Không cần đăng nhập.
const STEPS = ['Thông tin khách', 'Chuyến thăm', 'Ảnh khuôn mặt', 'Xác nhận'];
// Bước 1–2 (ô nhập liệu): lỗi riêng dưới từng ô — xem visitorValidation.js.
// Bước ảnh khuôn mặt: không có ô nhập, giữ một thông báo chung.
const validateFaceStep = ({ visitor, consent }) => {
    if (!visitor.photo && !visitor.reuseFaceProfile) return 'Vui lòng chụp hoặc tải ảnh khuôn mặt';
    if (!consent) return 'Cần đồng ý xử lý dữ liệu sinh trắc để tiếp tục';
    return null;
};

/** Khóa lỗi → id ô nhập (để focus ô sai đầu tiên và nối aria-describedby). */
const FIELD_IDS = {
    fullName: 'vr-name', phone: 'vr-phone', email: 'vr-email', idNumber: 'vr-id', organization: 'vr-org',
    host: 'vr-host', purpose: 'vr-purpose', scheduledFrom: 'vr-from', scheduledTo: 'vr-to', plateNumber: 'vr-plate',
};

const initialForm = () => ({ visitor: emptyVisitor(), host: null, purpose: '', companions: 0, schedule: defaultSchedule(), consent: false });

const SummaryRow = ({ label, children }) => (
    <div className="flex justify-between gap-4 py-2 border-b border-pale-gray last:border-0 text-xs">
        <span className="text-slate-blue">{label}</span>
        <span className="font-semibold text-midnight-indigo text-right">{children}</span>
    </div>
);

const ReturningVisitorPanel = ({ onBackToNew, onVerified }) => {
    const [contact, setContact] = useState('');
    const [code, setCode] = useState('');
    const [request, setRequest] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);

    const sendVerification = async (event) => {
        event.preventDefault();
        setLoading(true);
        setError(null);
        const res = await requestReturningVisitorVerification({ contact: contact.trim() });
        if (res?.success) setRequest(res.data);
        else setError(res?.message || 'Không gửi được yêu cầu xác thực');
        setLoading(false);
    };

    const verify = async (event) => {
        event.preventDefault();
        setLoading(true);
        setError(null);
        const res = await verifyReturningVisitor({ verificationId: request.verificationId, code: code.trim() });
        if (res?.success) onVerified(res.data.visitor);
        else setError(res?.message || 'Xác thực không thành công');
        setLoading(false);
    };

    return (
        <div className={`${cardCls} p-6 space-y-5`}>
            <div>
                <p className="text-lg font-bold text-midnight-indigo">Khách đã đăng ký</p>
                <p className="text-xs text-slate-blue mt-1">Nhập số điện thoại hoặc email đã dùng trước đây để nhận mã xác thực qua Zalo OA.</p>
            </div>

            {!request ? (
                <form onSubmit={sendVerification} className="space-y-4">
                    <Field label="Số điện thoại hoặc email" htmlFor="returning-contact" required>
                        <input
                            id="returning-contact"
                            className={`${inputCls} w-full`}
                            value={contact}
                            onChange={(event) => setContact(event.target.value)}
                            placeholder="09xxxxxxxx hoặc email đã đăng ký"
                            autoComplete="email tel"
                        />
                    </Field>
                    <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800">
                        Hệ thống sẽ gửi yêu cầu xác thực qua Zalo OA. Bạn chỉ được tiếp tục đăng ký sau khi xác thực thành công.
                    </div>
                    {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
                    <div className="flex justify-between gap-3">
                        <button type="button" className={btnGhost} onClick={onBackToNew}>Đăng ký lần đầu</button>
                        <button type="submit" className={btnPrimary} disabled={loading || !contact.trim()}>
                            {loading ? 'Đang kiểm tra...' : 'Gửi xác thực qua Zalo OA'}
                        </button>
                    </div>
                </form>
            ) : (
                <form onSubmit={verify} className="space-y-4">
                    <div className="rounded-xl border border-green-100 bg-green-50 px-4 py-3 text-xs text-green-800">
                        Mã xác thực đã được gửi qua Zalo OA đến <strong>{request.maskedContact}</strong>.
                    </div>
                    <Field label="Mã xác thực Zalo OA" htmlFor="returning-code" required>
                        <input
                            id="returning-code"
                            className={`${inputCls} w-full font-sans tracking-normal`}
                            value={code}
                            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="Nhập 6 chữ số"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                        />
                    </Field>
                    {request.demoCode && <p className="text-[11px] text-slate-blue">Mã mô phỏng để kiểm thử: <strong>{request.demoCode}</strong></p>}
                    {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
                    <div className="flex justify-between gap-3">
                        <button type="button" className={btnGhost} onClick={() => { setRequest(null); setCode(''); setError(null); }}>Đổi thông tin</button>
                        <button type="submit" className={btnPrimary} disabled={loading || code.length !== 6}>
                            {loading ? 'Đang xác thực...' : 'Xác thực và tiếp tục'}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
};

const VisitorRegister = () => {
    const [purposes, setPurposes] = useState([]);
    const [step, setStep] = useState(0);
    const [form, setForm] = useState(initialForm);
    const [error, setError] = useState(null);
    // Ô đã rời khỏi (hoặc đã bấm Tiếp tục) mới hiện lỗi — không báo khi khách chưa kịp gõ.
    const [touched, setTouched] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [created, setCreated] = useState(null);
    const [registrationMode, setRegistrationMode] = useState('new');
    const [returningVerified, setReturningVerified] = useState(false);
    const [searchParams] = useSearchParams();
    const invitedHostId = searchParams.get('host');

    useEffect(() => {
        getPublicPurposes().then((res) => { if (res?.success) setPurposes(res.data.purposes); });
    }, []);

    // Link mời của người được gặp: chọn sẵn người cần gặp, khách vẫn đổi được.
    useEffect(() => {
        if (!invitedHostId) return;
        getPublicHost(invitedHostId).then((res) => {
            if (res?.success) setForm((prev) => (prev.host ? prev : { ...prev, host: res.data }));
        });
    }, [invitedHostId]);

    const patch = (changes) => setForm((prev) => ({ ...prev, ...changes }));
    const setV = (changes) => setForm((prev) => ({ ...prev, visitor: { ...prev.visitor, ...changes } }));
    const full = `${inputCls} w-full`;

    const fieldErrors = useMemo(() => validateVisitorFields(step, form), [step, form]);
    const touch = (key) => setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    const errorOf = (key) => (touched[key] ? fieldErrors[key] : undefined);
    // Thuộc tính chung cho ô nhập: hiện lỗi khi rời ô, viền đỏ + aria khi đang lỗi.
    const fieldProps = (key) => {
        const message = errorOf(key);
        return {
            id: FIELD_IDS[key],
            onBlur: () => touch(key),
            'aria-invalid': message ? 'true' : 'false',
            'aria-describedby': message ? `${FIELD_IDS[key]}-error` : undefined,
            className: message ? `${full} !border-red-500` : full,
        };
    };

    const goNext = () => {
        const fields = STEP_FIELDS[step];
        if (fields) {
            const errors = validateVisitorFields(step, form);
            const firstInvalid = fields.find((key) => errors[key]);
            setError(null);
            if (firstInvalid) {
                setTouched((prev) => ({ ...prev, ...Object.fromEntries(fields.map((key) => [key, true])) }));
                document.getElementById(FIELD_IDS[firstInvalid])?.focus();
                return;
            }
        } else if (step === 2) {
            const message = validateFaceStep(form);
            setError(message);
            if (message) return;
        }
        setStep((s) => s + 1);
    };
    const goBack = () => { setError(null); setStep((s) => s - 1); };

    const submit = async () => {
        setSubmitting(true);
        setError(null);
        const res = await createPublicRegistration({
            visitor: form.visitor,
            hostId: form.host.id,
            purpose: form.purpose,
            companions: form.companions,
            scheduledFrom: fromLocalInput(form.schedule.scheduledFrom),
            scheduledTo: fromLocalInput(form.schedule.scheduledTo),
            consent: form.consent,
        });
        if (res?.success) {
            // Nhớ SĐT trong phiên này để trang Tra cứu hiển thị đủ chi tiết ngay (không đưa SĐT lên URL).
            try { sessionStorage.setItem(`visitorPhone:${res.data.code}`, form.visitor.phone || ''); } catch { /* bỏ qua */ }
            setCreated(res.data);
        }
        else setError(res?.message || 'Không gửi được đăng ký');
        setSubmitting(false);
    };

    const restart = () => { setCreated(null); setForm(initialForm()); setStep(0); setError(null); setTouched({}); setRegistrationMode('new'); setReturningVerified(false); };
    const switchToNew = () => { setRegistrationMode('new'); setReturningVerified(false); };
    const switchToReturning = () => { setRegistrationMode('returning'); setReturningVerified(false); };
    const continueAsReturningVisitor = (visitor) => {
        setForm((prev) => ({
            ...prev,
            visitor: { ...prev.visitor, ...visitor, reuseFaceProfile: Boolean(visitor.hasFaceProfile) },
            consent: Boolean(visitor.hasFaceProfile),
        }));
        setReturningVerified(true);
        setStep(1);
        setError(null);
    };

    if (created) {
        return (
            <PublicShell title="Đã nhận đăng ký" subtitle="Vui lòng lưu lại mã lượt để tra cứu và xuất trình khi cần.">
                <div className={`${cardCls} p-8 text-center space-y-4`}>
                    <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto" />
                    <VisitQr code={created.code} />
                    <div><VisitStatusBadge status={created.status} /></div>
                    <p className="text-xs text-slate-blue">
                        Người được gặp sẽ xem và duyệt đăng ký. Kết quả sẽ được gửi tới <strong>{created.visitor.email}</strong>.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                        <Link to={`/visitor/status/${created.code}`} className={btnPrimary}>Tra cứu trạng thái</Link>
                        <button type="button" className={btnGhost} onClick={restart}>Đăng ký lượt khác</button>
                    </div>
                </div>
            </PublicShell>
        );
    }

    return (
        <PublicShell title="Đăng ký khách đến làm việc" subtitle="Đăng ký trước để được cấp quyền ra vào và xác thực nhanh bằng khuôn mặt tại cổng.">
            <div className={`${cardCls} p-4 space-y-3`}>
                <div>
                    <p className="text-sm font-bold text-midnight-indigo">Bạn đã từng đăng ký với nhà trường?</p>
                    <p className="text-xs text-slate-blue mt-1">Chọn đúng loại đăng ký để không phải nhập lại thông tin.</p>
                </div>
                <div className="grid sm:grid-cols-2 gap-2" role="tablist" aria-label="Loại đăng ký khách">
                    <button type="button" role="tab" aria-selected={registrationMode === 'new'} className={`${registrationMode === 'new' ? btnPrimary : btnGhost} w-full`} onClick={switchToNew}>
                        Khách lần đầu
                    </button>
                    <button type="button" role="tab" aria-selected={registrationMode === 'returning'} className={`${registrationMode === 'returning' ? btnPrimary : btnGhost} w-full`} onClick={switchToReturning}>
                        Khách đã đăng ký
                    </button>
                </div>
            </div>

            {registrationMode === 'returning' && !returningVerified && <ReturningVisitorPanel onBackToNew={switchToNew} onVerified={continueAsReturningVisitor} />}

            {(registrationMode === 'new' || returningVerified) && <>
            <ol className="flex items-center justify-between gap-2">
                {STEPS.map((label, i) => (
                    <li key={label} className="flex-1 flex flex-col items-center gap-1.5">
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${i < step ? 'bg-green-500 text-white' : i === step ? 'bg-action-blue text-white' : 'bg-pale-gray text-slate-blue'}`}>
                            {i < step ? <Check className="w-4 h-4" /> : i + 1}
                        </span>
                        <span className={`text-[11px] text-center ${i === step ? 'font-bold text-midnight-indigo' : 'text-slate-blue'}`}>{label}</span>
                    </li>
                ))}
            </ol>

            <div className={`${cardCls} p-6 space-y-5`}>
                {step === 0 && (
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Field label="Họ tên" htmlFor="vr-name" required error={errorOf('fullName')}>
                            <input {...fieldProps('fullName')} value={form.visitor.fullName} onChange={(e) => setV({ fullName: e.target.value })} autoComplete="name" maxLength={150} />
                        </Field>
                        <Field label="Số điện thoại" htmlFor="vr-phone" required error={errorOf('phone')}>
                            <input {...fieldProps('phone')} type="tel" inputMode="tel" value={form.visitor.phone} onChange={(e) => setV({ phone: e.target.value })} placeholder="09xxxxxxxx" autoComplete="tel" />
                        </Field>
                        <Field label="Email" htmlFor="vr-email" required error={errorOf('email')}>
                            <input {...fieldProps('email')} type="email" value={form.visitor.email} onChange={(e) => setV({ email: e.target.value })} placeholder="Nhận kết quả duyệt qua email" autoComplete="email" />
                        </Field>
                        <Field label="Số CCCD / hộ chiếu" htmlFor="vr-id" error={errorOf('idNumber')}>
                            <input {...fieldProps('idNumber')} value={form.visitor.idNumber} onChange={(e) => setV({ idNumber: e.target.value })} maxLength={20} />
                        </Field>
                        <Field label="Đơn vị công tác" htmlFor="vr-org" className="sm:col-span-2" error={errorOf('organization')}>
                            <input {...fieldProps('organization')} value={form.visitor.organization} onChange={(e) => setV({ organization: e.target.value })} autoComplete="organization" maxLength={200} />
                        </Field>
                    </div>
                )}

                {step === 1 && (
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Field label="Người cần gặp" htmlFor="vr-host" required className="sm:col-span-2" error={errorOf('host')}>
                            <HostPicker value={form.host} onChange={(host) => patch({ host })} inputId="vr-host" />
                        </Field>
                        <Field label="Mục đích" htmlFor="vr-purpose" required error={errorOf('purpose')}>
                            <select {...fieldProps('purpose')} value={form.purpose} onChange={(e) => { patch({ purpose: e.target.value }); touch('purpose'); }}>
                                <option value="">Chọn mục đích</option>
                                {purposes.map((p) => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </Field>
                        <Field label="Số người đi cùng" htmlFor="vr-companions">
                            <input id="vr-companions" type="number" min="0" max="20" className={full} value={form.companions} onChange={(e) => patch({ companions: e.target.value })} />
                        </Field>
                        <Field label="Bắt đầu" htmlFor="vr-from" required error={errorOf('scheduledFrom')}>
                            <input {...fieldProps('scheduledFrom')} type="datetime-local" value={form.schedule.scheduledFrom} onChange={(e) => { patch({ schedule: { ...form.schedule, scheduledFrom: e.target.value } }); touch('scheduledFrom'); }} />
                        </Field>
                        <Field label="Kết thúc" htmlFor="vr-to" required error={errorOf('scheduledTo')}>
                            <input {...fieldProps('scheduledTo')} type="datetime-local" value={form.schedule.scheduledTo} onChange={(e) => { patch({ schedule: { ...form.schedule, scheduledTo: e.target.value } }); touch('scheduledTo'); }} />
                        </Field>
                        <Field label="Biển số xe (nếu có)" htmlFor="vr-plate" className="sm:col-span-2" error={errorOf('plateNumber')}>
                            <input {...fieldProps('plateNumber')} value={form.visitor.plateNumber} onChange={(e) => setV({ plateNumber: e.target.value })} placeholder="30A-123.45" />
                        </Field>
                    </div>
                )}

                {step === 2 && (
                    <div className="space-y-4">
                        {form.visitor.reuseFaceProfile ? (
                            <div className="rounded-xl border border-green-100 bg-green-50 px-4 py-4 text-sm text-green-800 space-y-3">
                                <p>Face ID đã được xác thực và sẽ được dùng lại cho lượt đăng ký này.</p>
                                {form.visitor.photoPreview && <img src={form.visitor.photoPreview} alt="Face ID đã lưu" className="w-28 h-28 rounded-2xl object-cover border border-green-200" />}
                                <button
                                    type="button"
                                    className={btnGhost}
                                    onClick={() => setForm((prev) => ({
                                        ...prev,
                                        visitor: { ...prev.visitor, reuseFaceProfile: false, photo: null, photoPreview: null },
                                        consent: false,
                                    }))}
                                >
                                    Chụp lại Face ID
                                </button>
                            </div>
                        ) : (
                            <FaceCapture value={form.visitor.photo} onChange={(photo) => setV({ photo })} />
                        )}
                        <label className="flex items-start gap-2 text-xs text-midnight-indigo">
                            <input type="checkbox" className="mt-0.5" checked={form.consent} onChange={(e) => patch({ consent: e.target.checked })} />
                            {CONSENT_TEXT}
                        </label>
                    </div>
                )}

                {step === 3 && (
                    <div className="flex flex-col sm:flex-row gap-5">
                        <img src={form.visitor.photoPreview || form.visitor.photo} alt="Ảnh khuôn mặt đã chụp" className="w-28 h-28 rounded-2xl object-cover border border-platinum-tint mx-auto sm:mx-0" />
                        <div className="flex-1">
                            <SummaryRow label="Khách">{form.visitor.fullName}</SummaryRow>
                            <SummaryRow label="Liên hệ">{form.visitor.phone} · {form.visitor.email}</SummaryRow>
                            <SummaryRow label="Đơn vị công tác">{form.visitor.organization || 'Chưa cung cấp'}</SummaryRow>
                            <SummaryRow label="Người cần gặp">{form.host?.fullName} — {form.host?.departmentName}</SummaryRow>
                            <SummaryRow label="Mục đích">{form.purpose}</SummaryRow>
                            <SummaryRow label="Thời gian">{fmtTimeRange(fromLocalInput(form.schedule.scheduledFrom), fromLocalInput(form.schedule.scheduledTo))}</SummaryRow>
                            <SummaryRow label="Đi cùng">{Number(form.companions) || 0} người</SummaryRow>
                        </div>
                    </div>
                )}

                {error && <p className="text-xs text-red-600" role="alert">{error}</p>}

                <div className="flex justify-between pt-2">
                    {/* Bước đầu chưa có bước trước → nút quay về trang đăng nhập thay cho nút "Quay lại" bị khóa. */}
                    {step === 0
                        ? <Link to="/login" className={btnGhost}>Quay lại đăng nhập</Link>
                        : <button type="button" className={btnGhost} onClick={goBack} disabled={submitting}>Quay lại</button>}
                    {step < STEPS.length - 1
                        ? <button type="button" className={btnPrimary} onClick={goNext}>Tiếp tục</button>
                        : <button type="button" className={btnPrimary} onClick={submit} disabled={submitting}>{submitting ? 'Đang gửi...' : 'Gửi đăng ký'}</button>}
                </div>
            </div>

            <p className="text-center text-xs text-slate-blue">
                Đã đăng ký? <Link to="/visitor/status" className="font-semibold text-action-blue hover:underline">Tra cứu trạng thái</Link>
            </p>
            </>}
        </PublicShell>
    );
};

export default VisitorRegister;
