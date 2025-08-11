import prisma from '../client';
import { v4 as uuidv4 } from 'uuid';
import logger from '../config/logger';
import { log } from 'console';
import { CAMPAIGN_FLOW_ACTONS } from '../config/constants';
import { Prisma } from '@prisma/client';


const findCampaignById = async (id: string) => {
  return await prisma.campaign.findUnique({
    where: { id },
    include: {
      gtmDetail: true,

    },
  });
};

const findMany = async (userId?: string) => {
  return await prisma.campaign.findMany({
    where: {
      ...(userId && { created_by: userId }),
      deleted_at: null
    },
    orderBy: {
      created_at: 'desc',
    },
    select: {
      id: true,
      name: true,
      status: true,
      created_at: true,
      updated_at: true,
      campaignLeads:true
    },
  });
};


const saveCampaignFlow = async (campaignId: string, nodes: any[], edges: any[]) => {
  //  Ensure campaign exists
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
  });
  if (!campaign) throw new Error('Invalid campaignId: campaign does not exist');

  //  Clean up existing flow
  await prisma.campaignNodesEdges.deleteMany({ where: { campaign_id: campaignId } });
  await prisma.campaignNodes.deleteMany({ where: { campaign_id: campaignId } });

  //  Map nodeId → new UUID
  const nodeIdMap: Record<string, string> = {};
  const nodeData = nodes.map((node) => {
    const uuid = uuidv4();
    nodeIdMap[node.id] = uuid;
    return {
      id: uuid,
      campaign_id: campaignId,
      node_type: node.type || 'default',
      type: node.type || 'default',
      wait_node_time: node.data?.wait_time || null,
      position_x: Math.floor(node.position?.x || 0),
      position_y: Math.floor(node.position?.y || 0),
      label: node.data?.label || '',
      message: node.data?.message || {},
      node_style: node.style ? JSON.stringify(node.style) : null,
      node_data: node.data ? JSON.stringify(node.data) : null,
      action_key: node?.action_key || ''
    };
  });

  //  Insert nodes
  const res = await prisma.campaignNodes.createMany({ data: nodeData });

  //  Map edges to actual node UUIDs
  const edgeData = edges.map((edge) => ({
    campaign_id: campaignId,
    source_node_id: nodeIdMap[edge.source],
    target_node_id: nodeIdMap[edge.target],
    condition: edge.data?.condition || null,
    wait_time: edge.data?.wait_time || null,
    edges_style: edge.style || null,
    label: edge.label,
    labelStyle: edge.labelStyle,
    labelBgStyle: edge.labelBgStyle
  }));
  console.log("edgeData---", edgeData);

  //  Insert edges
  await prisma.campaignNodesEdges.createMany({ data: edgeData });
};


const saveCampaignFlowFromAi = async (campaignId: string, nodes: any[], edges: any[]) => {
  //  Ensure campaign exists
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
  });
  if (!campaign) throw new Error('Invalid campaignId: campaign does not exist');

  //  Clean up existing flow
  await prisma.campaignNodesEdges.deleteMany({ where: { campaign_id: campaignId } });
  await prisma.campaignNodes.deleteMany({ where: { campaign_id: campaignId } });

  //  Map nodeId → new UUID
  const nodeIdMap: Record<string, string> = {};

  //  Insert nodes
  const res = await prisma.campaignNodes.createMany({ data: nodes });



  //  Insert edges
  await prisma.campaignNodesEdges.createMany({ data: edges });
};

const getCampaignFlow = async (campaignId: string) => {
  const nodes = await prisma.campaignNodes.findMany({
    where: { campaign_id: campaignId },
    orderBy: { created_at: 'asc' }
  });

  const edges = await prisma.campaignNodesEdges.findMany({
    where: { campaign_id: campaignId }
  });


  // const formattedNodes = nodes.map((node) => ({
  //   id: node.id,
  //   type: node.node_type,
  //   position: {
  //     x: node.position_x,
  //     y: node.position_y
  //   },

  //   data: {
  //     // ...(typeof node.node_data === 'string' ? JSON.parse(node.node_data) : node.node_data),
  //       ...(typeof node?.node_data === 'string' ? JSON.parse(node.node_data) :{"label":"Invitations","iconType":"invitation","subtitle":"Immediately","wait_time":null,"message":{},"menuIcon":"bi bi-three-dots-vertical"}),
  //     label: node.label,
  //     wait_time: node.wait_node_time,
  //     message: node.message || {},
  //     menuIcon: "bi bi-three-dots-vertical"
  //   },
  //   style: typeof node.node_style === 'string' ? JSON.parse(node.node_style) : (node.node_style || {})
  // }));

  const formattedNodes = nodes.map((node) => {
    let parsedNodeData = {
      label: "Invitations",
      iconType: "invitation",
      subtitle: "Immediately",
      wait_time: null,
      message: {},
      menuIcon: "bi bi-three-dots-vertical"
    };

    if (typeof node?.node_data === 'string') {
      try {
        parsedNodeData = { ...parsedNodeData, ...JSON.parse(node.node_data) };
      } catch (err) {
        console.warn(`Invalid JSON in node_data for node ID ${node.id}:`, node.node_data);
      }
    } else if (typeof node?.node_data === 'object' && node.node_data !== null) {
      parsedNodeData = { ...parsedNodeData, ...(node as any)?.node_data };
    }

    return {
      id: node.id,
      type: node.node_type,
      status: node.status,
      position: {
        x: node.position_x,
        y: node.position_y
      },
      action_key: node.action_key,
      data: {
        ...parsedNodeData,
        label: node.label,
        wait_time: node.wait_node_time,
        message: node.message || {},
        audio_file :node.audio_file,
        menuIcon: "bi bi-three-dots-vertical"
      },
      style: typeof node.node_style === 'string' ? (() => {
        try {
          return JSON.parse(node.node_style);
        } catch (err) {
          console.warn(`Invalid JSON in node_style for node ID ${node.id}:`, node.node_style);
          return {};
        }
      })() : (node.node_style || {})
    };
  });


  const formattedEdges = edges.map((edge) => ({
    id: edge.id,
    source: edge.source_node_id,
    target: edge.target_node_id,
    data: {
      condition: edge.condition || undefined,
      wait_time: edge.wait_time || undefined
    },
    style: edge.edges_style || {},
    label: edge.label,
    labelStyle: edge.labelStyle || {},
    labelBgStyle: edge.labelBgStyle || {}
  }));
  console.log("formattedEdges", formattedEdges);


  return {
    campaignId,
    nodes: formattedNodes,
    edges: formattedEdges
  };
};


const updateStatus = async (id: string, status: string) => {
  return prisma.campaign.update({
    where: { id },
    data: { status }
  });
};

export const saveCampaignSchedule = async (
  campaignId: string,
  data: {
    start_date: string,
    time_zone: string,
    days_of_week: string[],
    sending_hours: string,
    max_connections: number,
    max_messages: number,
    max_emails: number,
    pause_on_reply: boolean,
    track_opens: boolean,
    track_clicks: boolean
  }
) => {
  return prisma.campaign.update({
    where: { id: campaignId },
    data: {

      start_date: data.start_date,
      time_zone: data.time_zone,
      days_of_week: data.days_of_week.join(','), // save as CSV string
      sending_hours: data.sending_hours,
      max_connections: data.max_connections,
      max_messages: data.max_messages,
      max_emails: data.max_emails,
      pause_on_reply: data.pause_on_reply,
      track_opens: data.track_opens,
      track_clicks: data.track_clicks,
    }
  });
};


export const saveCampaignLeads = async (campaignId: string, leadIds: string[]) => {
  await prisma.campaignLeads.deleteMany({ where: { campaign_id: campaignId } });

  const data = leadIds.map((leadId) => ({
    campaign_id: campaignId,
    lead_id: leadId,
  }));

  return await prisma.campaignLeads.createMany({ data });
};

export const listCampaignLeads = async (campaignId: string) => {
  return await prisma.campaignLeads.findMany({
    where: { campaign_id: campaignId },
    orderBy: { created_at: 'desc' }
  });
}

/**
 * Remove a lead from all audiences associated with a campaign
 * @param campaignId string
 * @param leadId string
 */
export const removeLeadFromAllCampaignAudiences = async (campaignId: string, leadId: string) => {
  // Validate campaign exists
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw new Error('Campaign not found');

  // Validate lead exists
  const lead = await prisma.leads.findUnique({ where: { id: leadId } });
  if (!lead) throw new Error('Lead not found');

  // Find all audience IDs for this campaign
  const campaignAudiences = await prisma.campaignAudience.findMany({
    where: { campaign_id: campaignId },
    select: { audience_id: true },
  });
  const audienceIds = campaignAudiences.map(a => a.audience_id);
  if (audienceIds.length === 0) return { removed: 0 };

  // Remove the lead from all these audiences
  const deleteResult = await prisma.audienceLeads.deleteMany({
    where: {
      audience_id: { in: audienceIds },
      lead_id: leadId,
    },
  });

  return { removed: deleteResult.count };
};

/**
 * Remove an audience from a campaign
 * This disassociates the audience from the campaign but keeps the audience entity intact
 */
export const removeAudienceFromCampaign = async (campaignId: string, audienceId: string) => {
  // Validate campaign exists
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) {
    throw new Error('Campaign not found');
  }

  // Validate audience exists
  const audience = await prisma.audience.findUnique({ where: { id: audienceId } });
  if (!audience) {
    throw new Error('Audience not found');
  }

  // Check if audience is associated with the campaign
  const campaignAudience = await prisma.campaignAudience.findFirst({
    where: {
      campaign_id: campaignId,
      audience_id: audienceId,
    },
  });

  if (!campaignAudience) {
    throw new Error('Audience is not associated with this campaign');
  }

  let removedLeadsCount = 0;

  await prisma.$transaction(async (tx) => {
    // Remove the campaign-audience association
    await tx.campaignAudience.delete({
      where: {
        id: campaignAudience.id,
      },
    });

    // Count how many leads were in this audience for this campaign
    const audienceLeadsCount = await tx.audienceLeads.count({
      where: {
        audience_id: audienceId,
      },
    });

    removedLeadsCount = audienceLeadsCount;
  });

  return { 
    removed: true, 
    removedLeadsCount 
  };
};

const softDelete = async (id: string) => {
  return prisma.campaign.update({
    where: { id },
    data: {
      deleted_at: new Date()
    }
  });
};

const createCampaign = async (data: {
  gtmId: string;
  userId?: string;
  name: string;
  gtm_name: string;
  objective: string;
  success_metric: string;
  target: number;
  audience: string;
  pain_point: string;
  value_prop: string;
}) => {
  return await prisma.campaign.create({
    data: {
      gtmId: data?.gtmId,
      created_by: data.userId || '',
      name: data.name,
      gtm_name: data.gtm_name,
      objective: data.objective,
      success_metric: data.success_metric,
      target: data.target,
      audience: data.audience,
      pain_point: data.pain_point,
      value_prop: data.value_prop,
      status: 'draft'
    }
  });
};

const nodeDelete = async (id: string) => {

  // const isDelete = await prisma.campaignNodesEdges.findMany({
  //   where: { source_node_id: id }
  // })
  const actionKeys = [CAMPAIGN_FLOW_ACTONS.condition_accepted_invite,
  CAMPAIGN_FLOW_ACTONS.condition_has_email,
  CAMPAIGN_FLOW_ACTONS.condition_has_phone_number,
  CAMPAIGN_FLOW_ACTONS.condition_is_email_verified,
  CAMPAIGN_FLOW_ACTONS.condition_link_clicked]

  const isDelete = await prisma.campaignNodes.findMany({
    where: {
      id,
      action_key: {
        in: actionKeys, // <- this must be an array
      },
    },
  });

  if (isDelete.length > 0) {
    return false;
  }

  const edges = await prisma.campaignNodesEdges.findFirst({
    where: { source_node_id: id }
  })

  if (edges) {
    console.log("edges-----", edges);

    const prevEdges = await prisma.campaignNodesEdges.findFirst({
      where: { target_node_id: id }
    })
    //  await prisma.campaignNodesEdges.update({
    //     where: { id:edges.id },
    //     data: {}
    //   });
    console.log("prevEdges7777777777", prevEdges);
    if (prevEdges) {
      await prisma.campaignNodesEdges.update({
        where: { id: prevEdges?.id },
        data: { target_node_id: edges.target_node_id }
      });
    }

    await prisma.campaignNodesEdges.deleteMany({
      where: {
        source_node_id: id
      }
    });
  } else {
    await prisma.campaignNodesEdges.deleteMany({
      where: {
        target_node_id: id
      }
    });
  }
  console.log("id--------", id);

  await prisma.campaignNodes.delete({
    where: { id }
  });
  return true;
};

const updateNode = async (id: string, data: any) => {
  return prisma.campaignNodes.update({
    where: { id },
    data
  });
};
const findNodeById = async (id: string) => {
  return await prisma.campaignNodes.findUnique({
    where: { id },

  });
};
// Define interfaces for clarity
interface NodeStructure {
  id: number;
  type: string;
  name: string;
  key: string;
  channel: string;
  hasContent?: boolean;
  has_words_limit?: boolean;
  words_limit?: number;
  content?: string;
  branches?: {
    [key: string]: {
      label: string;
      next_node: AIFlowStep;
    };
  };
}

interface AIFlowStep {
  step_id: number;
  previous_step_id?: number;
  wait_time: string;
  node_structure?: NodeStructure;
  start?: boolean;
}

interface CampaignNode {
  id: string;
  action_key?: string;
  campaign_id: string;
  node_type: string;
  type: string | null;
  wait_node_time: number | null;
  position_x: number;
  position_y: number;
  label: string;
  node_style?: string;
  message: any;
  node_data: string;
}

interface CampaignNodeEdge {
  id: string;
  campaign_id: string;
  source_node_id: string;
  target_node_id: string;
  condition: string | null;
  label: string | null;
  edges_style: any;
  labelStyle: any;
  labelBgStyle: any;
}

interface TransformedDBModels {
  nodeInserts: CampaignNode[];
  edgeInserts: CampaignNodeEdge[];
}

export function btransformAIFlowToDBModels(aiFlowJson: any, campaignId: string): TransformedDBModels {
  const nodes = new Map<number, string>();
  const nodeInserts: CampaignNode[] = [];
  const edgeInserts: CampaignNodeEdge[] = [];
  let positionX = 100;
  let positionY = 20;
  let conditionBranchToggle = true; // <-- Add this outside handleNode to persist state

  const handleNode = (
    step: AIFlowStep,
    parentId: string | null = null,
    conditionLabel: string | null = null,
    conditionKey: string | null = null,
    isConditionChild: boolean = false,
    positionPlus: number = isConditionChild ? 50 : 50
  ) => {
    const nodeUUID = uuidv4();
    nodes.set(step.step_id, nodeUUID);

    const waitTime = step.wait_time === 'immediate'
      ? 0
      : step.wait_time?.includes('day')
        ? parseInt(step.wait_time) * 1440
        : step.wait_time?.includes('hour')
          ? parseInt(step.wait_time) * 60
          : step.wait_time?.includes('minute')
            ? parseInt(step.wait_time)
            : null;

    const isConditionNode = step.node_structure?.type === 'condition';
    const styleObject = {
      width: 352,
      height: 66,
      backgroundColor: "#ffffff",
      border: "1px solid #ccc !important",
      borderRadius: "8px",
      padding: "12px 16px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center"
    };
    const node: CampaignNode = {
      id: nodeUUID,
      campaign_id: campaignId,
      node_type: isConditionNode
        ? 'condition'
        : isConditionChild
          ? 'condition_branch'
          : step.node_structure?.type ?? 'start',
      type: isConditionNode || isConditionChild ? '' : step.node_structure?.channel ?? '',
      wait_node_time: waitTime,
      position_x: positionX,
      position_y: positionY,
      label: step.node_structure?.name ?? 'Start',
      message: isConditionNode || isConditionChild ? null : step.node_structure
        ? {
          hasContent: step.node_structure.hasContent,
          has_words_limit: step.node_structure.has_words_limit,
          words_limit: step.node_structure.words_limit,
          content: step.node_structure.content,
        }
        : null,
      node_data: JSON.stringify({ "label": step.node_structure?.name, "iconType": step.node_structure?.key, "subtitle": step.node_structure?.name, "wait_time": waitTime, "menuIcon": "bi bi-three-dots-vertical" }),

      // node_data: isConditionNode || isConditionChild ?  JSON.stringify({"label":step.node_structure?.name ,"iconType":step.node_structure?.key,"subtitle":step.node_structure?.name ,"wait_time":waitTime}) : JSON.stringify(step.node_structure || {}),
      action_key: step.node_structure?.key ?? undefined, // ✅ Save key if present
      node_style: JSON.stringify(styleObject)
    };
    if (isConditionChild) {
      conditionBranchToggle = !conditionBranchToggle;
    }
    nodeInserts.push(node);
    positionX +=
      isConditionChild
        ? conditionBranchToggle ? -20 : 20  // <-- Toggle -50, 50
        : positionX;
    positionY += positionPlus;
    if (parentId) {
      edgeInserts.push({
        id: uuidv4(),
        campaign_id: campaignId,
        source_node_id: parentId,
        target_node_id: nodeUUID,
        condition: conditionKey,
        label: conditionLabel,
        edges_style: {
          "stroke": "#3B3B40",
          "strokeWidth": 2,
          "strokeDasharray": "4 2"
        },
        labelStyle: {
          "fontSize": 12,
          "fontWeight": 600
        },
        labelBgStyle: {
          "fill": "#FCDCDC",
          "color": "#222"
        }
      });
    }

    if (isConditionNode && step.node_structure?.branches) {
      Object.entries(step.node_structure.branches).forEach(([branchKey, branchVal]) => {
        if (branchVal.next_node) {
          handleNode(branchVal.next_node, nodeUUID, branchVal.label, branchKey, true, 50);
        }
      });
    }
  };
  console.log("nodes----", nodes);

  //   aiFlowJson.forEach((step: AIFlowStep) => {
  //     const parentId = step.previous_step_id !== undefined ? nodes.get(step.previous_step_id) ?? null : null;
  //     console.log("parentId====1",parentId,step);

  //     handleNode(step, parentId);
  //   if (step?.node_structure?.type === 'condition') {
  //     console.log("Skipping condition children for:", step);

  //     return; // this just ends the current forEach iteration
  //   }
  // console.log("yessss");

  //   });
  let cd = 0
  for (const step of aiFlowJson) {

    const parentId = step.previous_step_id !== undefined ? nodes.get(step.previous_step_id) ?? null : null;
    console.log("parentId====1", parentId, step);

    handleNode(step, parentId,);

    if (step?.node_structure?.type === 'condition') {
      cd++;
      // completely stop looping
    }
    if (cd > 1) {
      console.log("Skipping condition children for:", step);
      // break;
    }

    console.log("yessss");
  }


  return { nodeInserts, edgeInserts };
}


export function transformAIFlowToDBModels(aiFlowJson: any, campaignId: string): TransformedDBModels {
  const nodes = new Map<number, string>();
  const nodePositions = new Map<string, { x: number, y: number }>();
  const nodeInserts: CampaignNode[] = [];
  const edgeInserts: CampaignNodeEdge[] = [];

  let conditionBranchToggle = true;
  let conditionBranchCounter = 0;

  const defaultX = 100;
  const defaultY = 20;
  const verticalGap = 110;
  const baseHorizontalOffset = 650;

  const handleNode = (
    step: AIFlowStep,
    parentId: string | null = null,
    conditionLabel: string | null = null,
    conditionKey: string | null = null,
    isConditionChild: boolean = false,
    conditionDepth: number = 1  // new: default 1
  ) => {
    const nodeUUID = uuidv4();
    nodes.set(step.step_id, nodeUUID);

    let positionX = defaultX;
    let positionY = defaultY;

    if (parentId && nodePositions.has(parentId)) {
      const parentPos = nodePositions.get(parentId)!;
      if (isConditionChild) {
        conditionBranchCounter++;

        conditionBranchToggle = !conditionBranchToggle;
        const xOffset = conditionDepth == 1 ? baseHorizontalOffset : baseHorizontalOffset / conditionDepth; // Decreasing offset
        positionX = parentPos.x + (conditionBranchToggle ? -xOffset : xOffset);

        positionY = parentPos.y + 300;
      } else {
        positionX = parentPos.x;

        positionY = parentPos.y + verticalGap;
      }
    }

    nodePositions.set(nodeUUID, { x: positionX, y: positionY });

    const waitTime = step.wait_time === 'immediate'
      ? 0
      : step.wait_time?.includes('day')
        ? parseInt(step.wait_time) * 1440
        : step.wait_time?.includes('hour')
          ? parseInt(step.wait_time) * 60
          : step.wait_time?.includes('minute')
            ? parseInt(step.wait_time)
            : null;

    const isConditionNode = step.node_structure?.type === 'condition';

    const styleObject = {
      width: 352,
      height: 66,
      backgroundColor: "#ffffff",
      border: "1px solid #ccc",
      borderRadius: "8px",
      padding: "12px 16px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center"
    };
    const message = isConditionNode
      ? {}
      : (step.node_structure && step.node_structure?.hasContent)
        ? step.node_structure.channel === 'Email'
          ? (() => {
            const content: any = step?.node_structure?.content || {};
            console.log("content---", content);

            // const subjectMatch = content?.match(/^subject:\s*(.+)\n/i);
            // const subject = subjectMatch ? subjectMatch[1].trim() : "";
            // const messageBody = subjectMatch
            //   ? content.replace(subjectMatch[0], "").trim()
            //   : content.trim();
            const subject = content?.subject;
            const messageBody = content?.body;
            return {
              cc: "",
              bcc: "",
              subject,
              message: `<p>${messageBody?.replace(/\n\n/g, "</p><p>").replace(/\n/g, "<br>")}</p>`,
              alternate_message: ""
            };
          })()
          : {
            message: step?.node_structure?.content
          }
        : {}
    console.log("message----", message);

    const node: CampaignNode = {
      id: nodeUUID,
      campaign_id: campaignId,
      node_type: isConditionNode
        ? 'condition'
        : isConditionChild
          ? 'condition_branch'
          : step.node_structure?.type ?? 'start',
      type: isConditionNode || isConditionChild ? '' : step.node_structure?.channel ?? '',
      wait_node_time: waitTime,
      position_x: positionX,
      position_y: positionY,
      label: step.node_structure?.name ?? 'Start',
      // message: (isConditionNode && step.node_structure?.hasContent )  ? {} : step.node_structure
      //   ? {
      //     hasContent: step.node_structure.hasContent,
      //     has_words_limit: step.node_structure.has_words_limit,
      //     words_limit: step.node_structure.words_limit,
      //     content:  step.node_structure.content ,
      //   }
      //   : {},
      message: message,
      node_data: JSON.stringify({
        label: step.node_structure?.name,
        iconType: step.node_structure?.key,
        subtitle: step.node_structure?.name,
        wait_time: waitTime,
        menuIcon: "bi bi-three-dots-vertical",
        message
      }),
      action_key: step.node_structure?.key ?? undefined,
      node_style: JSON.stringify(styleObject)
    };

    nodeInserts.push(node);

    if (parentId) {
      edgeInserts.push({
        id: uuidv4(),
        campaign_id: campaignId,
        source_node_id: parentId,
        target_node_id: nodeUUID,
        condition: conditionKey,
        label: conditionLabel,
        edges_style: {
          stroke: "#3B3B40",
          strokeWidth: 2,
          strokeDasharray: "4 2"
        },
        labelStyle: {
          fontSize: 12,
          fontWeight: 600
        },
        labelBgStyle: {
          fill: conditionLabel == "Yes" ? "#D4F8D4" : "#FCDCDC",
          color: "#222"
        }
      });
    }

    // Handle condition branches recursively
    if (isConditionNode && step.node_structure?.branches) {
      Object.entries(step.node_structure.branches).forEach(([branchKey, branchVal]) => {
        if (branchVal.next_node) {
          console.log("branchKey------------",branchKey);

          handleNode(branchVal.next_node, nodeUUID, branchVal.label, branchKey, true, conditionDepth + 1);
        }
      });
    }
  };

  for (const step of aiFlowJson) {
    const parentId = step.previous_step_id !== undefined ? nodes.get(step.previous_step_id) ?? null : null;
    handleNode(step, parentId);
  }

  return { nodeInserts, edgeInserts };
}
export function bbtransformAIFlowToDBModels(aiFlowJson: any, campaignId: string): TransformedDBModels {
  const nodes = new Map<number, string>();
  const nodePositions = new Map<string, { x: number, y: number }>();
  const nodeInserts: CampaignNode[] = [];
  const edgeInserts: CampaignNodeEdge[] = [];

  const conditionBranchIndexMap = new Map<string, number>(); // NEW

  const defaultX = 100;
  const defaultY = 20;
  const verticalGap = 110;
  const baseHorizontalOffset = 650;

  const handleNode = (
    step: AIFlowStep,
    parentId: string | null = null,
    conditionLabel: string | null = null,
    conditionKey: string | null = null,
    isConditionChild: boolean = false,
    conditionDepth: number = 1
  ) => {
    const nodeUUID = uuidv4();
    nodes.set(step.step_id, nodeUUID);

    let positionX = defaultX;
    let positionY = defaultY;

    if (parentId && nodePositions.has(parentId)) {
      const parentPos = nodePositions.get(parentId)!;

      if (isConditionChild) {
        const currentIndex = conditionBranchIndexMap.get(parentId) || 0;
        conditionBranchIndexMap.set(parentId, currentIndex + 1);

        const branchOffsetMultiplier = Math.floor(currentIndex / 2) + 1;
        const direction = currentIndex % 2 === 0 ? -1 : 1;
        const xOffset = (baseHorizontalOffset / conditionDepth) * branchOffsetMultiplier;

        positionX = parentPos.x + (direction * xOffset);
        positionY = parentPos.y + 300;
      } else {
        positionX = parentPos.x;
        positionY = parentPos.y + verticalGap;
      }
    }

    nodePositions.set(nodeUUID, { x: positionX, y: positionY });

    const waitTime = step.wait_time === 'immediate'
      ? 0
      : step.wait_time?.includes('day')
        ? parseInt(step.wait_time) * 1440
        : step.wait_time?.includes('hour')
          ? parseInt(step.wait_time) * 60
          : step.wait_time?.includes('minute')
            ? parseInt(step.wait_time)
            : null;

    const isConditionNode = step.node_structure?.type === 'condition';

    const styleObject = {
      width: 352,
      height: 66,
      backgroundColor: "#ffffff",
      border: "1px solid #ccc",
      borderRadius: "8px",
      padding: "12px 16px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center"
    };

    const node: CampaignNode = {
      id: nodeUUID,
      campaign_id: campaignId,
      node_type: isConditionNode
        ? 'condition'
        : isConditionChild
          ? 'condition_branch'
          : step.node_structure?.type ?? 'start',
      type: isConditionNode || isConditionChild ? '' : step.node_structure?.channel ?? '',
      wait_node_time: waitTime,
      position_x: positionX,
      position_y: positionY,
      label: step.node_structure?.name ?? 'Start',
      message: isConditionNode || isConditionChild ? null : step.node_structure
        ? {
          hasContent: step.node_structure.hasContent,
          has_words_limit: step.node_structure.has_words_limit,
          words_limit: step.node_structure.words_limit,
          content: step.node_structure.content,
        }
        : null,
      node_data: JSON.stringify({
        label: step.node_structure?.name,
        iconType: step.node_structure?.key,
        subtitle: step.node_structure?.name,
        wait_time: waitTime,
        menuIcon: "bi bi-three-dots-vertical"
      }),
      action_key: step.node_structure?.key ?? undefined,
      node_style: JSON.stringify(styleObject)
    };

    nodeInserts.push(node);

    if (parentId) {
      edgeInserts.push({
        id: uuidv4(),
        campaign_id: campaignId,
        source_node_id: parentId,
        target_node_id: nodeUUID,
        condition: conditionKey,
        label: conditionLabel,
        edges_style: {
          stroke: "#3B3B40",
          strokeWidth: 2,
          strokeDasharray: "4 2"
        },
        labelStyle: {
          fontSize: 12,
          fontWeight: 600
        },
        labelBgStyle: {
          fill: "#FCDCDC",
          color: "#222"
        }
      });
    }

    // Recursively handle condition branches
    if (isConditionNode && step.node_structure?.branches) {
      Object.entries(step.node_structure.branches).forEach(([branchKey, branchVal]) => {
        if (branchVal.next_node) {
          handleNode(branchVal.next_node, nodeUUID, branchVal.label, branchKey, true, conditionDepth + 1);
        }
      });
    }
  };

  for (const step of aiFlowJson) {
    const parentId = step.previous_step_id !== undefined ? nodes.get(step.previous_step_id) ?? null : null;
    handleNode(step, parentId);
  }

  return { nodeInserts, edgeInserts };
}



const makeDuplicateNode = async (id: string) => {


  const actionKeys = [CAMPAIGN_FLOW_ACTONS.condition_accepted_invite,
  CAMPAIGN_FLOW_ACTONS.condition_has_email,
  CAMPAIGN_FLOW_ACTONS.condition_has_phone_number,
  CAMPAIGN_FLOW_ACTONS.condition_is_email_verified,
  CAMPAIGN_FLOW_ACTONS.condition_link_clicked]

  const isDelete = await prisma.campaignNodes.findMany({
    where: {
      id,
      action_key: {
        in: actionKeys, // <- this must be an array
      },
    },
  });

  if (isDelete.length > 0) {
    return false;
  }

  const edges = await prisma.campaignNodesEdges.findFirst({
    where: { source_node_id: id }
  })

  const node = await findNodeById(id);
  const uuid = uuidv4();
  const createNewNode = await prisma.campaignNodes.create({
    data: {
      id: uuid,
      campaign_id: node?.campaign_id || '',        // ✅ corrected
      node_type: node?.type || 'default',
      type: node?.type || 'default',
      wait_node_time: node?.wait_node_time || null, // ✅ corrected
      position_x: Math.floor(node?.position_x || 0), // ✅ corrected
      position_y: Math.floor(node?.position_y  || 0) + 50, // ✅ corrected
      label: node?.label || '',                     // ✅ corrected
      message: node?.message || {},                 // ✅ corrected
      node_style: node?.node_style
        ? node.node_style
        : null,                                     // ✅ corrected
      node_data: node?.node_data
        || null,                                     // ✅ corrected
      action_key: node?.action_key || ''            // ✅ corrected
    }
  });


  if (edges) {
    const target_node_id = edges?.target_node_id;
    await prisma.campaignNodesEdges.update({
      where: { id: edges?.id },
      data: { target_node_id: createNewNode.id }
    });
    const data = {
      campaign_id: edges?.campaign_id,
      source_node_id: createNewNode.id,
      target_node_id: target_node_id,
      edges_style: edges?.edges_style,
      label: edges?.label,
      labelStyle: edges?.labelStyle,
      labelBgStyle: edges?.labelBgStyle

    }

    await prisma.campaignNodesEdges.create({
      data: {
        campaign_id: edges?.campaign_id,
        source_node_id: createNewNode.id,
        target_node_id: target_node_id,
        edges_style: edges?.edges_style ?? Prisma.DbNull,
        label: edges?.label,
        labelStyle: edges?.labelStyle ?? Prisma.DbNull,
        labelBgStyle: edges?.labelBgStyle ?? Prisma.DbNull
      }
    });
  } else {

    await prisma.campaignNodesEdges.create({
      data: {
        campaign_id: node?.campaign_id || "",
        source_node_id: node?.id || "",
        target_node_id: createNewNode.id || "",
        edges_style: Prisma.DbNull,
        label: null,
        labelStyle: Prisma.DbNull,
        labelBgStyle: Prisma.DbNull
      }
    });

  }

  return true;
};

const CampaignService = {
  findMany,
  saveCampaignFlow,
  updateStatus,
  softDelete,
  getCampaignFlow,
  saveCampaignSchedule,
  saveCampaignLeads,
  listCampaignLeads,
  createCampaign,
  transformAIFlowToDBModels,
  saveCampaignFlowFromAi,
  findCampaignById,
  nodeDelete,
  updateNode,
  findNodeById,
  makeDuplicateNode,
  removeLeadFromAllCampaignAudiences,
  removeAudienceFromCampaign
};

export default CampaignService;
