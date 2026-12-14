"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { ResumeBullet } from "@/server/db/schema";
import { Input } from "@/components/ui/input";
import {
  createBulletAction,
  deleteBulletAction,
  reorderBulletsAction,
  updateBulletAction,
} from "@/server/resume/actions";
import { cn } from "@/lib/utils";

export type ExperienceOption = { id: string; label: string };

function BulletRow({
  bullet,
  experiences,
  projectName,
}: {
  bullet: ResumeBullet;
  experiences: ExperienceOption[];
  projectName?: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: bullet.id });
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const style = transform ? { transform: `translate3d(0, ${transform.y}px, 0)`, transition } : { transition };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn("flex items-start gap-2 rounded-md bg-surface-2/60 px-2 py-1.5 text-sm", isDragging && "opacity-70", pending && "opacity-60")}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label={`Reorder: ${bullet.text}`}
        className="cursor-grab touch-none px-1 text-text-muted hover:text-text"
      >
        ⋮⋮
      </button>
      {editing ? (
        <form
          className="flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            const text = new FormData(e.currentTarget).get("text");
            start(async () => {
              await updateBulletAction(bullet.id, { text: String(text) });
              setEditing(false);
            });
          }}
        >
          <Input name="text" defaultValue={bullet.text} autoFocus maxLength={500} onBlur={(e) => e.currentTarget.form?.requestSubmit()} />
        </form>
      ) : (
        <p className="flex-1 cursor-text" onClick={() => setEditing(true)}>
          {bullet.text}
          {bullet.status === "draft" && <span className="ml-2 text-xs text-warning">draft</span>}
          {projectName && bullet.projectId && (
            <Link href={`/projects/${bullet.projectId}`} onClick={(e) => e.stopPropagation()} className="ml-2 text-xs text-text-muted hover:text-text">
              from {projectName}
            </Link>
          )}
        </p>
      )}
      <div className="flex shrink-0 items-center gap-1 text-xs">
        <button
          className="text-text-muted hover:text-text"
          onClick={() => start(() => updateBulletAction(bullet.id, { status: bullet.status === "draft" ? "final" : "draft" }))}
        >
          {bullet.status === "draft" ? "Mark final" : "Mark draft"}
        </button>
        <select
          aria-label="Move to role"
          value={bullet.experienceId ?? ""}
          onChange={(e) => start(() => updateBulletAction(bullet.id, { experienceId: e.target.value || null }))}
          className="h-7 max-w-32 rounded border border-input bg-surface-2 px-1"
        >
          <option value="">Unassigned</option>
          {experiences.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <button
          className="text-text-muted hover:text-danger"
          aria-label={`Delete bullet: ${bullet.text}`}
          onClick={() => confirm("Delete this bullet?") && start(() => deleteBulletAction(bullet.id))}
        >
          ✕
        </button>
      </div>
    </li>
  );
}

export function BulletList({
  experienceId,
  bullets,
  experiences,
  projectNames,
}: {
  experienceId: string | null;
  bullets: ResumeBullet[];
  experiences: ExperienceOption[];
  projectNames: Record<string, string>;
}) {
  const [order, setOrder] = useState(bullets);
  const [prev, setPrev] = useState(bullets);
  if (bullets !== prev) {
    // Server sent a fresh list (after an add/delete/move): drop the local order.
    setPrev(bullets);
    setOrder(bullets);
  }
  const [, start] = useTransition();
  const dndId = useId(); // stable id so server and client render the same aria ids
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const next = arrayMove(
      order,
      order.findIndex((b) => b.id === active.id),
      order.findIndex((b) => b.id === over.id),
    );
    setOrder(next);
    start(() => reorderBulletsAction(experienceId, next.map((b) => b.id)));
  }

  return (
    <div className="space-y-2">
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order.map((b) => b.id)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1">
            {order.map((b) => (
              <BulletRow key={b.id} bullet={b} experiences={experiences} projectName={b.projectId ? projectNames[b.projectId] : undefined} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const text = String(new FormData(form).get("text") ?? "").trim();
          if (!text) return;
          start(async () => {
            await createBulletAction({ text, experienceId });
            form.reset();
          });
        }}
      >
        <Input name="text" placeholder="Add a bullet: action + metric + impact…" maxLength={500} aria-label="Add bullet" />
      </form>
    </div>
  );
}
