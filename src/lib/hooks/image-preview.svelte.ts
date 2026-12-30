import decoderUrl from 'heic-to/csp?url';
import { isHeifFilename } from '#helper/image-preview.helper';

type ImageSource = string | File;

export function createImagePreview(getSource: () => ImageSource | undefined) {
  const source = $derived(getSource());
  const isHeif = $derived(
    typeof source === 'string'
      ? isHeifFilename(source.split('?')[0])
      : !!source &&
          (isHeifFilename(source.name) || /^image\/hei[cf](?:-sequence)?$/i.test(source.type))
  );
  let result = $state<{ source: ImageSource; url?: string }>();

  $effect(() => {
    const input = source;
    const convert = isHeif;
    result = undefined;
    if (!input || (typeof input === 'string' && !convert)) return;

    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;

    const load = async () => {
      try {
        let blob: Blob;
        if (typeof input === 'string') {
          const response = await fetch(input, { signal });
          if (!response.ok) throw new Error('Failed to fetch image preview');
          blob = await response.blob();
        } else {
          blob = input;
        }

        if (convert) {
          const { heicTo }: typeof import('heic-to/csp') = await import(
            /* @vite-ignore */ decoderUrl
          );
          if (signal.aborted) return;
          blob = await heicTo({ blob, type: 'image/jpeg' });
        }

        if (signal.aborted) return;
        url = URL.createObjectURL(blob);
        result = { source: input, url };
      } catch {
        if (!signal.aborted) result = { source: input };
      }
    };

    void load();

    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  });

  return {
    get src() {
      if (typeof source === 'string' && !isHeif) return source;
      return result?.source === source ? result?.url : undefined;
    },
    get failed() {
      return !!result && result.source === source && !result.url;
    }
  };
}
