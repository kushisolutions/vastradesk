import { SITE_THEME } from './theme';

export const EDITORIAL_STYLES = `
:root {
  --vd-bg: ${SITE_THEME.pageBg};
  --vd-surface-alt: ${SITE_THEME.altSectionBg};
  --vd-footer-bg: ${SITE_THEME.footerBg};
  --vd-ink: ${SITE_THEME.ink};
  --vd-muted: ${SITE_THEME.muted};
  --vd-hairline: ${SITE_THEME.hairline};
  --vd-accent: ${SITE_THEME.accent};
  --vd-accent-hover: ${SITE_THEME.accentHover};
  --vd-accent-soft: ${SITE_THEME.accentSoftBg};
  --vd-accent-on-dark: ${SITE_THEME.accentOnDark};
  --vd-art-border: ${SITE_THEME.artFrameBorder};
}

html {
  scroll-behavior: smooth;
}

section[id] {
  scroll-margin-top: 84px;
}

.vd-reveal {
  opacity: 0;
  transform: translate3d(0, 14px, 0);
  transition:
    opacity 0.5s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity, transform;
}

.vd-reveal.is-visible {
  opacity: 1;
  transform: translate3d(0, 0, 0);
}

.vd-art-frame {
  background: var(--vd-bg);
  border-radius: 20px;
  overflow: hidden;
  border: 1px solid var(--vd-art-border);
}

.vd-art-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.vd-hero-dissolve {
  position: relative;
  background: #ffffff;
  -webkit-mask-image:
    radial-gradient(ellipse 82% 76% at 50% 50%, #000 52%, rgba(0, 0, 0, 0.35) 76%, transparent 98%);
  mask-image:
    radial-gradient(ellipse 82% 76% at 50% 50%, #000 52%, rgba(0, 0, 0, 0.35) 76%, transparent 98%);
}

.vd-hero-dissolve::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-shadow: inset 0 0 48px 28px #ffffff;
}

.vd-hero-dissolve img {
  width: 100%;
  height: auto;
  display: block;
  object-fit: contain;
  /* Blends pure/near-white paper tone cleanly into #FFFFFF */
  mix-blend-mode: multiply;
  /* Smoothly dissolves all 4 outer edges into the page background */
  -webkit-mask-image: radial-gradient(ellipse 84% 82% at 50% 50%, #000 66%, transparent 100%);
  mask-image: radial-gradient(ellipse 84% 82% at 50% 50%, #000 66%, transparent 100%);
}

a:focus-visible,
button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible {
  outline: 2px solid var(--vd-accent);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .vd-reveal,
  .vd-reveal.is-visible {
    opacity: 1 !important;
    transform: none !important;
    transition: none !important;
  }
}

@media print {
  .vd-reveal,
  .vd-reveal.is-visible {
    opacity: 1 !important;
    transform: none !important;
  }
  header.sticky {
    position: static !important;
  }
}
`;