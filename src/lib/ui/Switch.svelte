<script lang="ts">
  interface Props { checked?: boolean; label: string; description?: string; disabled?: boolean; onchange?: (v: boolean) => void }
  let { checked = $bindable(false), label, description, disabled = false, onchange }: Props = $props();
  const uid = `sw-${Math.random().toString(36).slice(2, 8)}`;
  function toggle() {
    if (disabled) return;
    checked = !checked;
    onchange?.(checked);
  }
</script>

<div class="row">
  <span class="text">
    <span class="label" id="{uid}-l">{label}</span>
    {#if description}<span class="desc" id="{uid}-d">{description}</span>{/if}
  </span>
  <button type="button" role="switch" aria-checked={checked} aria-labelledby="{uid}-l" aria-describedby={description ? `${uid}-d` : undefined}
    class="switch" class:on={checked} {disabled} onclick={toggle}>
    <span class="thumb"></span>
  </button>
</div>

<style>
  .row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); min-height: var(--touch); }
  .text { display: grid; gap: 2px; min-width: 0; }
  .label { font-weight: 600; }
  .desc { font-size: var(--text-sm); color: var(--text-2); }
  .switch {
    position: relative; flex: none; width: 50px; height: 30px; border-radius: 999px; border: 1px solid var(--border-strong);
    background: var(--surface-3); cursor: pointer; padding: 0;
    transition: background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  }
  .switch:focus-visible { border-radius: 999px; }
  .thumb {
    position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%;
    background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, .25); transition: transform var(--dur) var(--ease-emphasis);
  }
  .on { background: var(--accent); border-color: var(--accent); box-shadow: var(--glow); }
  .on .thumb { transform: translateX(20px); }
  :global([data-theme='dark']) .on .thumb { background: var(--on-accent); }
  .switch:disabled { opacity: .5; cursor: not-allowed; }

  /* ---- Almanac ---------------------------------------------------------------- */
  :global(:root[data-style='almanac']) .switch { background: transparent; border: 1.5px solid var(--text); }
  :global(:root[data-style='almanac']) .thumb { top: 3.5px; left: 3.5px; width: 20px; height: 20px; background: var(--text); box-shadow: none; }
  :global(:root[data-style='almanac']) .on { background: var(--accent); border-color: var(--accent); box-shadow: none; }
  :global(:root[data-style='almanac']) .on .thumb { background: var(--bg); }

  /* ---- Glass (light table) ------------------------------------------------------
     off = a well cut into the paper; on = a vermilion slab; the thumb is a 26px clear marble (rim, window
     highlight, contact shadow) that rolls across on the spring. Specificity (0,3,0)+ stays below the focus outline. */
  :global(:root[data-style='glass']) .switch {
    width: 52px; height: 32px; border: 0;
    background: rgba(14, 21, 48, .1);
    box-shadow: inset 0 0 0 .5px var(--border-strong), inset 0 1px 3px rgba(14, 21, 48, .12);
    transition: background-color var(--t-mid) var(--ease-out), box-shadow var(--t-mid) var(--ease-out);
  }
  :global(:root[data-style='glass']) .switch.on {
    background:
      linear-gradient(180deg, rgba(255, 255, 255, .22), rgba(255, 255, 255, 0) 50%),
      linear-gradient(180deg, #f2603a, var(--accent) 55%, #a82806);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .55), inset 0 0 0 .5px #8f2205, 0 6px 14px -6px rgba(255, 74, 28, .6);
  }
  :global(:root[data-style='glass']) .thumb {
    top: 3px; left: 3px; width: 26px; height: 26px;
    background:
      radial-gradient(circle at 34% 26%, #fff 0 18%, rgba(255, 255, 255, 0) 34%),
      radial-gradient(circle at 50% 120%, rgba(255, 255, 255, .95), rgba(255, 255, 255, 0) 50%),
      radial-gradient(circle at 50% 42%, rgba(255, 255, 255, .96), rgba(236, 239, 245, .92) 70%, rgba(214, 220, 232, .95));
    box-shadow: inset 0 0 0 .5px rgba(255, 255, 255, .9), inset -2px -3px 6px rgba(14, 21, 48, .08), 0 0 0 .5px rgba(14, 21, 48, .14), 0 3px 6px -1px rgba(14, 21, 48, .28), 0 1px 1px rgba(14, 21, 48, .12);
    transition: transform var(--t-mid) var(--spring);
  }
  :global(:root[data-style='glass']) .on .thumb { transform: translateX(20px); }
</style>
