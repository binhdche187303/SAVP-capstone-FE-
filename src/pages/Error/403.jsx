import React from "react";
import { Link } from "react-router-dom";
import { clearTokens } from "../../utils/request";

// Trang đăng nhập tự đưa người còn phiên về trang của họ, nên muốn đổi tài khoản phải bỏ phiên cũ trước.
const forgetSession = () => {
    clearTokens();
    localStorage.removeItem('user');
};

export const Error403 = () => {
    return (
        <main className="flex flex-col min-h-screen items-center justify-center relative bg-[#f6faff] overflow-hidden py-12 px-6">
            {/* Ambient background glows */}
            <div className="absolute right-[-10%] top-[-10%] w-[350px] h-[350px] blur-[80px] rounded-full bg-[#ffa600] opacity-10 pointer-events-none" />
            <div className="absolute left-[-10%] bottom-[-10%] w-[450px] h-[450px] blur-[100px] rounded-full bg-[#8247f5] opacity-10 pointer-events-none" />

            <div className="flex flex-col items-center text-center max-w-md w-full bg-white px-8 py-12 rounded-3xl border border-solid border-[#e6eff8] shadow-[0px_10px_30px_#0000000d] z-10">
                {/* SVG Illustration with pulsing lock */}
                <div className="relative mb-8 w-44 h-44 flex items-center justify-center">
                    <div className="absolute w-full h-full rounded-full border-2 border-dashed border-[#e6eff8] animate-[spin_50s_linear_infinite]" />
                    <div className="absolute w-[80%] h-[80%] rounded-full border border-dashed border-[#ffa600]/15 animate-[spin_30s_linear_infinite_reverse]" />

                    {/* Padlock SVG icon & 403 Text */}
                    <div className="flex flex-col items-center justify-center z-10">
                        <svg className="w-12 h-12 text-[#ffa600] mb-2 animate-[pulse_2s_infinite]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                        <span className="text-5xl font-bold font-sans tracking-tighter bg-gradient-to-r from-[#ffa600] via-[#8247f5] to-[#e55cff] bg-clip-text text-transparent select-none">
                            403
                        </span>
                    </div>
                </div>

                <h1 className="font-sans font-semibold text-[#144E8C] text-2xl md:text-3xl tracking-tight mb-3">
                    Không có quyền truy cập
                </h1>

                <p className="font-sans font-normal text-[#144E8C] text-sm md:text-base leading-relaxed mb-8">
                    Tài khoản của bạn không có quyền xem trang này. Nếu cần dùng, hãy liên hệ quản trị hệ thống.
                </p>

                <Link
                    to="/"
                    className="flex items-center justify-center gap-2 px-6 py-3.5 w-full bg-[#144E8C] hover:bg-[#0F3D70] active:scale-[0.98] text-white rounded-lg font-sans font-semibold text-sm transition-all shadow-[0px_4px_12px_rgba(0,107,255,0.15)] focus:outline-none focus:ring-2 focus:ring-[#144E8C] focus:ring-offset-2"
                >
                    <svg className="w-4 h-4 text-white fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="19" y1="12" x2="5" y2="12"></line>
                        <polyline points="12 19 5 12 12 5"></polyline>
                    </svg>
                    Về trang chủ
                </Link>
                <Link to="/login" onClick={forgetSession} className="mt-4 text-sm font-medium text-[#144E8C] hover:underline">
                    Đăng nhập tài khoản khác
                </Link>
            </div>
        </main>
    );
};

export default Error403;
