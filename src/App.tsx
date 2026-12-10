import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { BorrowerSessionProvider } from './contexts/BorrowerSessionContext';
import { AuthProvider } from './contexts/AuthContext';
import Header from './components/layout/Header';
import Footer from './components/layout/Footer';
import HomePage from './pages/HomePage';
import LandingPage from './pages/LandingPage';
import RatesPage from './pages/RatesPage';
import CalculatorsPage from './pages/CalculatorsPage';
import LearnPage from './pages/LearnPage';
import ArticlePage from './pages/ArticlePage';
import ReviewsPage from './pages/ReviewsPage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsOfUsePage from './pages/TermsOfUsePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './components/RegisterPage';
import MyLoanPage from './pages/MyLoanPage';
import VestaOpsPage from './pages/internal/VestaOpsPage';
import MarketPulsePage from './pages/MarketPulsePage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import { APPLY_URL } from './lib/applyUrl';

function RedirectToApply() {
  useEffect(() => {
    window.location.replace(APPLY_URL);
  }, []);
  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="min-h-screen">{children}</main>
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
    <BorrowerSessionProvider>
      <ScrollToTop />
      <Routes>
        <Route path="/start" element={<RedirectToApply />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/apply" element={<RedirectToApply />} />
        <Route path="/dashboard" element={<MyLoanPage />} />
        <Route path="/my-loan" element={<MyLoanPage />} />
        <Route path="/ops/uff-vesta-sync" element={<VestaOpsPage />} />

        <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
        <Route path="/buy" element={<PublicLayout><LandingPage intent="buy" /></PublicLayout>} />
        <Route path="/refinance" element={<PublicLayout><LandingPage intent="refi" /></PublicLayout>} />
        <Route path="/equity" element={<PublicLayout><LandingPage intent="equity" /></PublicLayout>} />
        <Route path="/rates" element={<PublicLayout><RatesPage /></PublicLayout>} />
        <Route path="/calculators" element={<PublicLayout><CalculatorsPage /></PublicLayout>} />
        <Route path="/learn" element={<PublicLayout><LearnPage /></PublicLayout>} />
        <Route path="/learn/market-pulse" element={<PublicLayout><MarketPulsePage /></PublicLayout>} />
        <Route path="/learn/fixed-vs-adjustable" element={<Navigate to="/learn" replace />} />
        <Route path="/learn/:slug" element={<PublicLayout><ArticlePage /></PublicLayout>} />
        <Route path="/products" element={<PublicLayout><ReviewsPage /></PublicLayout>} />
        <Route path="/reviews" element={<PublicLayout><ReviewsPage /></PublicLayout>} />
        <Route path="/about" element={<PublicLayout><AboutPage /></PublicLayout>} />
        <Route path="/contact" element={<PublicLayout><ContactPage /></PublicLayout>} />
        <Route path="/privacy-policy" element={<PublicLayout><PrivacyPolicyPage /></PublicLayout>} />
        <Route path="/terms-of-use" element={<PublicLayout><TermsOfUsePage /></PublicLayout>} />

        <Route path="*" element={<PublicLayout><HomePage /></PublicLayout>} />
      </Routes>
    </BorrowerSessionProvider>
    </AuthProvider>
  );
}
