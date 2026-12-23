import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check, Loader2, User } from 'lucide-react';
import { getUsers } from '../../service/businessAdminServices';

const PAGE_SIZE = 20;

/**
 * Ô "Chọn hoặc gõ tên, email, mã để lọc…" (cùng kiểu trang Lịch sử di chuyển): gõ → gợi ý từ GET /users
 * (khớp tên / email / mã), cuộn để tải thêm, ↑↓ Enter Esc. Mỗi dòng hiện tên + MÃ + email để phân biệt người
 * TRÙNG TÊN (kể cả cùng đơn vị). value = người đã chọn ({ id, fullName, email, employeeCode }) hoặc null.
 */
const UserSearchPicker = ({ value, onChange, placeholder = 'Chọn hoặc gõ tên, email, mã để lọc...', className = '', searchUsers = getUsers, staffOnly }) => {
    const [query, setQuery] = useState(value?.fullName || '');
    const [open, setOpen] = useState(false);
    const [users, setUsers] = useState([]);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(null);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);
    const reqRef = useRef(0);
    const boxRef = useRef(null);
    const listId = useId();

    // Chỉ đồng bộ khi có người được chọn từ ngoài — value về null lúc đang gõ thì giữ chữ đang gõ.
    useEffect(() => { if (value) setQuery(value.fullName); }, [value]);
    // Đã chọn người thì ô hiện tên người đó — không dùng tên đó làm từ khoá tìm.
    const q = value && query === value.fullName ? '' : query.trim();

    const fetchUsers = useCallback(async (text, p) => {
        const id = ++reqRef.current;
        setLoading(true);
        setError('');
        try {
            const res = await searchUsers({ limit: PAGE_SIZE, page: p, search: text, ...(staffOnly ? { staffOnly: true } : {}) });
            if (id !== reqRef.current) return;
            if (!res?.success) throw new Error(res?.message || 'Không thể tải danh sách người dùng. Vui lòng thử lại.');
            const rows = res.data || [];
            const t = res.total ?? res.meta?.total ?? null;
            setUsers((prev) => (p === 1 ? rows : [...prev, ...rows]));
            setPage(p);
            setTotal(t);
            setHasMore(t != null ? p * PAGE_SIZE < t : rows.length === PAGE_SIZE);
            if (p === 1) setActiveIndex(-1);
        } catch (err) {
            if (id === reqRef.current) {
                setUsers([]);
                setHasMore(false);
                setError(err?.message || 'Không thể tải danh sách người dùng. Vui lòng thử lại.');
            }
        }
        finally { if (id === reqRef.current) setLoading(false); }
    }, [searchUsers, staffOnly]);

    useEffect(() => {
        setUsers([]); setPage(1); setHasMore(false); setTotal(null); setError('');
        if (!open || !q) { setLoading(false); return undefined; }
        setLoading(true);
        const t = setTimeout(() => fetchUsers(q, 1), 300);
        return () => { clearTimeout(t); reqRef.current++; };
    }, [q, open, fetchUsers]);

    useEffect(() => {
        const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const pick = (u) => { onChange(u); setQuery(u.fullName); setOpen(false); };
    const clear = () => { onChange(null); setQuery(''); setOpen(false); };

    return (
        <div ref={boxRef} className={`relative ${className}`}>
            <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
                type="text" value={query} placeholder={placeholder} autoComplete="off"
                role="combobox" aria-expanded={open} aria-controls={listId} aria-label="Tìm người theo tên, email hoặc mã" title="Nhập tên, email hoặc mã"
                onChange={(e) => {
                    setQuery(e.target.value);
                    setOpen(Boolean(e.target.value.trim()));
                    if (value && value.fullName !== e.target.value) onChange(null);
                }}
                onFocus={() => setOpen(Boolean(query.trim()) && !value)}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') { setOpen(false); return; }
                    if (!users.length) return;
                    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActiveIndex((i) => (i + 1) % users.length); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex((i) => (i <= 0 ? users.length - 1 : i - 1)); }
                    else if (e.key === 'Enter' && open) { e.preventDefault(); const u = users[activeIndex >= 0 ? activeIndex : 0]; if (u) pick(u); }
                }}
                data-typography-preserve
                className={`w-full h-10 lg:h-9 pl-9 ${value ? 'pr-24' : 'pr-12'} border border-platinum-tint rounded-xl text-base lg:text-sm text-midnight-indigo bg-white focus:outline-none focus:border-action-blue`}
            />
            {value && (
                <span data-ui-text="code" className="absolute right-12 top-1/2 -translate-y-1/2 max-w-[90px] truncate text-[10px] font-mono font-bold text-slate-blue bg-cloud-mist px-1.5 py-0.5 rounded border border-platinum-tint"
                    title={[value.employeeCode, value.email].filter(Boolean).join(' · ')}>
                    {value.employeeCode || value.email}
                </span>
            )}
            {query && (
                <button type="button" onClick={clear} className="absolute inset-y-0 right-0 pr-3 text-xs font-medium text-slate-blue hover:text-midnight-indigo">Xóa</button>
            )}
            {open && query.trim() && (
                <div id={listId} role="listbox" className="absolute top-full left-0 z-30 w-full mt-1.5 bg-white border border-platinum-tint rounded-xl shadow-lg max-h-72 overflow-y-auto divide-y divide-platinum-tint/40"
                    onScroll={(e) => {
                        const el = e.currentTarget;
                        if (hasMore && !loading && el.scrollTop + el.clientHeight >= el.scrollHeight - 40) fetchUsers(q, page + 1);
                    }}>
                    {loading && users.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-blue flex items-center justify-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin text-action-blue" /> Đang tìm kiếm...</div>
                    ) : error ? (
                        <div role="alert" className="p-4 text-center text-xs text-rose-700">{error}</div>
                    ) : users.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-blue">Không tìm thấy ai phù hợp</div>
                    ) : (
                        <>
                            {users.map((u, idx) => (
                                <div key={u.id} role="option" aria-selected={idx === activeIndex}
                                    ref={idx === activeIndex ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                                    onMouseEnter={() => setActiveIndex(idx)} onClick={() => pick(u)}
                                    className={`px-4 py-2.5 cursor-pointer flex items-center justify-between gap-2 hover:bg-cloud-mist ${idx === activeIndex ? 'bg-cloud-mist' : value?.id === u.id ? 'bg-blue-50/50' : ''}`}>
                                    <div className="min-w-0">
                                        <div className="text-sm font-bold text-midnight-indigo flex items-center gap-2 flex-wrap">
                                            <span translate="no">{u.fullName}</span>
                                            {u.employeeCode && (
                                                <span data-ui-text="code" className="text-[10px] font-mono font-bold text-slate-blue bg-cloud-mist px-1.5 py-0.5 rounded border border-platinum-tint">{u.employeeCode}</span>
                                            )}
                                            {u.hasFaceProfile === false && (
                                                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">Chưa đăng ký khuôn mặt</span>
                                            )}
                                        </div>
                                        <div className="text-xs text-slate-blue mt-0.5 break-all">{u.email}</div>
                                    </div>
                                    {value?.id === u.id && <Check className="w-4 h-4 text-action-blue shrink-0" />}
                                </div>
                            ))}
                            {(loading || hasMore) && (
                                <div className="px-4 py-2 text-center text-[11px] text-slate-blue flex items-center justify-center gap-1.5">
                                    {loading ? <><Loader2 className="w-3 h-3 animate-spin" /> Đang tải thêm...</> : 'Cuộn để tải thêm'}
                                </div>
                            )}
                            {total != null && (
                                <div className="sticky bottom-0 px-4 py-1.5 text-center text-[11px] text-slate-blue bg-cloud-mist border-t border-platinum-tint">
                                    {users.length}/{total} người khớp "{q}"
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
};

export default UserSearchPicker;
