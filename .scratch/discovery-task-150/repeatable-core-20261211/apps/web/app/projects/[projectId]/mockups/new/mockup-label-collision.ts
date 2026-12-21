export type LayoutRect = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;

export type LabelCollisionOffset = Readonly<{
  x: number;
  y: number;
  moved: boolean;
}>;

function overlaps(first: LayoutRect, second: LayoutRect): boolean {
  return (
    first.left < second.right &&
    first.right > second.left &&
    first.top < second.bottom &&
    first.bottom > second.top
  );
}

export function findClearLabelOffset({
  frame,
  label,
  obstacles,
  gap = 8,
  inset = 8,
}: Readonly<{
  frame: LayoutRect;
  label: LayoutRect;
  obstacles: readonly LayoutRect[];
  gap?: number;
  inset?: number;
}>): LabelCollisionOffset {
  if (!obstacles.some((obstacle) => overlaps(label, obstacle))) {
    return { x: 0, y: 0, moved: false };
  }

  const width = label.right - label.left;
  const height = label.bottom - label.top;
  const xCandidates = new Set([
    label.left,
    frame.left + inset,
    frame.right - width - inset,
  ]);
  const yCandidates = new Set([
    label.top,
    frame.top + inset,
    frame.bottom - height - inset,
  ]);

  for (const obstacle of obstacles) {
    xCandidates.add(obstacle.left - width - gap);
    xCandidates.add(obstacle.right + gap);
    yCandidates.add(obstacle.top - height - gap);
    yCandidates.add(obstacle.bottom + gap);
  }

  const candidates = [...xCandidates].flatMap((left) =>
    [...yCandidates].map((top) => ({
      left,
      top,
      right: left + width,
      bottom: top + height,
    })),
  );

  const clearCandidates = candidates.filter(
    (candidate) =>
      candidate.left >= frame.left + inset &&
      candidate.right <= frame.right - inset &&
      candidate.top >= frame.top + inset &&
      candidate.bottom <= frame.bottom - inset &&
      obstacles.every((obstacle) => !overlaps(candidate, obstacle)),
  );

  clearCandidates.sort((first, second) => {
    const firstDistance =
      (first.left - label.left) ** 2 + (first.top - label.top) ** 2;
    const secondDistance =
      (second.left - label.left) ** 2 + (second.top - label.top) ** 2;
    return firstDistance - secondDistance;
  });

  const nearest = clearCandidates[0];
  return nearest
    ? {
        x: nearest.left - label.left,
        y: nearest.top - label.top,
        moved: true,
      }
    : { x: 0, y: 0, moved: false };
}
