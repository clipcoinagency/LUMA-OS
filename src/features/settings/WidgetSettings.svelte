<script lang="ts">
  // Widgets & quick access. Says plainly what each device can do — no promises a platform can't keep.
  import { AppWindow, MonitorSmartphone, Smartphone } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Switch from '../../lib/ui/Switch.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { prefs } from '../../lib/ui/prefs.svelte';
  import { canFloat, popOut, publishWidgets } from '../../lib/widgets.svelte';
  import { detectPlatform, isIOS } from '../../lib/platform/platform';
  import { pwa } from '../../lib/pwa.svelte';

  const platform = detectPlatform();
  const android = platform === 'capacitor';
  const ios = isIOS();
  const floating = canFloat();

  async function open() {
    const how = await popOut();
    if (how === 'blocked') toast('Your browser blocked the pop-up. Allow pop-ups for this site and try again.', { tone: 'danger' });
  }
  function setBadge(v: boolean) { prefs.setBadge(v); void publishWidgets(true); }
</script>

<div class="ws">
  <section>
    <h3><AppWindow size={16} aria-hidden="true" /> Today window</h3>
    <p class="meta">A small window with what is next, today's tasks (tick them off) and a one-line add. {floating ? 'It floats above your other windows, so it stays visible while you work.' : 'It opens as a small separate window you can keep beside your work.'}</p>
    <Button size="sm" onclick={open}>Open the Today window</Button>
  </section>

  <section>
    <h3><MonitorSmartphone size={16} aria-hidden="true" /> On your home screen or desktop</h3>
    <p class="meta">Widgets show your next task and task names right on the screen, so anyone looking at it can read them. They are built on this device and never sent anywhere.</p>
    {#if android}
      <p class="meta"><strong>Android:</strong> touch and hold an empty spot on your home screen → <em>Widgets</em> → <em>Life OS</em>. There are six: <em>Today</em> (next task and list), <em>Reminders</em>, <em>Habits</em>, <em>Agenda</em>, <em>Money</em> (safe to spend and bills due) and <em>Quick add</em> (one-tap add and Focus). They update whenever you use Life OS.</p>
    {:else if ios}
      <p class="meta"><strong>iPhone and iPad:</strong> Apple doesn't allow web apps to make home-screen widgets. Share → <em>Add to Home Screen</em> gives you the app icon; the Android app has real widgets.</p>
    {:else}
      <p class="meta"><strong>Windows 11:</strong> install Life OS from the browser ({pwa.installed ? 'it is installed here' : 'Install in the address bar or menu'}), then open the Widgets board (Win + W) → <em>+</em> → <em>Life OS — Today</em> or <em>Life OS — Reminders</em>. Windows decides when it refreshes, and it shows what Life OS last saved.</p>
      <p class="meta"><strong>Other computers and Android browsers:</strong> they don't offer widgets to web apps. Use the Today window above, or install the Android app for real home-screen widgets.</p>
    {/if}
  </section>

  <section>
    <h3><Smartphone size={16} aria-hidden="true" /> Quick access</h3>
    <Switch label="Show open tasks on the app icon" description="A small number on the installed app's icon, where your device allows it. This device only." checked={prefs.badge} onchange={setBadge} />
    <p class="meta">Press and hold (or right-click) the installed app's icon for <em>Add a task</em>, <em>Start focus</em> and <em>Plan my day</em>. On Android and Windows you can also use <em>Share → Life OS</em> from another app to turn a link or text into a task.</p>
  </section>
</div>

<style>
  .ws { display: grid; gap: var(--space-5); }
  section { display: grid; gap: var(--space-2); justify-items: start; }
  h3 { display: flex; align-items: center; gap: var(--space-2); margin: 0; font-size: var(--text-base); }
  .meta { margin: 0; color: var(--text-2); font-size: var(--text-sm); max-width: 62ch; }
  em { font-style: normal; font-weight: 650; color: var(--text); }
</style>
