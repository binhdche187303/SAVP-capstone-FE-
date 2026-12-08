import { useTranslation } from 'react-i18next';

// Dịch một đoạn chữ tiếng Việt: <Tr>{item.label}</Tr>. Không có bản dịch → giữ nguyên.
const Tr = ({ children }) => {
    const { t } = useTranslation();
    return typeof children === 'string' ? t(children) : children;
};

export default Tr;
