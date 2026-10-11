import type { FunctionModule } from '../types';

export const FUNCTION_MODULE_COLORS = [
  '#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185',
  '#2dd4bf', '#f97316', '#60a5fa', '#c084fc', '#4ade80',
];

export function normalizeFunctionModules(
  rawModules: unknown,
  validNodeIds: string[]
): FunctionModule[] {
  const validIds = new Set(validNodeIds);
  const assigned = new Set<string>();
  const modules = (Array.isArray(rawModules) ? rawModules : [])
    .slice(0, 10)
    .map((raw, index) => {
      const module = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
      const nodeIds: string[] = [];
      for (const id of Array.isArray(module.nodeIds) ? module.nodeIds : []) {
        if (typeof id === 'string' && validIds.has(id) && !assigned.has(id)) {
          assigned.add(id);
          nodeIds.push(id);
        }
      }
      return {
        id: `module-${index + 1}`,
        name: typeof module.name === 'string' && module.name ? module.name : `功能模块 ${index + 1}`,
        description: typeof module.description === 'string' ? module.description : '',
        color: FUNCTION_MODULE_COLORS[index],
        nodeIds,
      };
    });

  if (modules.length === 0) return [];
  for (const id of validNodeIds) {
    if (!assigned.has(id)) modules[0].nodeIds.push(id);
  }
  return modules.filter((module) => module.nodeIds.length > 0);
}
