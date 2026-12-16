import arrowLeft from './assets/icons/arrow-left.svg?raw';
import blender from './assets/icons/blender.svg?raw';
import check from './assets/icons/check.svg?raw';
import cherry from './assets/icons/cherry.svg?raw';
import exclamation from './assets/icons/circle-exclamation-point.svg?raw';
import question from './assets/icons/circle-question-mark.svg?raw';
import cupSoda from './assets/icons/cup-soda.svg?raw';
import droplet from './assets/icons/droplet.svg?raw';
import droplets from './assets/icons/droplets.svg?raw';
import dumbbell from './assets/icons/dumbbell.svg?raw';
import flame from './assets/icons/flame.svg?raw';
import image from './assets/icons/image.svg?raw';
import info from './assets/icons/info.svg?raw';
import layoutGrid from './assets/icons/layout-grid.svg?raw';
import leaf from './assets/icons/leaf.svg?raw';
import lightbulb from './assets/icons/lightbulb.svg?raw';
import milk from './assets/icons/milk.svg?raw';
import minus from './assets/icons/minus.svg?raw';
import nut from './assets/icons/nut.svg?raw';
import plus from './assets/icons/plus.svg?raw';
import warning from './assets/icons/triangle-exclamation-point.svg?raw';
import wheat from './assets/icons/wheat.svg?raw';
import chevronDown from './assets/icons/chevron-down.svg?raw';
import fileText from './assets/icons/file-text.svg?raw';
import hardDrive from './assets/icons/hard-drive.svg?raw';
import heart from './assets/icons/heart.svg?raw';
import shieldCheck from './assets/icons/shield-check.svg?raw';
import trash from './assets/icons/trash.svg?raw';
import user from './assets/icons/user.svg?raw';
import utensils from './assets/icons/utensils.svg?raw';

import download from './assets/icons/download.svg?raw';
import ellipsisVertical from './assets/icons/ellipsis-vertical.svg?raw';
import refreshCw from './assets/icons/refresh-cw.svg?raw';
import share from './assets/icons/share.svg?raw';
import squarePlus from './assets/icons/square-plus.svg?raw';

const ICONS = {
  download,
  'ellipsis-vertical': ellipsisVertical,
  'refresh-cw': refreshCw,
  share,
  'square-plus': squarePlus,
  'arrow-left': arrowLeft,
  blender,
  check,
  cherry,
  exclamation,
  question,
  'cup-soda': cupSoda,
  droplet,
  droplets,
  dumbbell,
  flame,
  image,
  info,
  'layout-grid': layoutGrid,
  leaf,
  lightbulb,
  milk,
  minus,
  nut,
  plus,
  warning,
  wheat,
  'chevron-down': chevronDown,
  'file-text': fileText,
  'hard-drive': hardDrive,
  heart,
  'shield-check': shieldCheck,
  trash,
  user,
  utensils,
};

export type IconName = keyof typeof ICONS;

/** Nur für die mitgelieferten Icon-Dateien: hier wird nie ein Datenwert als HTML eingesetzt. */
export function icon(name: IconName, modifier = ''): SVGElement {
  const template = document.createElement('template');
  template.innerHTML = ICONS[name].slice(ICONS[name].indexOf('<svg'));
  const svg = template.content.firstElementChild as SVGElement;
  svg.setAttribute('class', `icon ${modifier}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}

/** Wie `el`, für gezeichnete Grafiken (SVG). */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: (Node | string)[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}
