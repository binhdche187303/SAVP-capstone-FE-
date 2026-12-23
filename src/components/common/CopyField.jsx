import { useRef, useState } from 'react';
import { Copy } from 'lucide-react';

/** Ô chỉ đọc kèm nút chép. label, copyLabel: tên của ô và của nút cho trình đọc màn hình. */
const CopyField = ({ label, copyLabel, value }) => {
    const inputRef = useRef(null);
    const [state, setState] = useState('');
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setState('done');
        } catch {
            // Trang mở bằng http thì không có clipboard: chép bằng cách cũ.
            inputRef.current?.focus();
            inputRef.current?.select();
            let copied = false;
            try { copied = document.execCommand('copy'); } catch { /* trình duyệt đã bỏ lệnh này */ }
            setState(copied ? 'done' : 'manual');
        }
    };
    return (
        <div className="space-y-1">
            <div className="flex gap-2">
                <input ref={inputRef} readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()}
                    className="flex-1 min-w-0 h-10 px-3 border border-platinum-tint rounded-xl text-xs font-mono bg-cloud-mist text-midnight-indigo" />
                <button type="button" onClick={copy} aria-label={copyLabel} className="shrink-0 inline-flex items-center gap-1 px-3 rounded-xl border border-platinum-tint bg-white text-xs font-semibold text-midnight-indigo hover:bg-cloud-mist">
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" /> {state === 'done' ? 'Đã chép' : 'Chép'}
                </button>
            </div>
            {state === 'manual' && <p className="text-xs text-amber-700">Không chép tự động được. Chọn chữ trong ô rồi chép.</p>}
        </div>
    );
};

export default CopyField;
