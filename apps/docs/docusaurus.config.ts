import type { Options, ThemeConfig } from '@docusaurus/preset-classic';
import type { Config } from '@docusaurus/types';

const presetOptions = {
  docs: {
    path: '../../docs',
    routeBasePath: '/',
    numberPrefixParser: false,
  },
  blog: false,
} satisfies Options;

export default {
  title: 'React NestJS Boilerplate',
  url: 'http://localhost:3100',
  baseUrl: '/',
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: {
    format: 'detect',
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
      onBrokenMarkdownImages: 'throw',
    },
  },
  themes: ['@docusaurus/theme-mermaid'],
  // Written by Pagefind after the build.
  stylesheets: ['/pagefind/pagefind-component-ui.css'],
  scripts: [{ src: '/pagefind/pagefind-component-ui.js', type: 'module' }],
  presets: [['classic', presetOptions]],
  themeConfig: {
    colorMode: { respectPrefersColorScheme: true },
    navbar: { title: 'Docs' },
  } satisfies ThemeConfig,
} satisfies Config;
