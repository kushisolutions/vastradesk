import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { EDITORIAL_STYLES } from './styles';
import { HEADER_NAV, type PublicSitePageProps, type SectionId } from './types';
import { PublicHeader } from './Header';
import { SeasonalCelebration } from '../../events';
import { HeroSection, CapabilitiesRevealSection } from './HeroAndCapabilities';
import { PickupDropSection } from './PickupDropSection';
import { PricingSection, ContactAndAboutSection } from './WorkflowPricingContact';
import {
  PrivacyPolicySection,
  TermsSection,
  RefundPolicySection,
  PublicFooter,
} from './LegalAndFooter';

export const PublicSitePage: React.FC<PublicSitePageProps> = ({ pathname, onNavigate }) => {
  const cleanPath = useMemo(() => (pathname || '/').replace(/\/+$/, '') || '/', [pathname]);
  const isLegalPage = ['/privacy-policy', '/terms', '/refund-policy'].includes(cleanPath);
  const [activeSection, setActiveSection] = useState<SectionId>('home');
  const [selectedPlanForForm, setSelectedPlanForForm] = useState('Growth (₹1,499/mo)');

  useEffect(() => {
    if (isLegalPage) return;
    let rafId = 0;

    const evaluateSection = () => {
      rafId = 0;
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 48) {
        setActiveSection('contact');
        return;
      }
      const scrollMarker = window.scrollY + 140;
      const current = HEADER_NAV.reduce<SectionId>(
        (acc, item) => ((document.getElementById(item.id)?.offsetTop ?? Infinity) <= scrollMarker ? item.id : acc),
        'home',
      );
      setActiveSection(current);
    };

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(evaluateSection);
    };

    evaluateSection();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [isLegalPage]);

  const scrollToSection = (e: React.MouseEvent, id: SectionId) => {
    e.preventDefault();
    if (isLegalPage) { onNavigate(`/#${id}`); return; }
    const el = document.getElementById(id);
    if (el) {
      window.history.replaceState({}, '', id === 'home' ? '/' : `/#${id}`);
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection(id);
    }
  };

  const goRoute = (e: React.MouseEvent, target: string) => {
    e.preventDefault();
    onNavigate(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChoosePlan = (planLabel: string) => {
    setSelectedPlanForForm(planLabel);
    const el = document.getElementById('contact');
    if (el) {
      window.history.replaceState({}, '', '/#contact');
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection('contact');
    }
  };

  return (
    <div className="min-h-screen bg-white text-neutral-950 flex flex-col">
      <style>{EDITORIAL_STYLES}</style>
      {!isLegalPage && <SeasonalCelebration />}
      <PublicHeader isLegalPage={isLegalPage} activeSection={activeSection} onScrollTo={scrollToSection} onGoRoute={goRoute} />
      <main className="flex-1 bg-white">
        {isLegalPage ? (
          <div>
            <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8">
              <a href="/" onClick={(e) => goRoute(e, '/')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vd-accent)]">
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to VastraDesk Home</span>
              </a>
            </div>
            {cleanPath === '/privacy-policy' && <PrivacyPolicySection />}
            {cleanPath === '/terms' && <TermsSection />}
            {cleanPath === '/refund-policy' && <RefundPolicySection />}
          </div>
        ) : (
          <div>
            <HeroSection onScrollTo={scrollToSection} onGoRoute={goRoute} />
            <CapabilitiesRevealSection />
            <PickupDropSection
              onOpenPickup={(e) => goRoute(e, '/pickup')}
              onRequestDemo={(e) => scrollToSection(e, 'contact')}
            />
            <PricingSection onSelectPlan={handleChoosePlan} />
            <ContactAndAboutSection preselectedPlan={selectedPlanForForm} />
          </div>
        )}
      </main>
      <PublicFooter onScrollTo={scrollToSection} onGoRoute={goRoute} />
    </div>
  );
};

export default PublicSitePage;