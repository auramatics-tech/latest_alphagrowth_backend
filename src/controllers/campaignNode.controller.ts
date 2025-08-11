import httpStatus from 'http-status';
import catchAsync from '../utils/catchAsync';
import prisma from '../client';
import ApiError from '../utils/ApiError';
import logger from '../config/logger';
import { log } from 'node:console';
// import { Prisma } from '@prisma/client'; // Removing unused import if Prisma.JsonValue is not needed directly

const updateCampaignNodeMessage = catchAsync(async (req, res) => {
  // const { nodeId } = req.params; // No longer getting nodeId from params
  const { node_id, data,audio_file } = req.body; // Get node_id and data from the body
console.log("node_id---",node_id);

  // Optional: Check if the campaign node exists before attempting update
  const campaignNodeExists = await prisma.campaignNodes.findUnique({
    where: { id: node_id }, // Use node_id from the body
  });

  if (!campaignNodeExists) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Campaign node not found');
  }

  const updatedCampaignNode = await prisma.campaignNodes.update({
    where: { id: node_id }, // Use node_id from the body
    data: {
      audio_file,
      message: data, // Save the entire data object as JSON to the message column
    },
  });

  res.send(updatedCampaignNode);
});

const listCampaignNodes = catchAsync(async (req, res) => {
  const { campaignId, nodeType, nodeId } = req.query; // Get nodeId from query params
  const where: any = {};

  if (campaignId) {
    where.campaign_id = campaignId as string;
  }

  if (nodeType) {
    where.type = nodeType as string; // Filter by the 'type' field in CampaignNodes
  }

  if (nodeId) {
    where.id = nodeId as string; // Filter by CampaignNodes ID if provided
  }

  const campaignNodes = await prisma.campaignNodes.findMany({
    where,
    select: { // Select necessary fields including message
      id: true,
      campaign_id: true,
      node_type: true,
      type: true,
      label: true,
      message: true, // Include the JSON message data
      created_at: true,
      updated_at: true,
      // Include other fields you need
    },
    orderBy: {
      created_at: 'desc'
    }
  });

  res.send(campaignNodes);
});

const getCampaignNodeMessageById = catchAsync(async (req, res) => {
  const { id } = req.params; // Get the ID from URL parameters

  const campaignNode = await prisma.campaignNodes.findUnique({
    where: { id: id as string },
    select: { // Select only the message field
      message: true
    }
  });

  if (!campaignNode || campaignNode.message === null) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Campaign node or message not found');
  }

  res.send(campaignNode.message);
});

export default {
  updateCampaignNodeMessage,
  listCampaignNodes,
  getCampaignNodeMessageById,
};
