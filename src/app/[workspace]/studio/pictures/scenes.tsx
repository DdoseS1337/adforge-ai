'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { addSceneAction, deleteSceneAction } from '@/app/actions';
import { Confirm } from '@/ui/confirm';
import { Button, Form, Textarea } from '@/ui/controls';
import { Modal } from '@/ui/modal';
import { useAction } from '@/ui/use-action';
import { addTileClass, Tile, TileName } from '../tile';

export type SceneChoice = {
  key: string;
  title: string;
  /** Опис для моделі: у власної сцени його варто бачити. */
  place: string;
  picture: string | null;
  own: boolean;
};

export function Scenes({
  workspace,
  scenes,
  selected,
  wish,
  onSelect,
}: {
  workspace: string;
  scenes: SceneChoice[];
  selected: SceneChoice;
  /** Що в кадрі за ідеєю, з якої прийшли. */
  wish: string;
  onSelect: (key: string) => void;
}) {
  const { run, busy } = useAction();
  return (
    <section aria-labelledby="studio-scenes">
      <h2 id="studio-scenes" className="text-sm font-semibold">
        Сцена
      </h2>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-3.5">
        {scenes.map((scene) => (
          <Tile
            key={scene.key}
            group="scene"
            label={scene.title}
            checked={scene.key === selected.key}
            onSelect={() => onSelect(scene.key)}
          >
            {scene.picture ? (
              <img src={scene.picture} alt="" className="aspect-4/5 size-full object-cover" />
            ) : (
              <span className="grid aspect-4/5 place-items-center bg-raised p-2 text-center text-xs text-muted">
                Ще без прикладу
              </span>
            )}
          </Tile>
        ))}
        <div className="w-22">
          <AddScene key={wish} workspace={workspace} wish={wish} onAdded={onSelect} />
          <TileName>{wish ? 'Сцена за ідеєю' : 'Своя сцена'}</TileName>
        </div>
      </div>
      {selected.own && (
        <p className="mt-3 flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span>
            Для моделі це <span className="text-ink">{selected.place}</span>
          </span>
          <Confirm
            title={`Видалити сцену «${selected.title}»?`}
            description="Готові картинки з нею залишаться."
            action="Видалити"
            onConfirm={() => run(() => deleteSceneAction(workspace, selected.key))}
          >
            <Button tone="quiet" compact disabled={busy} className="-ml-2">
              <Trash2 aria-hidden />
              Видалити сцену
            </Button>
          </Confirm>
        </p>
      )}
    </section>
  );
}

function AddScene({
  workspace,
  wish,
  onAdded,
}: {
  workspace: string;
  wish: string;
  onAdded: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { run, busy } = useAction();
  return (
    <Modal
      title={wish ? 'Сцена за ідеєю' : 'Своя сцена'}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className={`${addTileClass} aspect-4/5`}>
          <Plus aria-hidden />
          <span className="sr-only">{wish ? 'Скласти сцену за ідеєю' : 'Додати свою сцену'}</span>
        </button>
      }
    >
      <Form
        className="grid gap-3"
        onData={(form) =>
          run(
            () => addSceneAction(workspace, String(form.get('wish') ?? '')),
            (key) => {
              setOpen(false);
              onAdded(key);
            },
          )
        }
      >
        <label className="grid gap-1.5">
          <span>Де стоїть товар? Опиши місце, поверхню й світло звичайними словами.</span>
          <Textarea
            name="wish"
            required
            minLength={5}
            maxLength={1500}
            defaultValue={wish}
            readOnly={busy}
            placeholder="Веранда деревʼяного будинку в горах, широкі перила, ранкове світло"
            className="min-h-24"
          />
        </label>
        <p className="text-sm text-muted">
          Людей, написів та інших товарів у кадрі не буде: модель малює лише місце навколо.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" tone="primary" disabled={busy}>
            {busy ? 'Claude складає…' : 'Скласти сцену'}
          </Button>
          {busy && (
            <span role="status" className="text-sm text-muted">
              Це до хвилини.
            </span>
          )}
        </div>
      </Form>
    </Modal>
  );
}
