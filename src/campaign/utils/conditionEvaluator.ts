/**
 * Utility for safely evaluating campaign condition nodes
 * Provides error handling and validation for condition evaluation
 */

import { CampaignNodesEdges } from '@prisma/client';

/**
 * Safely evaluates if a condition matches a result
 * @param edge Campaign edge containing condition
 * @param result Result from worker execution
 * @returns Boolean indicating if condition matches
 */
export function evaluateCondition(edge: CampaignNodesEdges, result: any): boolean {
  // Handle case where edge has no condition (always matches)
  if (!edge.condition) {
    return true;
  }

  // Handle case where result is missing or malformed
  if (!result || typeof result !== 'object') {
    console.error(`Invalid result format for condition evaluation: ${JSON.stringify(result)}`);
    return false;
  }

  // Extract result value from worker result
  const resultValue = result.result;

  // If no result value but condition exists, no match
  if (resultValue === undefined || resultValue === null) {
    console.error(`No result value found for condition evaluation: ${JSON.stringify(result)}`);
    return false;
  }

  // Compare condition with result
  return edge.condition === resultValue;
}

/**
 * Find matching edge for a given execution result
 * @param edges Available edges from current node
 * @param result Execution result from worker
 * @returns Matching edge or undefined if no match
 */
export function findMatchingEdge(edges: CampaignNodesEdges[], result: any): CampaignNodesEdges | undefined {
  // If no result or invalid format, return edge with no condition if available
  if (!result || typeof result !== 'object') {
    return edges.find(edge => !edge.condition);
  }

  // Try to find exact match for condition
  const matchingEdge = edges.find(edge => evaluateCondition(edge, result));

  // If no exact match but there's a default edge (no condition), use that
  if (!matchingEdge) {
    const defaultEdge = edges.find(edge => !edge.condition);
    if (defaultEdge) {
      console.log(`No edge matches result "${result.result}", using default edge`);
      return defaultEdge;
    }

    // Log when no edge matches and no default available
    console.error(`No matching edge found for result: ${JSON.stringify(result)}`);
    return undefined;
  }

  return matchingEdge;
}
