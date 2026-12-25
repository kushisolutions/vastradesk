export type LegalRoute = '/privacy-policy' | '/terms' | '/refund-policy';
export type SectionId = 'home' | 'features' | 'workflow' | 'pricing' | 'about' | 'contact';

export interface PublicSitePageProps {
  pathname: string;
  onNavigate: (path: string) => void;
}

export const SUPPORT_EMAIL_LABEL = 'support@vastradesk.co.in';
export const SUPPORT_EMAIL_HREF = 'mailto:support@vastradesk.co.in';
export const ONBOARDING_API_URL = 'https://api.vastradesk.co.in/v1/public/onboarding-inquiry';

export const HEADER_NAV: Array<{ id: SectionId; label: string }> = [
  { id: 'features', label: 'Capabilities' },
  { id: 'workflow', label: 'How It Works' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
];

export const FOOTER_PLATFORM_LINKS: Array<{ id: SectionId; label: string }> = [
  { id: 'features', label: 'Capabilities' },
  { id: 'workflow', label: 'How It Works' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
];

export const LEGAL_LINKS: Array<{ path: LegalRoute; label: string }> = [
  { path: '/privacy-policy', label: 'Privacy Policy' },
  { path: '/terms', label: 'Terms & Conditions' },
  { path: '/refund-policy', label: 'Refund & Cancellation Policy' },
];

export const WA_ADDON_PACKS_DISPLAY = [
  { price: '₹100', messages: '300 msgs' },
  { price: '₹200', messages: '650 msgs' },
  { price: '₹300', messages: '1,050 msgs' },
] as const;

export const STORE_IMAGES = {
  heroStore: '/images/hero-store.png',
  intakePos: '/images/cap-intake.png',
  rackSlots: '/images/cap-racks.png',
  whatsappAlert: '/images/cap-whatsapp.png',
  catalogRates: '/images/cap-catalog.png',
  conditionPhotos: '/images/cap-photos.png',
  teamRoles: '/images/cap-roles.png',
} as const;

export const SECTION_NAV: Array<{ id: SectionId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'features', label: 'Capabilities' },
  { id: 'workflow', label: 'How It Works' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
];