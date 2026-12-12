// Slab icons (domain/ribbon.ts names them) → Lucide components, and a colour resolver for legible labels.
import type { Component } from 'svelte';
import {
  Mail, Phone, Users, Utensils, Dumbbell, Footprints, Stethoscope, BookOpen, PenLine, Plane, ShoppingCart, Wallet, Leaf, House,
  Focus, CalendarDays, SquareCheckBig, Briefcase, Moon, Coffee, HeartPulse, GraduationCap, Presentation, Sparkles,
} from '@lucide/svelte';
import { inkSafe, type SlabIcon } from '../../lib/domain/ribbon';

export const SLAB_ICON: Record<SlabIcon, Component> = {
  mail: Mail, phone: Phone, users: Users, utensils: Utensils, dumbbell: Dumbbell, footprints: Footprints, stethoscope: Stethoscope,
  book: BookOpen, pen: PenLine, plane: Plane, cart: ShoppingCart, wallet: Wallet, leaf: Leaf, home: House, focus: Focus,
  calendar: CalendarDays, task: SquareCheckBig, briefcase: Briefcase, moon: Moon, coffee: Coffee, heart: HeartPulse,
  graduation: GraduationCap, presentation: Presentation, sparkles: Sparkles,
};

// CSS colour (often var(--mod-…)) → the computed rgb, per theme. One hidden probe element, cached.
let probe: HTMLSpanElement | null = null;
const cache = new Map<string, string>();
export function resolveColor(css: string): string {
  if (typeof document === 'undefined') return css;
  const key = `${document.documentElement.dataset.theme}|${document.documentElement.dataset.glassTint}|${css}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (!probe) {
    probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    // no transition: a global colour transition (or reduced motion's 0.01ms one) would report the previous value
    probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;transition:none !important;animation:none !important';
    document.body.appendChild(probe);
  }
  probe.style.color = '';
  probe.style.color = css;
  const out = getComputedStyle(probe).color || css;
  cache.set(key, out);
  return out;
}
/** The text-safe version of a slab colour: white labels on it reach ≥ 4.8:1 (or `target`). */
export const safeInk = (css: string, target?: number): string => inkSafe(resolveColor(css), target);
