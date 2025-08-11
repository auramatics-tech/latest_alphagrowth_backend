export interface Outcome {
  result: string | null;
  meta: Record<string, any>;
}

export interface LeadProfile {
  id: string;
  profile_url?: string;
  pro_email?: string;
  [key: string]: any;
}

export interface WorkerData {
  id: string;
  campaign_id: string;
  campaign_identity_id: string;
  lead_id: string;
  execution_node: string;
  previous_worker_id?: string | null;
  type: string;
  execution_cretirea: string | null;
  execution_time: Date;
  execution_status: 'pending' | 'completed' | 'failed';
  execution_result?: string | null;
  executed_at?: Date | null;
}

export interface NodeData {
  id: string;
  campaign_id: string;
  label: string;
  type: string;
  node_type: 'action' | 'condition';
  message?: any;
  x?: number;
  y?: number;
  created_at: Date;
  updated_at: Date;
}

export interface EdgeData {
  id: string;
  campaign_id: string;
  source_node_id: string;
  target_node_id: string;
  condition?: string | null;
  wait_time?: number;
  created_at: Date;
  updated_at: Date;
}

export interface CampaignData {
  id: string;
  name: string;
  description?: string;
  status: 'active' | 'paused' | 'completed' | 'draft';
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface CampaignIdentityData {
  id: string;
  campaign_id: string;
  identity_id: string;
  created_at: Date;
  updated_at: Date;
}

export interface ActionLimitData {
  id: string;
  identity_id: string;
  key: string;
  value: number;
  created_at: Date;
  updated_at: Date;
}

export interface EmailIdentityData {
  id: string;
  identity_id: string;
  key: string;
  value: string;
  status: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface ApiError extends Error {
  response?: {
    data?: any;
    status?: number;
  };
  config?: {
    url?: string;
    method?: string;
  };
}

export interface FlowTrailItem {
  nodeId: string;
  label?: string;
  type: string;
  executed_at?: Date;
  result?: string | null;
  nodeType?: string;
} 