import type { PatchOperation } from '../game/systems/patch-types';
import { areArraysIdentical } from './utils';

/**
 * Deep differ that generates patch operations for changes between objects
 */
export class DeepDiffer {
  /**
   * Generate patches between two objects
   * @param current - Current state
   * @param previous - Previous state
   * @param basePath - Base path for nested properties (used in recursion)
   */
  generatePatches<T extends Record<string, any>>(
    current: T,
    previous: T | undefined,
    basePath = ''
  ): PatchOperation[] {
    // If no previous state, return nothing (new entity handled separately)
    if (!previous) return [];

    const patches: PatchOperation[] = [];

    // Check all properties in current
    for (const key in current) {
      const currentValue = current[key];
      const previousValue = previous[key];

      const path = basePath ? `${basePath}.${key}` : key;

      // Property didn't exist before - it's an add
      if (!(key in previous)) {
        patches.push({
          op: 'add',
          path,
          value: currentValue
        });
        continue;
      }

      // Handle arrays specially
      if (Array.isArray(currentValue) && Array.isArray(previousValue)) {
        const arrayPatches = this.diffArrays(currentValue, previousValue, path);
        patches.push(...arrayPatches);
        continue;
      }

      // Handle nested objects recursively
      if (this.isPlainObject(currentValue) && this.isPlainObject(previousValue)) {
        const nestedPatches = this.generatePatches(currentValue, previousValue, path);
        patches.push(...nestedPatches);
        continue;
      }

      // Primitive value - check if changed
      if (currentValue !== previousValue) {
        patches.push({
          op: 'replace',
          path,
          value: currentValue
        });
      }
    }

    // Check for removed properties
    for (const key in previous) {
      if (!(key in current)) {
        const path = basePath ? `${basePath}.${key}` : key;
        patches.push({
          op: 'remove',
          path
        });
      }
    }

    return patches;
  }

  /**
   * Diff two arrays and generate patches.
   * Changed arrays are always replaced wholesale: index-based remove/append patches
   * computed against the server's previous array drift out of sync with the client's
   * copy as soon as the order differs (e.g. a board space inserted before others).
   */
  private diffArrays(current: any[], previous: any[], path: string): PatchOperation[] {
    if (areArraysIdentical(current, previous)) {
      return [];
    }

    return [{ op: 'replace', path, value: current }];
  }

  /**
   * Check if value is a plain object (not array, not null, not class instance)
   */
  private isPlainObject(value: any): value is Record<string, any> {
    return (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.getPrototypeOf(value) === Object.prototype
    );
  }
}
