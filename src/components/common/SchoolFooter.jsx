import { useRef, useState } from 'react';
import { ArrowUp, MapPin, MessageSquare, Phone, SquarePen } from 'lucide-react';
import SimpleModal from './SimpleModal';
import { FaFacebookF, FaLinkedinIn, FaTiktok, FaInstagram, FaYoutube, FaFacebookMessenger, FaDiscord, FaWhatsapp } from 'react-icons/fa';
import './SchoolFooter.css';

const socialLinks = [
    { label: 'Facebook UEL', href: 'https://www.facebook.com/uel.edu.vn', Icon: FaFacebookF },
    { label: 'LinkedIn UEL', href: 'https://www.linkedin.com/school/uel-vnuhcm', Icon: FaLinkedinIn },
    { label: 'TikTok UEL', href: 'https://www.tiktok.com/@uel.official', Icon: FaTiktok },
    { label: 'Instagram UEL', href: 'https://www.instagram.com/uel_vnuhcm/', Icon: FaInstagram },
    { label: 'YouTube UEL', href: 'https://www.youtube.com/c/UELChannel', Icon: FaYoutube },
];
const contactChannels = [
    { label: 'Messenger', Icon: FaFacebookMessenger },
    { label: 'Discord', Icon: FaDiscord },
    { label: 'WhatsApp', Icon: FaWhatsapp },
];

export default function SchoolFooter({ contactLinks = {} }) {
    const currentPage = typeof window !== 'undefined' ? window.location.href : '/';
    const resolvedContactLinks = {
        Messenger: 'https://m.me/uel.edu.vn',
        Discord: currentPage,
        WhatsApp: currentPage,
        ...contactLinks,
    };
    const footerRef = useRef(null);
    const [contactOpen, setContactOpen] = useState(false);
    const [channelsOpen, setChannelsOpen] = useState(false);
    const scrollToTop = () => {
        const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
        let parent = footerRef.current?.parentElement;
        while (parent) {
            if (/(auto|scroll)/.test(window.getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) {
                parent.scrollTo({ top: 0, behavior });
            }
            parent = parent.parentElement;
        }
        window.scrollTo({ top: 0, behavior });
    };
    const assets = `${process.env.PUBLIC_URL || ''}/assets`;
    return (
        <footer ref={footerRef} className="uel-school-footer">
            <div className="uel-school-footer__main" style={{ backgroundImage: `url("${assets}/uel-footer-bg.jpg")` }}>
                <div className="uel-school-footer__inner">
                    <h2>Thông tin liên hệ</h2>
                    <div className="uel-school-footer__contact">
                        <address>
                            <p>Số 669 Đỗ Mười, khu phố 3, phường Linh Xuân, TP.HCM</p>
                            <p>Điện thoại: <a href="tel:02837244555">(028) 3 7244 555</a></p>
                        </address>
                        <nav aria-label="Liên hệ nhà trường">
                            <a href="https://maps.app.goo.gl/2d2svyzaJML5vAXK6" target="_blank" rel="noopener noreferrer"><MapPin aria-hidden="true" />Sơ đồ đến trường</a>
                            <button type="button" onClick={() => setContactOpen(true)}><SquarePen aria-hidden="true" />Thông tin liên hệ</button>
                        </nav>
                    </div>
                    <div className="uel-school-footer__brand">
                        <a className="uel-school-footer__logo" href="https://uel.edu.vn" target="_blank" rel="noopener noreferrer" aria-label="Website Trường Đại học Kinh tế - Luật">
                            <img src={`${assets}/uel-footer-logo.svg`} alt="Đại học Quốc gia Thành phố Hồ Chí Minh — Trường Đại học Kinh tế - Luật" width="380" height="90" />
                        </a>
                        <div className="uel-school-footer__social">
                            <span>Theo dõi ngay</span>
                            <div>{socialLinks.map(({ label, href, Icon }) => (
                                <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label}><Icon aria-hidden="true" /></a>
                            ))}</div>
                        </div>
                    </div>
                </div>
            </div>
            <div className="uel-school-footer__copyright">Bản quyền © {new Date().getFullYear()} thuộc Trường Đại học Kinh tế - Luật, Đại học Quốc gia TP.HCM.</div>
            <nav className="uel-school-footer__quick" aria-label="Liên kết nhanh">
                <button type="button" onClick={scrollToTop} aria-label="Lên đầu trang" title="Lên đầu trang"><ArrowUp aria-hidden="true" /></button>
                <a className="uel-school-footer__quick-orange" href="https://maps.app.goo.gl/2d2svyzaJML5vAXK6" target="_blank" rel="noopener noreferrer" aria-label="Sơ đồ đến trường"><MapPin aria-hidden="true" /><span className="uel-school-footer__quick-label">Sơ đồ đến trường</span></a>
                <a className="uel-school-footer__quick-orange" href="tel:02837244555" aria-label="Gọi điện (028) 3 7244 555"><Phone aria-hidden="true" /><span className="uel-school-footer__quick-label">(028) 3 7244 555</span></a>
                <div
                    className={`uel-school-footer__quick-contact${channelsOpen ? ' is-open' : ''}`}
                    onMouseEnter={() => setChannelsOpen(true)}
                    onMouseLeave={() => setChannelsOpen(false)}
                    onBlur={event => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setChannelsOpen(false);
                    }}
                    onKeyDown={event => {
                        if (event.key === 'Escape') setChannelsOpen(false);
                    }}
                >
                    <button type="button" onClick={() => setChannelsOpen(open => !open)} aria-label="Kênh liên hệ" aria-expanded={channelsOpen} aria-controls="uel-footer-contact-channels"><MessageSquare aria-hidden="true" /></button>
                    <div id="uel-footer-contact-channels" className="uel-school-footer__quick-channels" hidden={!channelsOpen}>
                        {contactChannels.map(({ label, Icon }) => resolvedContactLinks[label] ? (
                            <a key={label} href={resolvedContactLinks[label]} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}><Icon aria-hidden="true" /></a>
                        ) : (
                            <button key={label} type="button" aria-label={label} disabled title={`${label}: chưa có đường dẫn liên hệ`}><Icon aria-hidden="true" /></button>
                        ))}
                    </div>
                </div>
            </nav>
            <SimpleModal isOpen={contactOpen} title="Thông tin liên hệ" onClose={() => setContactOpen(false)} size="sm">
                <div className="space-y-3 text-sm text-midnight-indigo">
                    <p className="font-semibold">Trường Đại học Kinh tế - Luật</p>
                    <p>Số 669 Đỗ Mười, khu phố 3, phường Linh Xuân, TP.HCM</p>
                    <p>Điện thoại: <a href="tel:02837244555" className="font-semibold underline">(028) 3 7244 555</a></p>
                    <a href="https://maps.app.goo.gl/2d2svyzaJML5vAXK6" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold underline"><MapPin className="w-4 h-4" aria-hidden="true" />Sơ đồ đến trường</a>
                </div>
            </SimpleModal>
        </footer>
    );
}
