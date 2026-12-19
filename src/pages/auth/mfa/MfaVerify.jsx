import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import AuthLayout from "../../../components/auth/AuthLayout";
import AuthAlert from "../../../components/auth/AuthAlert";
import { verifyMfa } from "../../../service/authService";
import { clearMfaChallenge, readMfaChallenge, saveLoginSession } from "../../../utils/authSession";

const ERRORS = {
    AUTH_MFA_CHALLENGE_INVALID: "Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại.",
    AUTH_MFA_TOO_MANY_ATTEMPTS: "Nhập sai mã quá nhiều lần. Vui lòng đăng nhập lại.",
};

/** Mã bí mật nhóm 4 ký tự cho dễ gõ tay. */
const groupSecret = (s) => (s || "").replace(/(.{4})/g, "$1 ").trim();

/**
 * ISO F15 — bước 2 đăng nhập tài khoản quản trị: nhập mã 6 số từ app Authenticator.
 * Lần đầu (chưa đăng ký) hiện mã QR để quét bằng Google Authenticator / Microsoft Authenticator.
 */
const MfaVerify = () => {
    const navigate = useNavigate();
    const [challenge] = useState(() => readMfaChallenge());
    const [code, setCode] = useState("");
    const [error, setError] = useState(null);
    const [expired, setExpired] = useState(!challenge);
    const [loading, setLoading] = useState(false);
    const inputRef = useRef(null);

    useEffect(() => {
        if (!challenge) return undefined;
        inputRef.current?.focus();
        const t = setTimeout(() => setExpired(true), Math.max(0, challenge.expiresAt - Date.now()));
        return () => clearTimeout(t);
    }, [challenge]);

    const submit = async (e) => {
        e.preventDefault();
        const c = code.replace(/\s+/g, "");
        if (!/^\d{6}$/.test(c)) {
            setError("Mã xác thực gồm 6 chữ số.");
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const res = await verifyMfa(challenge.mfaToken, c);
            if (!res?.success || !res.data?.accessToken) throw new Error("invalid response");
            clearMfaChallenge();
            const path = saveLoginSession(res.data);
            if (res.data.user?.mustChangePassword) window.dispatchEvent(new Event("auth-must-change-password"));
            navigate(path, { replace: true });
        } catch (err) {
            const errCode = err?.error?.code || err?.code || "";
            if (ERRORS[errCode]) {
                clearMfaChallenge();
                setExpired(true);
                setError(ERRORS[errCode]);
            } else {
                const left = err?.error?.details?.remainingAttempts;
                setError(left != null ? `Mã xác thực không đúng. Còn ${left} lần thử.` : "Mã xác thực không đúng.");
                setCode("");
                inputRef.current?.focus();
            }
        } finally {
            setLoading(false);
        }
    };

    const setup = challenge?.setup;
    return (
        <AuthLayout variant="login">
            <div className="flex flex-col w-full items-start gap-5">
                <h1 className="font-gilroy font-bold text-midnight-indigo text-3xl tracking-tight">Xác thực 2 lớp</h1>
                {expired ? (
                    <>
                        <AuthAlert type="error" message={error || "Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại."} />
                        <Link to="/login" replace className="w-full h-14 bg-gradient-to-r from-action-blue to-glacier-blue text-white rounded-full font-sans font-semibold text-base flex items-center justify-center hover:opacity-95">
                            Quay lại trang đăng nhập
                        </Link>
                    </>
                ) : (
                    <form onSubmit={submit} className="flex w-full flex-col gap-5" noValidate>
                        {setup ? (
                            <div className="w-full space-y-3 text-sm text-slate-blue">
                                <p>Tài khoản quản trị phải bật xác thực 2 lớp. Cài app <strong>Google Authenticator</strong> hoặc <strong>Microsoft Authenticator</strong> trên điện thoại, rồi quét mã QR dưới đây.</p>
                                <div className="flex justify-center rounded-xl border border-platinum-tint bg-white p-4">
                                    <QRCodeSVG value={setup.otpauthUrl} size={180} />
                                </div>
                                <p>Không quét được? Nhập tay mã: <code data-testid="mfa-secret" className="select-all break-all rounded bg-cloud-mist px-2 py-1 font-mono text-midnight-indigo">{groupSecret(setup.secret)}</code></p>
                                <p>Sau đó nhập mã 6 số đang hiện trong app để hoàn tất.</p>
                            </div>
                        ) : (
                            <p className="text-sm text-slate-blue">Mở app Authenticator trên điện thoại và nhập mã 6 số của tài khoản này.</p>
                        )}
                        {error && <AuthAlert type="error" message={error} />}
                        <label htmlFor="mfa-code" className="sr-only">Mã xác thực</label>
                        <input
                            id="mfa-code"
                            ref={inputRef}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={7}
                            value={code}
                            disabled={loading}
                            onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ""))}
                            placeholder="000000"
                            className="h-14 w-full rounded-full border border-platinum-tint bg-white text-center font-mono text-2xl tracking-[0.5em] outline-none focus:border-[#144e8c] focus:ring-2 focus:ring-[#144e8c]/20"
                        />
                        <button type="submit" disabled={loading} className="w-full h-14 bg-gradient-to-r from-action-blue to-glacier-blue text-white rounded-full font-sans font-semibold text-base hover:opacity-95 disabled:opacity-60">
                            {loading ? "Đang xác thực..." : "Xác nhận"}
                        </button>
                        <Link to="/login" replace onClick={clearMfaChallenge} className="self-center text-sm font-semibold text-action-blue hover:underline">
                            Đăng nhập tài khoản khác
                        </Link>
                    </form>
                )}
            </div>
        </AuthLayout>
    );
};

export default MfaVerify;
