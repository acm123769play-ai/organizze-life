import { useMemo } from 'react';
import { useList } from '@/data/api';
import type { Category, CategoryKind } from '@/types';

/** Categories of a kind, organized as parents with children. */
export function useCategories(kind?: CategoryKind) {
  const all = useList('categories');
  return useMemo(() => {
    const list = (all ?? []).filter((c) => !kind || c.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
    const parents = list.filter((c) => !c.parentId);
    const childrenOf = (id: string) => list.filter((c) => c.parentId === id);
    const byId = new Map<string, Category>((all ?? []).map((c) => [c.id, c]));
    return { loading: all === undefined, all: list, parents, childrenOf, byId };
  }, [all, kind]);
}
