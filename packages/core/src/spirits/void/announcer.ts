/**
 * announcer.ts — converts a VirtualNode into the string a screen reader
 * would speak, using formats that approximate NVDA/JAWS/VoiceOver.
 */

import type { VirtualNode } from './a11y-tree';

export interface Announcement {
  text: string;
  unnamed: boolean;
}

export function announce(node: VirtualNode): Announcement {
  const { role, name, kind, level, state } = node;

  switch (kind) {
    case 'button': {
      const label = name.trim();
      const stateStr = state ? `, ${state}` : '';
      return {
        text: label ? `${label}, button${stateStr}` : `button${stateStr}`,
        unnamed: node.unnamed,
      };
    }

    case 'link': {
      const label = name.trim();
      return {
        text: label ? `${label}, link` : 'link',
        unnamed: node.unnamed,
      };
    }

    case 'heading': {
      const label = name.trim();
      return {
        text: `${label}, heading level ${level ?? 1}`,
        unnamed: false,
      };
    }

    case 'image': {
      const label = name.trim();
      return {
        text: label ? `${label}, image` : 'image',
        unnamed: node.unnamed,
      };
    }

    case 'control': {
      const label = name.trim() || 'edit text';
      const stateStr = state === 'required' ? ', required' : state ? `, ${state}` : '';
      const roleLabel = roleToLabel(role);
      return {
        text: `${label}, ${roleLabel}${stateStr}`,
        unnamed: node.unnamed,
      };
    }

    case 'landmark': {
      const label = name.trim();
      const roleLabel = role === 'banner' ? 'banner landmark'
        : role === 'navigation' ? 'navigation landmark'
        : role === 'main' ? 'main landmark'
        : role === 'contentinfo' ? 'content information landmark'
        : role === 'complementary' ? 'complementary landmark'
        : role === 'search' ? 'search landmark'
        : role === 'form' ? 'form landmark'
        : `${label || role} landmark`;
      return { text: roleLabel, unnamed: false };
    }

    case 'list': {
      return { text: name, unnamed: false };
    }

    case 'text': {
      return { text: name.trim(), unnamed: false };
    }

    default: {
      const label = name.trim();
      return { text: label || role || 'unknown', unnamed: node.unnamed };
    }
  }
}

function roleToLabel(role: string): string {
  switch (role) {
    case 'textbox':    return 'edit text';
    case 'searchbox':  return 'search field';
    case 'combobox':   return 'combo box';
    case 'checkbox':   return 'check box';
    case 'radio':      return 'radio button';
    case 'slider':     return 'slider';
    case 'spinbutton': return 'spin button';
    case 'switch':     return 'switch';
    default:           return role;
  }
}
