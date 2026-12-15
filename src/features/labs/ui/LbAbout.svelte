<script lang="ts">
  // "About Meridian" (DESIGN §5.34): what is not in this preview, what is planned offline, and the backups boundary
  // with Export / Clear. Shown in an LbPopover from the app bar's Preview tag (and reusable in the exit menu).
  import { meridian } from '../data/store.svelte';
  import LbButton from './LbButton.svelte';
  import LbBoundary from './LbBoundary.svelte';
  let confirming = $state(false);

  async function exportData() {
    const json = await meridian.exportJson();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-${meridian.today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function clearData() {
    confirming = false;
    await meridian.clearAll();
  }
</script>

<div class="lb-about">
  <p class="lb-t">About Meridian</p>
  <p class="lb-lead">A preview planner inside Life OS. It reads your Life OS data on this device and only writes back when you tick a task or add one.</p>
  <section>
    <p class="lb-g">Not in this preview <LbBoundary text="Needs servers or AI" /></p>
    <ul>
      <li>AI planning</li><li>Voice capture</li><li>Weather</li><li>Live Google or Outlook calendar sync</li><li>Sync between devices</li><li>Screenshot to event</li>
    </ul>
  </section>
  <section>
    <p class="lb-g">Planned for v2, offline</p>
    <ul><li>.ics calendar overlay</li><li>Microsoft To Do import</li><li>Day Dial widget face</li></ul>
  </section>
  <section>
    <p class="lb-g">Backups</p>
    <p class="lb-note">Preview — Meridian data is stored separately on this device and is not part of Life OS backups.</p>
    <div class="lb-acts">
      <LbButton size="sm" onclick={exportData}>Export Meridian data (JSON)</LbButton>
      {#if confirming}
        <span class="lb-confirm" role="group" aria-label="Confirm clearing Meridian data">
          <span>Clear all Meridian data? Life OS is not changed. This can’t be undone.</span>
          <LbButton size="sm" variant="primary" onclick={clearData}>Clear</LbButton>
          <LbButton size="sm" variant="quiet" onclick={() => (confirming = false)}>Cancel</LbButton>
        </span>
      {:else}
        <LbButton size="sm" variant="quiet" onclick={() => (confirming = true)}>Clear Meridian data</LbButton>
      {/if}
    </div>
  </section>
</div>

<style>
  .lb-about { padding: 6px 16px 10px; font: 400 12.5px/1.45 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-t { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); }
  .lb-lead { margin-top: 4px; color: var(--lb-ink-2); }
  section { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--lb-rule-2); }
  .lb-g { display: flex; align-items: center; gap: 8px; font: 600 12px/1.2 var(--lb-f-ui); color: var(--lb-ink); }
  ul { margin: 6px 0 0; padding: 0 0 0 16px; color: var(--lb-ink-2); }
  li { margin: 2px 0; }
  li::marker { color: var(--lb-ink-4); }
  .lb-note { margin-top: 6px; color: var(--lb-ink-2); }
  .lb-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .lb-confirm { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px; border-radius: var(--lb-r-md); background: var(--lb-course-t); }
</style>
