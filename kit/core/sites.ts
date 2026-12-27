// The Pterodactyl-China sites and the menus of their shared top bar.
// Kept in sync with pterodactyl-china/documentation so every site in the
// ecosystem links to the same places.
import { t } from '../../lib/i18n';
import { siteHref } from '../../lib/site';
import { HUES } from '../hues';

export type SiteId = 'www' | 'docs' | 'eggs' | 'marketplace';

export const SITES: Record<SiteId, { label: string; origin: string; home: string }> = {
  www: { label: 'pterodactyl.top', origin: 'https://pterodactyl.top', home: '/' },
  docs: { label: t('menu_docs'), origin: 'https://docs.pterodactyl.top', home: '/' },
  eggs: { label: t('nav_eggs'), origin: 'https://eggs.pterodactyl.top', home: '/' },
  marketplace: { label: t('menu_marketplace'), origin: 'https://pterodactyl.io', home: '/marketplace' },
};

export const GITHUB_URL = 'https://github.com/pterodactyl-china';
export const FORUM_URL = 'https://bbs.pterodactyl.top/';
export const QQ_URL = 'https://pd.qq.com/s/6zt1zz145';
export const AFDIAN_URL = 'https://afdian.tv/a/vlssu';

/** A path on one of the sites, or (without `site`) a full URL to another service. */
export interface NavLink {
  label: string;
  site?: SiteId;
  href: string;
  /** a section colour, shown as a dot before the label */
  hue?: string;
}

export interface NavGroup {
  title: string;
  /** a status light and its word, for a release line */
  status?: { dot: 'is-running' | 'is-warning'; label: string };
  links: NavLink[];
}

export interface NavMenu {
  id: 'docs' | 'eggs' | 'marketplace' | 'community';
  label: string;
  hue: string;
  /** the site this menu is, so its item shows as current there */
  site?: SiteId;
  /** the large link at the start of the menu */
  feature: NavLink & { text: string; host: string };
  groups: NavGroup[];
}

export const MENUS: NavMenu[] = [
  {
    id: 'docs',
    label: t('menu_docs'),
    hue: HUES.blue,
    site: 'docs',
    feature: {
      label: t('feature_docs'),
      text: t('feature_docs_text'),
      site: 'docs',
      href: '/',
      host: 'docs.pterodactyl.top',
    },
    groups: [
      {
        title: '2.0',
        status: { dot: 'is-running', label: t('status_stable') },
        links: [
          { label: t('link_install_panel'), site: 'docs', href: '/v2/panel/getting-started' },
          { label: t('link_upgrade_from_v1'), site: 'docs', href: '/v2/upgrading/upgrading-from-v1' },
          { label: t('link_extensions'), site: 'docs', href: '/v2/extensions' },
          { label: t('link_api_reference'), site: 'docs', href: '/v2/api' },
        ],
      },
      {
        title: '1.x',
        status: { dot: 'is-running', label: t('status_old_version') },
        links: [
          { label: t('link_install_panel'), site: 'docs', href: '/v1/panel/getting-started' },
          { label: t('link_install_wings'), site: 'docs', href: '/v1/wings/installing' },
          { label: t('link_troubleshooting'), site: 'docs', href: '/v1/panel/troubleshooting' },
          { label: t('link_api_reference'), site: 'docs', href: '/v1/api' },
        ],
      },
    ],
  },
  {
    id: 'eggs',
    label: t('menu_eggs'),
    hue: HUES.emerald,
    site: 'eggs',
    feature: {
      label: t('feature_eggs'),
      text: t('feature_eggs_text'),
      site: 'eggs',
      href: '/',
      host: 'eggs.pterodactyl.top',
    },
    groups: [
      {
        title: t('group_browse'),
        links: [
          { label: t('category_games'), site: 'eggs', href: '/eggs/games/', hue: HUES.emerald },
          { label: t('category_applications'), site: 'eggs', href: '/eggs/applications/', hue: HUES.violet },
          { label: t('category_generic'), site: 'eggs', href: '/eggs/generic/', hue: HUES.amber },
          { label: t('request_an_egg'), site: 'eggs', href: '/request/' },
        ],
      },
      {
        title: t('group_popular'),
        links: [
          { label: t('link_minecraft_paper'), site: 'eggs', href: '/egg/games-paper/' },
          { label: t('link_counter_strike_2'), site: 'eggs', href: '/egg/games-counter-strike-2/' },
          { label: t('link_valheim'), site: 'eggs', href: '/egg/games-valheim/' },
          { label: t('link_palworld'), site: 'eggs', href: '/egg/games-palworld/' },
        ],
      },
    ],
  },
  {
    id: 'marketplace',
    label: t('menu_marketplace'),
    hue: HUES.violet,
    site: 'marketplace',
    feature: {
      label: t('feature_marketplace'),
      text: t('feature_marketplace_text'),
      site: 'marketplace',
      href: '/marketplace',
      host: 'pterodactyl.io/marketplace',
    },
    groups: [
      {
        title: t('group_panel_2'),
        status: { dot: 'is-running', label: t('status_stable') },
        links: [
          { label: t('link_all_extensions'), site: 'marketplace', href: '/marketplace' },
          { label: t('link_free_extensions'), site: 'marketplace', href: '/marketplace?price=free' },
          { label: t('link_your_purchases'), site: 'marketplace', href: '/marketplace?view=purchases' },
        ],
      },
      {
        title: t('group_guides'),
        links: [
          { label: t('link_install_extension'), site: 'docs', href: '/v2/extensions' },
          { label: t('link_build_extension'), site: 'docs', href: '/v2/extensions/building' },
          { label: t('link_extension_reference'), site: 'docs', href: '/v2/extensions/reference' },
        ],
      },
    ],
  },
  {
    id: 'community',
    label: t('menu_community'),
    hue: HUES.amber,
    feature: {
      label: t('feature_community'),
      text: t('feature_community_text'),
      href: FORUM_URL,
      host: 'bbs.pterodactyl.top',
    },
    groups: [
      {
        title: t('group_code'),
        links: [
          { label: t('link_panel'), href: 'https://github.com/pterodactyl-china/panel' },
          { label: t('link_wings'), href: 'https://github.com/pterodactyl-china/wings' },
          { label: t('link_all_repositories'), href: GITHUB_URL },
          { label: t('link_report_security'), href: 'https://github.com/pterodactyl-china/panel/security' },
        ],
      },
      {
        title: t('group_exchange'),
        links: [
          { label: t('link_community_forum'), href: FORUM_URL },
          { label: t('link_qq_channel'), href: QQ_URL },
        ],
      },
      {
        title: t('group_project'),
        links: [
          { label: t('link_about'), site: 'docs', href: '/v2/project/about' },
          { label: t('link_community_standards'), site: 'docs', href: '/v2/project/community' },
          { label: t('link_sponsor'), href: AFDIAN_URL },
        ],
      },
    ],
  },
];

/** A link's address as seen from `from`: a path on one of the sites, or a full URL to another service. */
export function resolveHref(link: Pick<NavLink, 'site' | 'href'>, from: SiteId): string {
  if (!link.site) return link.href;
  const origin = SITES[link.site].origin;
  return origin === SITES[from].origin ? siteHref(link.href) : origin + link.href;
}
