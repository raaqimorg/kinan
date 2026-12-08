import { AstroPWAIntegration } from '@vite-pwa/astro';
import { defineConfig, fontProviders } from 'astro/config';

const ARABIC_RANGE =
  'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC,U+102E0-102FB,U+10E60-10E7E,U+10EC2-10EC4,U+10EFC-10EFF,U+1EE00-1EE03,U+1EE05-1EE1F,U+1EE21-1EE22,U+1EE24,U+1EE27,U+1EE29-1EE32,U+1EE34-1EE37,U+1EE39,U+1EE3B,U+1EE42,U+1EE47,U+1EE49,U+1EE4B,U+1EE4D-1EE4F,U+1EE51-1EE52,U+1EE54,U+1EE57,U+1EE59,U+1EE5B,U+1EE5D,U+1EE5F,U+1EE61-1EE62,U+1EE64,U+1EE67-1EE6A,U+1EE6C-1EE72,U+1EE74-1EE77,U+1EE79-1EE7C,U+1EE7E,U+1EE80-1EE89,U+1EE8B-1EE9B,U+1EEA1-1EEA3,U+1EEA5-1EEA9,U+1EEAB-1EEBB,U+1EEF0-1EEF1';

const LATIN_RANGE =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

const markaziFile = (subset: 'arabic' | 'latin'): string =>
  `@fontsource/markazi-text/files/markazi-text-${subset}-600-normal.woff2`;

const plexFile = (subset: 'arabic' | 'latin', weight: 400 | 600): string =>
  `@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-${subset}-${weight}-normal.woff2`;

export default defineConfig({
  site: 'https://kinan.raaqim.org',
  output: 'static',
  integrations: [
    AstroPWAIntegration({
      strategies: 'generateSW',
      registerType: 'prompt',
      injectRegister: false,
      manifest: false,
      filename: 'sw.js',
      generateSW: {
        globPatterns: ['_astro/**/*.{js,css,woff2}', 'favicon.svg'],
        navigateFallback: null,
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && ['/', '/send/', '/open/'].includes(url.pathname),
            handler: 'NetworkFirst',
            options: { cacheName: 'kinan-pages' },
          },
        ],
      },
    }),
  ],
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'IBM Plex Sans Arabic',
      cssVariable: '--font-plex',
      fallbacks: ['system-ui', 'sans-serif'],
      optimizedFallbacks: false,
      options: {
        variants: [
          {
            src: [plexFile('arabic', 400)],
            weight: 400,
            style: 'normal',
            display: 'optional',
            unicodeRange: [ARABIC_RANGE],
          },
          {
            src: [plexFile('arabic', 600)],
            weight: 600,
            style: 'normal',
            display: 'optional',
            unicodeRange: [ARABIC_RANGE],
          },
          {
            src: [plexFile('latin', 400)],
            weight: 400,
            style: 'normal',
            display: 'optional',
            unicodeRange: [LATIN_RANGE],
          },
          {
            src: [plexFile('latin', 600)],
            weight: 600,
            style: 'normal',
            display: 'optional',
            unicodeRange: [LATIN_RANGE],
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Markazi Text',
      cssVariable: '--font-markazi',
      fallbacks: ['serif'],
      optimizedFallbacks: false,
      options: {
        variants: [
          {
            src: [markaziFile('arabic')],
            weight: 600,
            style: 'normal',
            display: 'optional',
            unicodeRange: [ARABIC_RANGE],
          },
          {
            src: [markaziFile('latin')],
            weight: 600,
            style: 'normal',
            display: 'optional',
            unicodeRange: [LATIN_RANGE],
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Cascadia Mono',
      cssVariable: '--font-cascadia',
      fallbacks: ['ui-monospace', 'monospace'],
      optimizedFallbacks: false,
      options: {
        variants: [
          {
            src: ['@fontsource/cascadia-mono/files/cascadia-mono-latin-400-normal.woff2'],
            weight: 400,
            style: 'normal',
            display: 'optional',
            unicodeRange: [LATIN_RANGE],
          },
        ],
      },
    },
  ],
});
