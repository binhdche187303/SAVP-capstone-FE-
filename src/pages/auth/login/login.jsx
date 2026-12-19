import LoadingState from '../../../components/common/LoadingState';
import { useId, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { setTokens, getAccessToken } from "../../../utils/request";
import { login as authLogin, getSsoConfig, getSsoLoginUrl } from "../../../service/authService";
import { getPostLoginPath, rememberPostLoginNext, stashMfaChallenge } from "../../../utils/authSession";
import "./login-uel.css";
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../../../i18n/LanguageSwitcher';
import { useUiConfig } from '../../../context/UiConfigContext';

const SLIDES = ["/images/login/banner_1.jpg", "/images/login/banner_2.jpg", "/images/login/banner_3.jpg"];
const SLIDE_INTERVAL = 4500;


const Login = () => {
    const { t } = useTranslation();
    const { uiConfig } = useUiConfig();
    const navigate = useNavigate();
    const emailId = useId();
    const passwordId = useId();
    const rememberId = useId();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [rememberLogin, setRememberLogin] = useState(false);

    const [showPassword, setShowPassword] = useState(false);
    // Slideshow nền trái (giữ nguyên 3 <img>, chỉ đổi animation — tránh nháy)
    const [slide, setSlide] = useState({ cur: 0, prev: -1 });
    useEffect(() => {
        const mq = window.matchMedia("(min-width: 1024px)");
        const id = setInterval(() => {
            if (!mq.matches || document.hidden) return;
            setSlide((s) => ({ cur: (s.cur + 1) % SLIDES.length, prev: s.cur }));
        }, SLIDE_INTERVAL);
        return () => clearInterval(id);
    }, []);

    // API interaction states
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [redirecting, setRedirecting] = useState(false);

    // Đăng nhập một lần UEL — chỉ hiện nút khi BE bật UEL_SSO_ENABLED và đủ cấu hình.
    const [ssoEnabled, setSsoEnabled] = useState(false);
    const [ssoStarting, setSsoStarting] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getSsoConfig()
            .then((res) => { if (!cancelled) setSsoEnabled(!!res?.data?.enabled); })
            .catch(() => { /* BE chưa có / lỗi mạng ⇒ ẩn nút */ });
        return () => { cancelled = true; };
    }, []);

    const handleSsoLogin = () => {
        setSsoStarting(true);
        // Điều hướng cả trang (không phải fetch): BE redirect sang trang đăng nhập UEL.
        window.location.href = getSsoLoginUrl();
    };

    // Client-side validation states (E1)
    const [emailError, setEmailError] = useState(null);
    const [passwordError, setPasswordError] = useState(null);

    // Check for existing session on mount — show skeleton while checking
    useEffect(() => {
        // `?next=face` (mã QR đăng ký FaceID trên điện thoại) → đăng nhập xong vào thẳng trang quét.
        rememberPostLoginNext(window.location.search);
        const token = getAccessToken();
        if (token) {
            // User already has a token, try to get stored user info and redirect
            try {
                const storedUser = JSON.parse(localStorage.getItem('user') || 'null');
                if (storedUser && storedUser.roles) {
                    const redirectPath = getPostLoginPath(storedUser.roles);
                    navigate(redirectPath, { replace: true });
                    return;
                }
            } catch (e) {
                // Invalid stored user, continue to login
            }
        }

        // Load remembered email
        const remembered = localStorage.getItem('rememberedEmail');
        if (remembered) {
            setEmail(remembered);
            setRememberLogin(true);
        }
    }, [navigate]);

    const handleSubmit = async (event) => {
        event.preventDefault();

        // Client-side validation (E1)
        let hasError = false;
        setEmailError(null);
        setPasswordError(null);
        setError(null);

        const trimmedEmail = email.trim();

        if (!trimmedEmail) {
            setEmailError("Vui lòng nhập email");
            hasError = true;
        } else {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(trimmedEmail)) {
                setEmailError("Email không đúng định dạng");
                hasError = true;
            }
        }

        if (!password) {
            setPasswordError("Vui lòng nhập mật khẩu");
            hasError = true;
        }

        if (hasError) {
            return;
        }

        setLoading(true);

        try {
            // UC-AUTH-01 Đăng nhập hệ thống (POST /api/v1/auth/login, public)
            const response = await authLogin(trimmedEmail, password);

            if (response.success && response.data?.mfaRequired) {
                // ISO F15: tài khoản quản trị → bước nhập mã xác thực 2 lớp.
                if (rememberLogin) localStorage.setItem("rememberedEmail", trimmedEmail);
                else localStorage.removeItem("rememberedEmail");
                navigate(stashMfaChallenge(response.data), { replace: true });
                return;
            }
            if (response.success && response.data) {
                const { accessToken, refreshToken, user } = response.data;

                // Store tokens in localStorage for request header injection and rotation
                setTokens(accessToken, refreshToken);

                // Store user information if needed
                localStorage.setItem("user", JSON.stringify(user));
                window.dispatchEvent(new Event("auth-session-saved"));
                // Mật khẩu tạm → bắt đổi ngay (ForcePasswordChangeGate ở App).
                if (user?.mustChangePassword) window.dispatchEvent(new Event("auth-must-change-password"));
                if (rememberLogin) {
                    localStorage.setItem("rememberedEmail", trimmedEmail);
                } else {
                    localStorage.removeItem("rememberedEmail");
                }

                setRedirecting(true);

                // Redirect user to the app dashboard based on role
                const redirectPath = getPostLoginPath(user?.roles);
                setTimeout(() => {
                    navigate(redirectPath, { replace: true });
                }, 1200);
            }
        } catch (err) {
            // Handle error response matching backend envelope
            const rawMessage = err.error?.message || err.message || "";
            const code = err.error?.code || err.code || "";
            let message = "Đăng nhập thất bại. Vui lòng thử lại.";

            // Ưu tiên nhận diện qua `code` (AUTH_ERROR_CODES ở BE) — đáng tin cậy hơn
            // parse substring message tiếng Anh, tránh nhầm lẫn (vd tài khoản hết hạn
            // từng bị rơi vào thông báo chung chung "kiểm tra lại thông tin").
            switch (code) {
                case "AUTH_INVALID_CREDENTIALS":
                    message = "Sai email hoặc mật khẩu. Vui lòng thử lại.";
                    break;
                case "AUTH_ACCOUNT_EXPIRED":
                    message = "Tài khoản của bạn đã hết hạn sử dụng. Vui lòng liên hệ quản trị viên để được gia hạn.";
                    break;
                case "AUTH_ACCOUNT_LOCKED":
                    message = "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.";
                    break;
                case "AUTH_ACCOUNT_INACTIVE":
                    message = "Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.";
                    break;
                case "AUTH_ACCOUNT_STATUS_NOT_ALLOWED":
                    message = "Tài khoản của bạn hiện không thể đăng nhập. Vui lòng liên hệ quản trị viên.";
                    break;
                case "AUTH_TOO_MANY_ATTEMPTS":
                    message = "Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.";
                    break;
                case "AUTH_ACCOUNT_TEMP_LOCKED":
                    // BE trả sẵn câu tiếng Việt kèm số phút phải chờ.
                    message = rawMessage || "Tài khoản tạm khoá do đăng nhập sai nhiều lần. Vui lòng thử lại sau.";
                    break;
                default: {
                    // Fallback cho lỗi không có code chuẩn (lỗi mạng, lỗi hệ thống khác)
                    const lowerMsg = rawMessage.toLowerCase();
                    if (lowerMsg.includes("invalid credentials") || lowerMsg.includes("unauthorized")) {
                        message = "Sai email hoặc mật khẩu. Vui lòng thử lại.";
                    } else if (lowerMsg.includes("not found")) {
                        message = "Tài khoản không tồn tại trong hệ thống.";
                    } else if (lowerMsg.includes("too many login attempts") || lowerMsg.includes("too many requests")) {
                        message = "Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.";
                    } else if (rawMessage) {
                        // Không hiển thị trực tiếp log lỗi tiếng Anh từ BE
                        // Nếu là tiếng Việt thì giữ nguyên, còn không thì dùng lỗi chung
                        const isVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(rawMessage);
                        message = isVietnamese ? rawMessage : "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.";
                    }
                }
            }

            setError(message);
        } finally {
            setLoading(false);
        }
    };

    // Fullscreen loading overlay after successful login
    if (redirecting) {
        return (
            <div className="uel-login fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white">
                <LoadingState fullScreen label={t('Đang chuyển hướng đến trang chủ...')} />
            </div>
        );
    }

    const inputCls = "h-12 w-full rounded-full border bg-white pl-11 text-[15px] outline-none transition-colors placeholder:text-gray-400 focus:border-[#144e8c] focus:ring-2 focus:ring-[#144e8c]/20 disabled:cursor-not-allowed disabled:opacity-50";
    const iconWrapCls = "pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-gray-400 transition-colors duration-300 group-focus-within:text-[#144e8c]";
    const busy = loading || ssoStarting;
    const Spinner = ({ size = 14 }) => (
        <svg className="animate-spin" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
    );

    return (
        <div className="uel-login overflow-x-hidden bg-white">
            <div className="relative flex min-h-screen w-full items-stretch overflow-x-hidden">
                {/* Khoảng trống cho nền trái */}
                <div className="relative hidden lg:block lg:w-[53%] xl:w-[60%]" />

                {/* Slideshow nền trái (hoặc ảnh nền tùy chỉnh từ Cấu hình giao diện) */}
                <div aria-hidden="true" className="uel-animate-fade-rtl fixed left-0 top-0 hidden h-screen select-none overflow-hidden bg-[#144e8c] lg:block lg:w-[53vw] xl:w-[60vw]">
                    {uiConfig?.login?.bannerUrl ? (
                        <img
                            src={uiConfig.login.bannerUrl}
                            alt=""
                            decoding="async"
                            className="pointer-events-none absolute inset-0 h-screen w-full object-cover object-center"
                        />
                    ) : (
                        SLIDES.map((src, i) => (
                            <img
                                key={src}
                                src={src}
                                alt=""
                                decoding="async"
                                className={`pointer-events-none absolute inset-0 h-screen w-full object-cover object-center ${i === slide.cur ? "uel-slide-enter" : i === slide.prev ? "uel-slide-exit" : "uel-slide-idle"}`}
                            />
                        ))
                    )}
                    <div className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-b from-[#144e8c]/85 via-[#144e8c]/20 via-30% to-transparent" />
                </div>

                {/* Mảng xanh bên phải */}
                <div className="pointer-events-none fixed right-0 flex h-screen w-full select-none items-center lg:w-[80%] xl:w-[65%]">
                    <div className="uel-clip relative h-full min-h-[768px] w-full overflow-hidden" style={{ background: "#144e8c" }}>
                        <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                            <path d="M 58 0 C 80 8, 82 25, 77 42 C 72 58, 60 65, 63 80 C 65 90, 72 96, 68 100 L 100 100 L 100 0 Z" fill="#002462" />
                        </svg>
                    </div>
                </div>

                {/* Logo góc trái */}
                <div className="pointer-events-none max-lg:justify-center absolute left-0 top-0 z-10 flex w-full select-none items-center gap-2 px-12 py-4 lg:fixed lg:p-3 lg:pt-1">
                    <img src="/images/login/UEL_LogoWhite.png" width="1739" height="473" decoding="async" className="h-full w-full max-w-72 object-cover md:max-w-xs lg:max-w-[350px]" alt="UEL logo" />
                </div>

                {/* Form */}
                <div className="relative flex flex-1 flex-col gap-2 lg:min-h-screen lg:justify-center">
                    <div className="uel-form-wrap relative">
                        <div className="relative mx-auto w-full rounded-3xl border border-gray-100 bg-white shadow-xl md:w-[460px]">
                            <div className="p-6 lg:p-9">
                                {/* Tên hệ thống */}
                                <div className="mb-4 flex items-center gap-3">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center bg-white">
                                        <img src={uiConfig?.branding?.logoUrl || '/assets/Logo_chuan.svg'} alt={uiConfig?.branding?.systemName || 'VISMA IVA'} className="h-full w-full object-contain" />
                                    </div>
                                    <div className="min-w-0 leading-tight">
                                        <p className="text-xl font-bold tracking-tight text-[#144e8c] truncate">{uiConfig?.branding?.systemName || 'VISMA IVA'}</p>
                                        <p className="text-xs font-medium text-gray-500 truncate">{uiConfig?.login?.welcomeTitle || uiConfig?.branding?.tagline || 'Hệ thống nhận diện thông minh'}</p>
                                    </div>
                                    {uiConfig?.header?.showLanguageSwitcher !== false && <LanguageSwitcher className="ml-auto" />}
                                </div>
                                {uiConfig?.login?.welcomeSubtitle && (
                                    <p className="mb-5 text-xs text-gray-500 leading-relaxed">{uiConfig.login.welcomeSubtitle}</p>
                                )}

                                <h1 className="sr-only">{t('Đăng nhập')}</h1>

                                <form onSubmit={handleSubmit} noValidate>
                                    <div className="mb-4 w-full space-y-2">
                                        <label htmlFor={emailId} className="uel-required text-sm font-medium leading-none">Email:</label>
                                        <div className="group relative w-full">
                                            <input
                                                id={emailId}
                                                name="email"
                                                placeholder={t('Email hoặc Tên đăng nhập')}
                                                autoComplete="username"
                                                value={email}
                                                onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(null); }}
                                                disabled={loading}
                                                aria-invalid={!!emailError}
                                                className={`${inputCls} pr-5 ${emailError ? "border-red-400" : "border-gray-300"}`}
                                            />
                                            <span className={iconWrapCls}>
                                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                                            </span>
                                        </div>
                                        {emailError && <p className="text-xs font-medium text-red-500">{t(emailError)}</p>}
                                    </div>

                                    <div className="mb-4 w-full space-y-2">
                                        <label htmlFor={passwordId} className="uel-required text-sm font-medium leading-none">{t('Mật khẩu:')}</label>
                                        <div className="group relative w-full">
                                            <input
                                                id={passwordId}
                                                name="password"
                                                type={showPassword ? "text" : "password"}
                                                placeholder={t('Mật khẩu')}
                                                autoComplete="current-password"
                                                value={password}
                                                onChange={(e) => { setPassword(e.target.value); if (passwordError) setPasswordError(null); }}
                                                disabled={loading}
                                                aria-invalid={!!passwordError}
                                                className={`${inputCls} pr-12 ${passwordError ? "border-red-400" : "border-gray-300"}`}
                                            />
                                            <span className={iconWrapCls}>
                                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                                            </span>
                                            <button
                                                type="button"
                                                tabIndex={-1}
                                                onMouseDown={(e) => e.preventDefault()}
                                                onClick={() => setShowPassword((v) => !v)}
                                                aria-label={showPassword ? t('Ẩn mật khẩu') : t('Hiện mật khẩu')}
                                                aria-pressed={showPassword}
                                                className="absolute inset-y-0 right-0 flex items-center pr-4 text-gray-400 hover:text-gray-600"
                                            >
                                                {showPassword ? (
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></svg>
                                                ) : (
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" /><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" /><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" /><path d="m2 2 20 20" /></svg>
                                                )}
                                            </button>
                                        </div>
                                        {passwordError && <p className="text-xs font-medium text-red-500">{t(passwordError)}</p>}
                                    </div>

                                    <div className="mt-[14px] flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                id={rememberId}
                                                type="checkbox"
                                                checked={rememberLogin}
                                                onChange={(e) => setRememberLogin(e.target.checked)}
                                                disabled={loading}
                                                className="accent-[#144e8c]"
                                            />
                                            <label htmlFor={rememberId} className="cursor-pointer text-[13px] font-medium leading-4 text-gray-600">{t('Ghi nhớ đăng nhập')}</label>
                                        </div>
                                        <Link to="/forgot-password" className="text-[13px] font-medium text-[#144e8c] underline-offset-4 hover:underline">{t('Quên mật khẩu?')}</Link>
                                    </div>

                                    {error && <p role="alert" className="mt-2 text-xs font-medium text-red-500">{t(error)}</p>}

                                    <button
                                        type="submit"
                                        disabled={busy}
                                        className="mt-[18px] flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#144e8c] text-[15px] shadow-md shadow-[#144e8c]/20 font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        {loading ? <Spinner /> : (
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10 17 5-5-5-5" /><path d="M15 12H3" /><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /></svg>
                                        )}
                                        {loading ? t('Đang xử lý...') : t('Đăng nhập')}
                                    </button>
                                </form>

                                {/* Đăng nhập bằng tài khoản UEL (SSO) — chỉ hiện khi BE bật */}
                                {ssoEnabled && (
                                    <div className="mt-[16px]">
                                        <div className="flex items-center text-sm">
                                            <div className="mt-px flex-auto border-t border-gray-200" />
                                            <div className="mx-2 text-[12px] text-gray-400">{t('hoặc đăng nhập với')}</div>
                                            <div className="mt-px flex-auto border-t border-gray-200" />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleSsoLogin}
                                            disabled={busy}
                                            className="mt-[12px] flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-gray-200 text-sm font-medium text-[#144e8c] shadow-sm transition-colors hover:opacity-90 active:opacity-80 disabled:opacity-60"
                                            style={{ background: "linear-gradient(135deg, #ffffff 0%, #dbe8f8 100%)" }}
                                        >
                                            {ssoStarting ? <Spinner size={18} /> : (
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                                    <path d="M12 2L3 6v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V6L12 2z" fill="#144e8c" />
                                                    <path d="M12 2L3 6v3l9-3 9 3V6L12 2z" fill="#f05a23" />
                                                </svg>
                                            )}
                                            <span className="font-semibold tracking-wide">
                                                {ssoStarting ? t('Đang chuyển tới UEL...') : t('Tài khoản UEL SSO')}
                                            </span>
                                        </button>
                                    </div>
                                )}

                                {/* Khách vãng lai (2.10) — không cần tài khoản */}
                                <div className="mt-[18px] space-y-2 border-t border-gray-200 pt-[16px]">
                                    <Link
                                        to="/visitor/register"
                                        className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#144e8c]/30 text-sm font-semibold text-[#144e8c] transition-colors hover:bg-[#144e8c]/5"
                                    >
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><line x1="19" x2="19" y1="8" y2="14" /><line x1="22" x2="16" y1="11" y2="11" /></svg>
                                        {t('Đăng ký Khách vãng lai')}
                                    </Link>
                                    <p className="text-center text-[13px] text-gray-600">
                                        {t('Đã đăng ký?')}{" "}
                                        <Link to="/visitor/status" className="font-medium text-[#144e8c] underline-offset-4 hover:underline">{t('Tra cứu đăng ký')}</Link>
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="hidden w-full pb-6 text-xs leading-relaxed text-white lg:block">
                        <div className="m-auto table bg-gray-100/5 px-12 pb-4 pt-3">
                            <div className="flex items-center gap-2">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 opacity-80" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" /><circle cx="12" cy="10" r="3" /></svg>
                                Số 669 Đỗ Mười, Khu phố 3, Phường Linh Xuân, TP.HCM
                            </div>
                            <div className="flex items-center gap-2">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 opacity-80" aria-hidden="true"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384" /></svg>
                                1900 1239
                            </div>
                            <div className="flex items-center gap-2">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 opacity-80" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" /></svg>
                                <a href="https://www.uel.edu.vn" target="_blank" rel="noreferrer" className="hover:underline">www.uel.edu.vn</a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
