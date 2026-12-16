// Dịch toàn trang khi chọn EN mà không phải sửa từng component:
// dò mọi text node + thuộc tính (placeholder, title, aria-label, alt) trên DOM, thay câu tiếng Việt bằng bản dịch
// trong từ điển (en.auto.json sinh từ mã nguồn + en.js viết tay). Chỉ đổi nodeValue/thuộc tính của node có sẵn,
// không thêm/bớt node, nên React vẫn cập nhật bình thường. Quay về VI thì trả lại đúng chữ gốc.
// Không dịch vùng gắn translate="no" / .notranslate, ô nhập liệu và vùng contenteditable.

const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT', 'CODE', 'PRE']);
const SKIP_SELECTOR = '[translate="no"], .notranslate, [contenteditable="true"], [contenteditable=""]';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => s.replace(/\s+/g, ' ').trim();

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE_WORDS = [
    [/chủ nhật/giu, 'Sunday'], [/thứ hai/giu, 'Monday'], [/thứ ba/giu, 'Tuesday'], [/thứ tư/giu, 'Wednesday'],
    [/thứ năm/giu, 'Thursday'], [/thứ sáu/giu, 'Friday'], [/thứ bảy/giu, 'Saturday'],
    [/tháng (\d{1,2})/giu, (m, n) => MONTHS[Number(n) - 1] ?? m],
    [/(^|\s)lúc(?=\s)/gu, '$1at'],
];

export const createTranslator = ({ statics = {}, templates = [] } = {}) => {
    const dict = new Map();
    Object.entries(statics).forEach(([vi, en]) => { if (en) dict.set(norm(vi), en); });
    // Vài chữ tiếng Việt không dấu ("Sau") — vẫn dịch nếu khớp nguyên văn.
    const plainKeys = new Set([...dict.keys()].filter((k) => !VI.test(k)));
    // Mẫu có chỗ chèn: "Hiển thị {0}–{1} / {2} tòa nhà" → regex. Mẫu nhiều chữ cố định thử trước (cụ thể hơn).
    const compiled = templates
        .filter(([vi, en]) => vi && en)
        .map(([vi, en]) => {
            const key = norm(vi);
            const order = [];
            const pieces = key.split(/(\{\d+\})/);
            const src = pieces.map((part, i) => {
                const m = part.match(/^\{(\d+)\}$/);
                // Chỗ chèn ở cuối câu thường là phần đuôi tùy chọn (`...buổi)${extra ? ' · …' : ''}`) → cho phép rỗng.
                const tail = i === pieces.length - 2 && pieces[i + 1] === '';
                if (m) { order.push(Number(m[1])); return tail ? '([\\s\\S]*?)' : '([\\s\\S]+?)'; }
                return escapeRe(part);
            }).join('');
            return { re: new RegExp(`^${src}$`), order, en, weight: key.replace(/\{\d+\}/g, '').length };
        })
        .sort((a, b) => b.weight - a.weight);

    // Dự phòng: tách theo số / dấu câu rồi dịch từng đoạn chữ ("Nhân sự (1077)" → "Staff (1077)").
    // Chỉ nhận khi mọi đoạn tiếng Việt đều có bản dịch.
    const SPLIT = /(\s*[()[\]:;,·•|/–—→←+=%#…!?"“”‘’]+\s*|\s*\d[\d.,:/%]*|\s+-\s+)/;
    const translateSegments = (core) => {
        const parts = core.split(SPLIT);
        if (parts.length < 2) return null;
        let changed = false;
        const outParts = parts.map((part) => {
            if (!part || !VI.test(part)) return part;
            const lead = part.match(/^\s*/)[0];
            const trail = part.match(/\s*$/)[0];
            const tv = lookupNoSplit(norm(part));
            if (tv == null) return null;
            changed = true;
            return lead + tv + trail;
        });
        return changed && !outParts.includes(null) ? outParts.join('') : null;
    };

    // Đường dẫn "Tòa › Tầng › Khu vực": dịch từng đoạn như một câu riêng ("Khối A1 – Tầng trệt" → "Block A1 – Ground floor").
    const translatePath = (core) => {
        if (!core.includes('›')) return null;
        // Đoạn không dịch được (tên khu vực tự đặt) giữ nguyên, các đoạn còn lại vẫn dịch.
        let changed = false;
        const parts = core.split(/\s*›\s*/).map((p) => {
            const tv = VI.test(p) ? lookup(p) : null;
            if (tv == null) return p;
            changed = true;
            return tv;
        });
        return changed ? parts.join(' › ') : null;
    };

    // Ngày dạng chữ của toLocaleString('vi-VN'): "Thứ Hai, 8 tháng 12, 2026" → "Monday, 8 December, 2026".
    const translateDates = (core) => {
        let out = core;
        DATE_WORDS.forEach(([re, rep]) => { out = out.replace(re, rep); });
        if (out === core) return null;
        return VI.test(out) ? translateSegments(out) : out;
    };

    const memo = new Map();
    let allowSplit = true;
    const lookupNoSplit = (core) => {
        const prev = allowSplit;
        allowSplit = false;
        try { return lookup(core); } finally { allowSplit = prev; }
    };
    const lookup = (core) => {
        const key = allowSplit ? core : `nosplit:${core}`;
        if (memo.has(key)) return memo.get(key);
        let out = dict.get(core);
        if (out === undefined) {
            out = null;
            for (const t of compiled) {
                const m = core.match(t.re);
                if (!m) continue;
                // Giá trị chèn còn tiếng Việt mà không dịch được ⇒ mẫu khớp nhầm (VD "{0} phút" nuốt cả câu dài).
                const values = [];
                const ok = t.order.every((idx, i) => {
                    const v = m[i + 1];
                    if (!VI.test(v)) { values[idx] = v; return true; }
                    const tv = lookupNoSplit(norm(v));
                    // Giữ khoảng trắng hai đầu của giá trị chèn (" · 2 buổi…" → " · 2 sessions…").
                    values[idx] = tv == null ? null : v.match(/^\s*/)[0] + tv + v.match(/\s*$/)[0];
                    return tv != null;
                });
                if (!ok) continue;
                out = t.en.replace(/\{(\d+)\}/g, (_, i) => values[Number(i)] ?? '');
                break;
            }
            if (out == null && allowSplit) out = translatePath(core) ?? translateSegments(core) ?? translateDates(core);
        }
        if (memo.size > 20000) memo.clear();
        memo.set(key, out);
        return out;
    };

    // Giữ khoảng trắng đầu/cuối của text node (JSX ghép "Tổng " + số).
    const translate = (raw) => {
        if (!raw) return null;
        const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
        const core = norm(m[2]);
        if (!VI.test(core) && !plainKeys.has(core)) return null;
        const out = lookup(core);
        return out == null ? null : m[1] + out + m[3];
    };
    return { translate, lookup, needs: (raw) => !!raw && (VI.test(raw) || plainKeys.has(norm(raw))) };
};

const skipped = (el) => !el || SKIP_TAGS.has(el.tagName) || !!el.closest(SKIP_SELECTOR);

export const createDomTranslator = (translator, root = document.documentElement) => {
    let active = false;
    const touched = new Set(); // node/element đã đổi, để trả lại khi về VI

    const doText = (node) => {
        const cur = node.nodeValue;
        if (node.__i18nEn === cur || !translator.needs(cur) || skipped(node.parentElement)) return;
        const out = translator.translate(cur);
        if (out == null || out === cur) return;
        node.__i18nVi = cur;
        node.__i18nEn = out;
        node.nodeValue = out;
        touched.add(node);
    };
    const doAttr = (el, name) => {
        const cur = el.getAttribute(name);
        const store = el.__i18nAttr || (el.__i18nAttr = {});
        if (!cur || store[name]?.en === cur || !translator.needs(cur) || skipped(el)) return;
        const out = translator.translate(cur);
        if (out == null || out === cur) return;
        store[name] = { vi: cur, en: out };
        el.setAttribute(name, out);
        touched.add(el);
    };
    const doTree = (n) => {
        if (n.nodeType === 3) { doText(n); return; }
        if (n.nodeType !== 1) return;
        ATTRS.forEach((a) => n.hasAttribute(a) && doAttr(n, a));
        const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let cur = walker.nextNode(); cur; cur = walker.nextNode()) {
            if (cur.nodeType === 3) doText(cur);
            else ATTRS.forEach((a) => cur.hasAttribute(a) && doAttr(cur, a));
        }
    };

    const observer = new MutationObserver((mutations) => {
        if (!active) return;
        for (const m of mutations) {
            if (m.type === 'characterData') doText(m.target);
            else if (m.type === 'attributes') doAttr(m.target, m.attributeName);
            else m.addedNodes.forEach(doTree);
        }
        // Bỏ node đã rời trang khỏi danh sách theo dõi.
        if (touched.size > 5000) touched.forEach((n) => { if (!n.isConnected) touched.delete(n); });
    });

    return {
        start() {
            if (active) return;
            active = true;
            doTree(root);
            observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
        },
        stop() {
            if (!active) return;
            active = false;
            observer.disconnect();
            touched.forEach((n) => {
                if (n.nodeType === 3) {
                    if (n.nodeValue === n.__i18nEn) n.nodeValue = n.__i18nVi;
                    delete n.__i18nEn;
                } else if (n.__i18nAttr) {
                    Object.entries(n.__i18nAttr).forEach(([a, v]) => { if (n.getAttribute(a) === v.en) n.setAttribute(a, v.vi); });
                    delete n.__i18nAttr;
                }
            });
            touched.clear();
        },
    };
};
