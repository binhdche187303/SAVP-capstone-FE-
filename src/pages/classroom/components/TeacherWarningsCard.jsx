import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react';

const LEVEL_BADGE = {
    exceeded: { label: 'Vượt ngưỡng', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    near: { label: 'Gần ngưỡng', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
};

const TeacherWarningsCard = ({ warnings, loading }) => {
    const summary = warnings?.summary || null;
    const rows = Array.isArray(warnings?.rows)
        ? warnings.rows.filter((r) => r.level === 'exceeded' || r.level === 'near')
        : [];
    const exceeded = summary?.exceeded ?? rows.filter((r) => r.level === 'exceeded').length;
    const near = summary?.near ?? rows.filter((r) => r.level === 'near').length;

    return (
        <section className="tch-card" aria-label="Sinh viên cần lưu ý chuyên cần">
            <div className="tch-card-head flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className="tch-head-badge"
                        style={{ background: 'linear-gradient(135deg, #f05a23 0%, #f59e0b 100%)' }}
                    >
                        <AlertTriangle className="w-4 h-4" />
                    </span>
                    <div>
                        <h2 className="tch-card-title">Cảnh báo chuyên cần SV</h2>
                        <p className="tch-card-subtitle">Sinh viên vắng nhiều cần nhắc nhở sớm</p>
                    </div>
                </div>
                <Link
                    to="/teacher/attendance-report"
                    className="text-xs font-bold tch-brand-link no-underline inline-flex items-center gap-0.5 shrink-0"
                >
                    Chi tiết <ChevronRight className="w-3.5 h-3.5" />
                </Link>
            </div>

            <div className="p-5 space-y-4">
                <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-rose-50/80 border border-rose-200/80 px-2.5 py-2 text-center">
                        <p className="text-base font-extrabold text-rose-700 tabular-nums leading-none">{exceeded}</p>
                        <p className="text-[11px] font-semibold text-rose-700/85 mt-1">Vượt ngưỡng</p>
                    </div>
                    <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-2.5 py-2 text-center">
                        <p className="text-base font-extrabold text-amber-700 tabular-nums leading-none">{near}</p>
                        <p className="text-[11px] font-semibold text-amber-700/85 mt-1">Gần ngưỡng</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2 text-center">
                        <p className="text-base font-extrabold tch-ink tabular-nums leading-none">
                            {summary?.studentsChecked ?? '—'}
                        </p>
                        <p className="text-[11px] font-semibold tch-muted mt-1">SV theo dõi</p>
                    </div>
                </div>

                {loading ? (
                    <div className="space-y-2.5">
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                    </div>
                ) : rows.length === 0 ? (
                    <div className="py-6 px-4 text-center rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40">
                        <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-1.5" />
                        <p className="text-xs font-bold text-emerald-800">Không có sinh viên nào chạm ngưỡng vắng</p>
                        <p className="text-[11px] tch-muted mt-0.5">Tình trạng chuyên cần các lớp đang ổn định.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto pr-1">
                        {rows.slice(0, 12).map((row, idx) => {
                            const lv = LEVEL_BADGE[row.level] || LEVEL_BADGE.near;
                            return (
                                <div
                                    key={`${row.code || idx}-${row.classCode || ''}`}
                                    className="py-2.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold tch-ink truncate">{row.name || row.code}</p>
                                        <p className="text-xs tch-muted truncate">
                                            <span className="font-mono font-semibold">{row.code}</span>
                                            {row.classCode && ` · ${row.classCode}`}
                                            {row.absentRate != null && ` · Vắng ${Math.round(row.absentRate)}%`}
                                        </p>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${lv.cls}`}>
                                        {lv.label}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </section>
    );
};

export default TeacherWarningsCard;
