import AppTypography from "./components/common/AppTypography";
import ToastContainer from "./components/common/ToastContainer";
import NotificationBanner from "./components/common/NotificationBanner";
import AllRouter from "./routers/AllRouter";
import ForcePasswordChangeGate from "./components/auth/ForcePasswordChangeGate";
import BiometricConsentGate from "./components/privacy/BiometricConsentGate";
import { UiConfigProvider } from "./context/UiConfigContext";

// Handle auth expiry globally — full reload to /login clears all stale state
window.addEventListener('auth-expired', () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    window.location.replace('/login');
});

function App() {
  return (
    <UiConfigProvider>
      <AppTypography />
      <AllRouter />
      <ToastContainer />
      <NotificationBanner />
      <ForcePasswordChangeGate />
      <BiometricConsentGate />
    </UiConfigProvider>
  );
}

export default App;
