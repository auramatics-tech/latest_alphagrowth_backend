import catchAsync from '../utils/catchAsync';
import inboxService from '../services/inbox.services';
import axios from 'axios';
import IdentityService from "../services/identities.services"
import { CONNECTION_REQUEST_TYPE, INBOX_CONST } from '../config/constants';
import { successHandler } from '../config/morgan';
import { BAD_REQUEST, SUCCESS_RESPONSE } from '../apiResponse';
import prisma from '../client';

const listInboxOfLead = catchAsync(async (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const { leadId } = req.params;
 const {identity_id} = req.query ;
 if(!identity_id ){
  BAD_REQUEST(res);
  return ;
 }
  const { leads, total } = await inboxService.listInboxOfLead({ leadId,identity_id });

  res.status(200).json({
    status: true,
    total,
    data: leads
  });
});


const sendMessageToLead = catchAsync(async (req, res) => {
  try {
    const { profile_url, message, identity_id, userId } = req.body;
    const { leadId } = req.params

    const identityDetail = await IdentityService.findIdentityById(identity_id);
    console.log("identityDetail------------------", identityDetail,identity_id);
    let linkdinConnection;
    if ((identityDetail?.connection_requests as any)?.length > 0) {
      linkdinConnection = identityDetail?.connection_requests.find((r) => r.type == CONNECTION_REQUEST_TYPE.linkedin)

    }
    if (!linkdinConnection?.id) {
      BAD_REQUEST(res,"identity id not found");
      return;
    }

    const lead = await prisma.leads.findFirst({
      where: { id: leadId }
    });

    if (!lead) {
      BAD_REQUEST(res,"Lead not found");
      return
    }
    let connectionId = linkdinConnection?.id

    let url = `${process.env.LINKEDIN_URL}/api/v1/linkedin-campaign-worker/linkedin-send-message/${connectionId}`
    const response = await axios.post(
      `${url}`,
      { profile_url: lead.profile_url, message },
      // {
      //   headers: {
      //     'Content-Type': 'application/json',
      //     'Cache-Control': 'no-cache',
      //     'x-api-key': apiKey,
      //     'accept': 'application/json',
      //   },
      // }
    );
    console.log("response----", response.data);
    await prisma.inbox.create({
      data: {
        user_id:userId,
        from: userId,
        identity_id: identity_id,
        to: leadId,
        type: INBOX_CONST.send_message,
        message: message ? JSON.stringify({ message }) : null
      },
    })

    SUCCESS_RESPONSE(res);
  } catch (error) {
    console.log("error=====", error);

    BAD_REQUEST(res);
    return
  }

});



export default {
  listInboxOfLead,
  sendMessageToLead
};
