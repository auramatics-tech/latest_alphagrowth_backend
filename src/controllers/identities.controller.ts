import catchAsync from '../utils/catchAsync';
import { UserService } from '../services';
import puppeteer from 'puppeteer';
import IdentityService from '../services/identities.services';
import { createOAuthClient, sendMail } from '../../utils/gmail';
import { google } from 'googleapis';



const createIdentity = catchAsync(async (req, res): Promise<any> => {
  // Launch the browser and open a new blank page
  const browser = await puppeteer.launch();
  const page = await browser.newPage();

  // Navigate the page to a URL.
  await page.goto('https://developer.chrome.com/');

  // Set screen size.
  await page.setViewport({ width: 1080, height: 1024 });

  // Type into search box using accessible input name.
  await page.locator('aria/Search').fill('automate beyond recorder');

  // Wait and click on first result.
  await page.locator('.devsite-result-item-link').click();

  // Locate the full title with a unique string.
  const textSelector = await page
    .locator('text/Customize and automate')
    .waitHandle();
  const fullTitle = await textSelector?.evaluate(el => el.textContent);

  // Print the full title.
  console.log('The title of this blog post is "%s".', fullTitle);

  await browser.close();

  res.status(200).json({ status: true });
});


const addIdentity = catchAsync(async (req, res): Promise<any> => {
  // Launch the browser and open a new blank page

  const { node_id } = req.params;
  const { name, image, company_name, email, userId } = req.body;
  const data = { name, image, company_name, email, user_id: userId }
  await IdentityService.createIdentity(data);
  let message = "Identity Created successfully.";

  res.status(201).json({
    status: true,
    message: message
  });
});

const listIdentities = catchAsync(async (req, res) => {

  const { userId } = req.body;

  const data = await IdentityService.getAllIdentities(userId);

  res.status(200).json({
    status: true,
    data
  });
});

const softDeleteIdentity = catchAsync(async (req, res) => {
  const { id } = req.params;
  await IdentityService.softDeleteIdentity(id);

  res.status(200).json({
    status: true,
    message: 'Identity deleted successfully'
  });
});

const goToGoogle = catchAsync(async (req, res) => {
  const { identity_id } = req.query; // or req.params if you're using route params
  const dynamicRedirectUri = `${process.env.REDIRECT_URI}`;
  const oauth2Client = createOAuthClient(dynamicRedirectUri);

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/gmail.modify',
      'https://www.googleapis.com/auth/gmail.labels',
      'https://www.googleapis.com/auth/userinfo.email',
    ],
  });

  res.redirect(url);
})


import { Request, Response, NextFunction } from 'express';
import prisma from '../client';
import { SERVER_ERROR_RESPONSE, SUCCESS_RESPONSE } from '../apiResponse';

const authenticateTokenallBack = async (req: Request, res: Response): Promise<void> => {

  try {
    const oauth2Client = createOAuthClient();
    console.log("llll", oauth2Client);

    const { identity_id, code } = req.body;
    // const code = req.query.code;
    if (!code || typeof code !== 'string') {
      res.status(400).send('Missing or invalid authorization code');
      return;
    }

    const tokenResponse = await oauth2Client.getToken(code);
    const tokens = tokenResponse.tokens;
console.log("tokenResponse----",tokenResponse);
    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();
    const email = data.email;
console.log("data----",data);
    if (!email) {
      res.status(400).send('Failed to retrieve user email');
      return;
    }

    // Uncomment and implement DB logic if needed
    // if (tokens.refresh_token) {
    //   await GmailToken.findOneAndUpdate(
    //     { email },
    //     { refresh_token: tokens.refresh_token },
    //     { upsert: true, new: true }
    //   );
    // }
    const existingRecord = await prisma.identity_connection_request.findFirst({
      where: {

        identity_id: identity_id,
        type: "gmail",

      },
    });
console.log("existingRecord----",existingRecord);

if (existingRecord) {
  await prisma.identity_connection_request.update({
    where: { id: existingRecord.id },
    data: {
      connection_status: "loggedin",
      connection_data: JSON.stringify({ data, tokens }),
    },
  });
} else {
  await prisma.identity_connection_request.create({
    data: {
      connection_status: "loggedin",
      type: "gmail",
      identity_id: identity_id,
      connection_data: JSON.stringify({ data, tokens }),
    },
  });
}

    // res.send({ data, tokens });

    SUCCESS_RESPONSE(res, "Gmail log in successfullly")

  } catch (error) {
    console.log("error-----------in email", error);

    SERVER_ERROR_RESPONSE(res)

  }

}

const sendMailApi = catchAsync(async (req: Request, res: Response): Promise<void> => {

  const { fromEmail, toEmail, subject, body } = req.body;


  var t = await sendMail(fromEmail, toEmail, subject, body)


  SUCCESS_RESPONSE(res, "sent mail ")
});


export default {
  createIdentity, listIdentities, softDeleteIdentity,
  addIdentity,
  goToGoogle,
  authenticateTokenallBack,
  sendMailApi
};
