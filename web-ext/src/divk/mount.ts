import { render } from '@divkitframework/divkit/client';
import type { DivJson, DivkitInstance } from '@divkitframework/divkit/client';
import '@divkitframework/divkit/dist/client.css';

export interface MountCardOptions {
    id: string;
    onError?: (error: unknown) => void;
}

/** Mount a DivKit card (the `card` value of DivJson) into a container. */
export function mountCard(
    target: HTMLElement,
    card: unknown,
    opts: MountCardOptions
): DivkitInstance {
    return render({
        target,
        id: opts.id,
        json: { card } as DivJson,
        platform: 'auto',
        theme: 'system',
        onError: opts.onError ? (details) => opts.onError?.(details.error) : undefined,
    });
}

/** Swap the rendered card in place without remounting. */
export function setCardData(instance: DivkitInstance, card: unknown): void {
    instance.setData({ card } as DivJson);
}
