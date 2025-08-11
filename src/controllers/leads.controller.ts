import catchAsync from '../utils/catchAsync';
import LeadsService from '../services/leads.services';
import axios from 'axios';
import IdentityService from "../services/identities.services"
import { CONNECTION_REQUEST_TYPE } from '../config/constants';
import { successHandler } from '../config/morgan';
import prisma from '../client';
import { BAD_REQUEST, SERVER_ERROR_RESPONSE } from '../apiResponse';

const listLeads = catchAsync(async (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;

  const { leads, total, totalPages } = await LeadsService.listLeads({ page, limit });

  res.status(200).json({
    status: true,
    page,
    limit,
    total,
    totalPages,
    data: leads
  });
});

const inboxListLeads = catchAsync(async (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const { userId } = req.body
  const { leads, total, totalPages } = await LeadsService.inboxListLeads({ page, limit }, userId);

  res.status(200).json({
    status: true,
    page,
    limit,
    total,
    totalPages,
    data: leads
  });
});

const createDummyLeads = catchAsync(async (req, res) => {
  const count = parseInt(req.body.count as string) || 10;

  const result = await LeadsService.createDummyLeads(count);

  res.status(201).json({
    status: true,
    message: result.message,
  });
});
const getLeadFromScrapper = catchAsync(async (req, res) => {
  try {


    const { identity_id, linkedin_search_url, import_type, post_url ,campaign_id,audience_id } = req.body;

    const identityDetail = await IdentityService.findIdentityById(identity_id);
    let linkdinConnection;
    if ((identityDetail?.connection_requests as any)?.length > 0) {
      linkdinConnection = identityDetail?.connection_requests.find((r) => r.type == CONNECTION_REQUEST_TYPE.linkedin && r.connection_status == 'loggedin')

    }
    if (!linkdinConnection?.id) {
      res.status(400).json({ success: false, message: "No linkding id is log in right now." })
    }

    let connectionId = linkdinConnection?.id
    console.log("url---------", linkedin_search_url);
    let apiUrl: any;
    let data: any = {};
    if (import_type == "basic_search") {
      apiUrl = `${process.env.LINKEDIN_URL}/api/v1/linkedin-basic-search`;
      data = {
        connectionId: connectionId || "d7142a08-5fa7-4d1a-8691-88dbd406072b",
        searchQuery: linkedin_search_url
      };
    } else if (import_type == "commented_post") {
      apiUrl = `${process.env.LINKEDIN_URL}/api/v1/linkedin-commented-posts`;
      data = {
        connectionId: connectionId || "d7142a08-5fa7-4d1a-8691-88dbd406072b",
        postUrl: post_url
      };
    } else if (import_type == "liked_post") {
      apiUrl = `${process.env.LINKEDIN_URL}/api/v1/linkedin-liked-posts`
      data = {
        connectionId: connectionId || "d7142a08-5fa7-4d1a-8691-88dbd406072b",
        postUrl: post_url
      };
    }


    const apiResponse = await axios.post(
      apiUrl,
      {
        ...data
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Cookie: `tknBeSec=Bearer%20eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6InR1c2hhcmphaW4zMTA1QGdtYWlsLmNvbSIsIm9yZ2FuaXphdGlvbklkIjoiZHVuY2FuaGVhcmluZyIsImlkIjoyLCJpc1ZlcmlmaWVkIjp0cnVlLCJhY2NlcHRlZFRlcm1zQW5kQ29uZGl0aW9ucyI6MSwiaWF0IjoxNzQ3NjcyOTI0LCJleHAiOjE3NDg5Njg5MjR9.7-3q9SzDX698uIFsgDonm20CNvc1PQXV9dYELnfnX4g`,
        },
      }
    );

    console.log("apiResponse--", apiResponse.data);
    const results: any = apiResponse.data.results;
    let bres;
    if (results.length > 0) {

      bres = await LeadsService.upsertLeadsBatch({ user_id: identityDetail?.user_id || '', leads: results ,campaign_id,audience_id})
    }
    res.status(200).json({ success: true, results })
  } catch (error) {

    console.log("error-error",error);
    
    BAD_REQUEST(res);
    return;
  }
  return;
});

const addLeads = catchAsync(async (req, res) => {

  try {
     const { userId, leads ,campaign_id,audience_id,audience_name} = req.body;
  if(!audience_id && !audience_name ){
      BAD_REQUEST(res)
      return
    }
  if (leads?.length > 0) {

    await LeadsService.upsertLeadsBatch({ user_id: userId || '', leads: leads ,campaign_id,audience_id,audience_name})
  }
  res.status(200).json({ success: true, leads })
  return;
  } catch (error) {
    console.log("error--error",error);

    SERVER_ERROR_RESPONSE(res)
  }


});


const getLeadDetail = catchAsync(async (req, res) => {
  const leadId = req.params.leadId;
  const { userId } = req.body;
  if (!leadId) {
    res.status(400).json({ success: false, message: "Lead ID is required" });
    return
  }

  const lead: any = await LeadsService.getLeadDetail(leadId);

  const owner = await prisma.user.findFirst({
    where: { id: userId }
  })
  lead.owner = owner;
  if (!lead) {
    res.status(404).json({ success: false, message: "Lead not found" });
    return
  }

  res.status(200).json({ success: true, data: lead });
});

export default {
  listLeads,
  createDummyLeads,
  getLeadFromScrapper,
  inboxListLeads,
  addLeads,
  getLeadDetail
};
