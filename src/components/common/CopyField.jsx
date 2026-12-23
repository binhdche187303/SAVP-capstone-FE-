import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

const DONE_MS = 3000;

/** Ô chỉ đọc kèm nút chép. label, copyLabel: tên của ô và của nút cho trình đọc màn hình. */
const CopyField = ({ label, copyLabel, value }) => {
    const inputRef = useRef(null);
    const [state, setState] = useState('');
    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);
    const showDone = () => {
        clearTimeout(timer.current);
        setState('done');
        timer.current = setTimeout(() => setState(''), DONE_MS);
    };
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            showDone();
        } catch {
            // Trang mở bằng http thì không có clipboard: chép bằng cách cũ.
            inputRef.current?.focus();
            inputRef.current?.select();
            let copied = false;
            try { copied = document.execCommand('copy'); } catch { /* trình duyệt đã bỏ lệnh này */ }
            if (copied) showDone();
            else setState('manual');
        }
    };
    const done = state === 'done';
    return (
        <div className="space-y-1">
            <div className="flex gap-2">
                <input ref={inputRef} readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()}
                    className={`flex-1 min-w-0 h-10 px-3 border rounded-xl text-xs font-mono bg-cloud-mist text-midnight-indigo ${done ? 'border-emerald-600' : 'border-platinum-tint'}`} />
                <button type="button" onClick={copy} aria-label={copyLabel} className={`shrink-0 min-w-[116px] inline-flex items-center justify-center gap-1 px-3 rounded-xl border text-xs font-semibold transition-colors ${done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-platinum-tint bg-white text-midnight-indigo hover:bg-cloud-mist'}`}>
                    {done ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />} {done ? 'Đã sao chép' : 'Chép'}
                </button>
            </div>
            <span role="status" className="sr-only">{done ? 'Đã sao chép' : ''}</span>
            {state === 'manual' && <p className="text-xs text-amber-700">Không chép tự động được. Chọn chữ trong ô rồi chép.</p>}
        </div>
    );
};

export default CopyField;
