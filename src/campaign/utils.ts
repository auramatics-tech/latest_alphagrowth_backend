import { PrismaClient } from '@prisma/client';
import axios, { AxiosRequestConfig } from 'axios';
import { format } from 'date-fns';
import logger from './logger';
import config from './config';
import { ApiError, LeadProfile, NodeData, WorkerData } from './types';

const prisma = new PrismaClient();

/**
 * Get today's date with time set to midnight
 */
export function getStartOfDay(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

/**
 * Get tomorrow's date with time set to midnight
 */
export function getStartOfTomorrow(): Date {
  const tomorrow = new Date(getStartOfDay());
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow;
}

/**
 * Safely parse JSON
 */
export function safeJsonParse(str: string | null | undefined): any {
  if (!str) return null;
  try {
    return JSON.parse(str);
  } catch (error) {
    logger.error(`Failed to parse JSON: ${str}`);
    return null;
  }
}

/**
 * Retry a function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  retries = config.limits.retryAttempts,
  delay = config.limits.retryDelay,
  backoff = 2
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries === 0) {
      throw error;
    }
    
    logger.warn(`Retrying after error: ${(error as Error).message}. Retries left: ${retries}`);
    await new Promise(resolve => setTimeout(resolve, delay));
    return retry(fn, retries - 1, delay * backoff, backoff);
  }
}

/**
 * Make API request with retry logic and error handling
 */
export async function makeApiRequest<T>(
  url: string, 
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  data?: any,
  axiosConfig: AxiosRequestConfig = {}
): Promise<T> {
  // Get the timeout from config or use the provided one
  const timeout = axiosConfig.timeout || config.api.timeout;
  
  return retry(async () => {
    try {
      const response = await axios({
        url,
        method,
        data,
        timeout,
        ...axiosConfig
      });
      
      // Validate response structure to catch API inconsistencies
      if (!response.data) {
        throw new Error('API returned empty response');
      }
      
      return response.data;
    } catch (error) {
      const apiError = error as ApiError;
      const statusCode = apiError.response?.status || 0;
      const responseData = apiError.response?.data;
      
      // Enhanced error logging with more context
      logger.error(`API Request Failed: ${method} ${url}`, {
        status: statusCode,
        data: responseData,
        message: apiError.message,
        url: apiError.config?.url,
        method: apiError.config?.method
      });
      
      // Handle different error types differently
      if (statusCode >= 500) {
        // Server errors are retryable
        throw apiError;
      } else if (statusCode === 429) {
        // Rate limiting needs special handling with longer backoff
        logger.warn('Rate limit exceeded, backing off');
        await new Promise(resolve => setTimeout(resolve, 5000));
        throw apiError;
      } else if (statusCode >= 400 && statusCode < 500) {
        // Client errors might not be retryable
        if (statusCode === 404) {
          // Return a standardized error response instead of throwing
          return {
            status: 'error',
            reason: 'Resource not found'
          } as unknown as T;
        }
        throw apiError;
      }
      
      throw apiError;
    }
  });
}

/**
 * Get lead details
 */
export async function getLeadDetails(leadId: string): Promise<LeadProfile | null> {
  try {
    const lead = await prisma.leads.findUnique({
      where: { id: leadId }
    });
    return lead as LeadProfile;
  } catch (error) {
    logger.error(`Failed to get lead details for ID ${leadId}: ${(error as Error).message}`);
    return null;
  }
}

/**
 * Get node details
 */
export async function getNodeDetails(nodeId: string): Promise<NodeData | null> {
  try {
    const node = await prisma.campaignNodes.findUnique({
      where: { id: nodeId }
    });
    return node as NodeData;
  } catch (error) {
    logger.error(`Failed to get node details for ID ${nodeId}: ${(error as Error).message}`);
    return null;
  }
}

/**
 * Format date for logging
 */
export function formatDate(date: Date): string {
  return format(date, 'yyyy-MM-dd HH:mm:ss');
}

/**
 * Update worker status to completed
 */
export async function markWorkerAsCompleted(
  workerId: string, 
  result: string | null, 
  meta: Record<string, any> | null
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      // First check if worker exists to avoid inconsistencies
      const worker = await tx.campaignWorker.findUnique({
        where: { id: workerId }
      });
      
      if (!worker) {
        logger.error(`Cannot mark worker ${workerId} as completed: worker not found`);
        return;
      }
      
      await tx.campaignWorker.update({
        where: { id: workerId },
        data: {
          execution_status: 'completed',
          execution_cretirea: result,
          execution_result: meta ? JSON.stringify(meta) : null,
          executed_at: new Date(),
        },
      });
    });
    
    logger.info(`Worker ${workerId} marked as completed with result: ${result}`);
  } catch (error) {
    logger.error(`Failed to mark worker ${workerId} as completed: ${(error as Error).message}`);
    throw error;
  }
}

/**
 * Update worker status to failed
 */
export async function markWorkerAsFailed(
  workerId: string, 
  result: string | null, 
  meta: Record<string, any> | null
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      // First check if worker exists to avoid inconsistencies
      const worker = await tx.campaignWorker.findUnique({
        where: { id: workerId }
      });
      
      if (!worker) {
        logger.error(`Cannot mark worker ${workerId} as failed: worker not found`);
        return;
      }
      
      await tx.campaignWorker.update({
        where: { id: workerId },
        data: {
          execution_status: 'failed',
          execution_cretirea: result,
          execution_result: meta ? JSON.stringify(meta) : null,
          executed_at: new Date(),
        },
      });
    });
    
    logger.info(`Worker ${workerId} marked as failed with result: ${result}`);
  } catch (error) {
    logger.error(`Failed to mark worker ${workerId} as failed: ${(error as Error).message}`);
    throw error;
  }
}

/**
 * Enqueue a new worker
 */
export async function enqueueWorker(
  prevWorker: WorkerData,
  nextNodeId: string,
  waitTimeDays = 0
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const node = await tx.campaignNodes.findUnique({ 
        where: { id: nextNodeId } 
      });
      
      if (!node) {
        logger.warn(`Cannot enqueue worker: Node ${nextNodeId} not found`);
        return;
      }
      
      // Add lock to prevent race conditions on the same lead
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${BigInt(prevWorker.lead_id)})`;
      
      // Check if there's already a pending worker for this lead and node
      // OR if there's already a pending worker that references the same previous worker
      const existingWorker = await tx.campaignWorker.findFirst({
        where: {
          OR: [
            {
              lead_id: prevWorker.lead_id,
              execution_node: String(nextNodeId),
              execution_status: 'pending'
            },
            {
              previous_worker_id: String(prevWorker.id),
              execution_node: String(nextNodeId),
              execution_status: 'pending'
            }
          ]
        }
      });
      
      if (existingWorker) {
        logger.info(`Worker already exists for previous worker ${prevWorker.id} and node ${nextNodeId}`);
        return;
      }

      // Calculate execution time by adding days
      const executionTime = new Date();
      executionTime.setDate(executionTime.getDate() + waitTimeDays);
      
      await tx.campaignWorker.create({
        data: {
          campaign_id: prevWorker.campaign_id,
          campaign_identity_id: prevWorker.campaign_identity_id,
          lead_id: prevWorker.lead_id,
          execution_node: String(nextNodeId),
          previous_worker_id: String(prevWorker.id),
          type: node.type,
          execution_cretirea: null,
          execution_time: executionTime,
          execution_status: 'pending',
        },
      });
    });
    
    if (waitTimeDays > 0) {
      logger.info(
        `Enqueued worker for campaign ${prevWorker.campaign_id}, ` +
        `node ${nextNodeId}, lead ${prevWorker.lead_id} with a ${waitTimeDays} day wait time`
      );
    } else {
      logger.info(
        `Enqueued worker for campaign ${prevWorker.campaign_id}, ` +
        `node ${nextNodeId}, lead ${prevWorker.lead_id}`
      );
    }
  } catch (error) {
    logger.error(`Failed to enqueue worker: ${(error as Error).message}`);
    throw error;
  }
}

/**
 * Validate lead profile data
 */
export function validateLeadProfile(leadProfile: LeadProfile | null, field?: string): boolean {
  if (!leadProfile) return false;
  
  // Validate required fields
  if (!leadProfile.id) return false;
  
  // If a specific field is requested, validate it
  if (field) {
    switch (field) {
      case 'profile_url':
        // Basic URL validation
        return Boolean(
          leadProfile.profile_url && 
          typeof leadProfile.profile_url === 'string' && 
          leadProfile.profile_url.startsWith('http') &&
          leadProfile.profile_url.includes('linkedin.com')
        );
      case 'pro_email':
        // Basic email validation
        return Boolean(
          leadProfile.pro_email && 
          typeof leadProfile.pro_email === 'string' && 
          leadProfile.pro_email.includes('@') &&
          leadProfile.pro_email.includes('.')
        );
      default:
        return field in leadProfile && Boolean(leadProfile[field]);
    }
  }
  
  return true;
}

/**
 * Detect cycles in a campaign graph
 * Returns true if a cycle is found
 */
export function detectCycle(nodes: any[], edges: any[]): boolean {
  // Map node IDs to node objects for faster lookup
  const nodeMap = new Map();
  nodes.forEach(node => nodeMap.set(node.id, node));
  
  // Build adjacency list for graph representation
  const graph = new Map();
  nodes.forEach(node => {
    graph.set(node.id, []);
  });
  
  edges.forEach(edge => {
    const sourceId = edge.source_node_id;
    const targetId = edge.target_node_id;
    
    if (graph.has(sourceId)) {
      graph.get(sourceId).push(targetId);
    }
  });
  
  // DFS to detect cycles
  const visited = new Set();
  const recStack = new Set();
  
  function detectCycleUtil(nodeId: string): boolean {
    // If node is already in recursion stack, we found a cycle
    if (recStack.has(nodeId)) {
      return true;
    }
    
    // If node is already visited and not in recursion stack, 
    // we've already checked it
    if (visited.has(nodeId)) {
      return false;
    }
    
    // Mark node as visited and add to recursion stack
    visited.add(nodeId);
    recStack.add(nodeId);
    
    // Check all adjacent nodes
    const neighbors = graph.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (detectCycleUtil(neighbor)) {
        return true;
      }
    }
    
    // Remove from recursion stack (backtrack)
    recStack.delete(nodeId);
    return false;
  }
  
  // Check from all nodes (in case graph is not connected)
  for (const nodeId of graph.keys()) {
    if (detectCycleUtil(nodeId)) {
      return true;
    }
  }
  
  return false;
} 