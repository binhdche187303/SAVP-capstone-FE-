import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { rankByQuery } from '../../utils/searchRank';

const MAX_SHOWN = 100;

/**
 * Ô chọn một giá trị có gõ để lọc (không dấu, xếp khớp đầu lên trước). Dùng cho danh sách dài
 * (cán bộ, đơn vị, lớp…). options: [{ value, label }]; value '' = chưa chọn / "Tất cả".
 * resetAfterSelect: chọn xong xoá ô (kiểu "thêm người nhận").
 * inlineList: danh sách nằm trong luồng trang (dùng trong modal có overflow-hidden để không bị cắt).
 */
const SearchSelect = ({ id, value = '', options = [], onChange, placeholder = 'Gõ để tìm…', emptyLabel, resetAfterSelect = false, inlineList = false, className = '', disabled = false }) => {
    const listId = useId();
    const boxRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const selected = options.find((o) => String(o.value) === String(value));

    useEffect(() => {
        if (!open) return undefined;
        const close = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);

    const matches = useMemo(() => rankByQuery(options, query), [options, query]);
    const shown = matches.slice(0, MAX_SHOWN);
    useEffect(() => { setActive(0); }, [query, open]);

    const pick = (next) => {
        onChange?.(next);
        setQuery('');
        setOpen(false);
    };

    const onKeyDown = (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, shown.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
        else if (e.key === 'Enter') { if (open && shown[active]) { e.preventDefault(); pick(shown[active].value); } }
        else if (e.key === 'Escape') { setOpen(false); setQuery(''); }
    };

    const display = open ? query : (resetAfterSelect ? '' : selected?.label || '');

    return (
        <div ref={boxRef} className={`relative ${className}`}>
            <input
                id={id}
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                autoComplete="off"
                disabled={disabled}
                value={display}
                placeholder={selected && !resetAfterSelect ? selected.label : (emptyLabel || placeholder)}
                onFocus={() => setOpen(true)}
                onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
                onKeyDown={onKeyDown}
                className="w-full rounded-xl border border-platinum-tint bg-white px-3 py-2 pr-14 text-sm text-midnight-indigo focus:border-action-blue focus:outline-none disabled:opacity-60"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 text-slate-blue">
                {!resetAfterSelect && value && !disabled && (
                    <button type="button" aria-label="Bỏ chọn" onClick={() => pick('')} className="p-0.5 hover:text-action-blue"><X className="h-3.5 w-3.5" /></button>
                )}
                <ChevronDown className="h-4 w-4 pointer-events-none" aria-hidden="true" />
            </div>
            {open && (
                <ul id={listId} role="listbox" className={`${inlineList ? 'relative' : 'absolute z-50'} mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-platinum-tint bg-white py-1 shadow-lg`}>
                    {emptyLabel && !query && (
                        <li><button type="button" role="option" aria-selected={!value} onMouseDown={(e) => e.preventDefault()} onClick={() => pick('')}
                            className="block w-full px-3 py-1.5 text-left text-sm text-slate-blue hover:bg-cloud-mist">{emptyLabel}</button></li>
                    )}
                    {shown.map((o, i) => (
                        <li key={o.value}>
                            <button type="button" role="option" aria-selected={String(o.value) === String(value)}
                                onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}
                                className={`block w-full px-3 py-1.5 text-left text-sm text-midnight-indigo ${i === active ? 'bg-cloud-mist' : ''} ${String(o.value) === String(value) ? 'font-semibold' : ''}`}>
                                {o.label}
                            </button>
                        </li>
                    ))}
                    {!shown.length && <li className="px-3 py-1.5 text-sm text-slate-blue">Không có kết quả phù hợp</li>}
                    {matches.length > MAX_SHOWN && <li className="px-3 py-1.5 text-[11px] text-slate-blue">{`Còn ${matches.length - MAX_SHOWN} kết quả — gõ thêm để thu hẹp.`}</li>}
                </ul>
            )}
        </div>
    );
};

export default SearchSelect;
