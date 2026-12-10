// Small cross-page signal: "Set your word of the year" (command palette) opens #/year with the word field focused.
import { router } from '../../lib/router.svelte';

export const yearUi = $state({ focusWord: false });

export function openWordOfYear() {
  yearUi.focusWord = true;
  router.go({ name: 'year' });
}
