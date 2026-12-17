<script lang="ts">
  import { withBase } from '#lib/utils';
  import { createImagePreview } from '#lib/hooks/image-preview.svelte';

  interface Props {
    image: string | null | undefined;
    class?: string;
  }

  let { image, class: className = '' }: Props = $props();
  const imagePreview = createImagePreview(() =>
    image ? withBase(`/api/files/${image}?preview=true`) : undefined
  );
</script>

{#if imagePreview.src}
  <img src={imagePreview.src} alt="" class={className} />
{:else}
  <!-- CSS-driven, not JS: avoids an SSR/hydration flash to the wrong theme -->
  <img src="/default-light.png" alt="" class="{className} dark:hidden" />
  <img src="/default-dark.png" alt="" class="{className} hidden dark:block" />
{/if}
