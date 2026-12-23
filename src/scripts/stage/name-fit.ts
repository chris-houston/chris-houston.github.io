/**
 * Sizes every app's name with its icon. On a desktop all of them stand at one scale, the board's own, and are only made
 * smaller where the stage really has less room for one; stacked, each is as wide as the column (or as tall as the
 * name's block, whichever comes first). The stage measures the room and passes it in (`room`).
 */
import type { App } from '../../data/apps';
import { lockupWidth, shapeOf } from '../../lib/flat-name';

/** What a name may take up, in name units: how wide and how tall; and whether the hero is stacked. */
export type NameRoom = { width: number; height: number; stacked: boolean };

export class NameFit {
  private readonly scales = new Map<string, number>();

  constructor(private readonly apps: readonly App[], private readonly room: (app: App) => NameRoom) {}

  /** Sizes every name for the room the stage has now. */
  layout(): void {
    for (const app of this.apps) {
      const room = this.room(app), shape = shapeOf(app.slug);
      const most = Math.min(room.width / lockupWidth(shape), room.height / shape.height);
      this.scales.set(app.slug, Math.max(0.2, room.stacked ? most : Math.min(1, most)));
    }
  }

  /** How much larger or smaller than drawn a name stands. */
  scale(slug: string): number { return this.scales.get(slug) ?? 1; }
  /** Width of the icon and the name together, in name units. */
  width(slug: string): number { return lockupWidth(shapeOf(slug)) * this.scale(slug); }
}
