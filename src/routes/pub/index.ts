import express from 'express';

import authRoute from './auth.route';
import onBoardingRoute from './onBoarding.route';
import campaignRoute from './campaign.route';
import campaignRoutesRoute from './campaignRoutes';
import defaultTemplatesRoute from './defaultTemplates.routes';
import campaignIdentitiesRoute from './campaignIdentities.routes';
import linkedinConnectionRoute from './linkedinConnection.routes';
import leadsRoute from './leads.route';
import audienceRoute from './audience.route';
import peopleRoute from './people.route';
import campaignLeadRoute from "./campaignLeads.routes"
import  uploadRoute from "./upload.route"
import inboxRoute from "./inbox.route"
import icpRoutes from "./icp.route"
import gtmRoutes from "./gtm.route"
// import campaignsRoute from './campaign.route';
// import audienceRoutes  from './audience.route';
// import leadsRoutes  from './leads.route';
// import campaignIdentitiesRoutes from './campaignIdentities.routes';
// import defaultTemplatesRoutes from './defaultTemplates.routes';
import identitiesRoute from './identities.route';
import { CampaignLeadsController } from '../../controllers/campaignLeads.Controller';
import businessRoute from "./business.route"
const router = express.Router();

const defaultRoutes = [
  {
    path: '/auth',
    route: authRoute,
  },
  {
    path: '/onboarding',
    route: onBoardingRoute,
  },
  {
    path: '/campaigns',
    route: campaignRoute,
  },
  {
    path: '/campaign-routes',
    route: campaignRoutesRoute,
  },
  {
    path: '/default-templates',
    route: defaultTemplatesRoute,
  },
  {
    path: '/campaign-identities',
    route: campaignIdentitiesRoute,
  },
  {
    path: '/linkedin-connection',
    route: linkedinConnectionRoute,
  },
  {
    path: '/leads',
    route: leadsRoute,
  },
   {
    path: '/campaign-leads',
    route: campaignLeadRoute,
  },
  {
    path: '/audience',
    route: audienceRoute,
  },
  {
    path: '/people',
    route: peopleRoute,
  },
  {
    path: '/linkedin-connections',
    route: linkedinConnectionRoute,
  },
  {
    path: '/identities',
    route: identitiesRoute
  },
   {
    path: '/upload',
    route: uploadRoute
  },
  {
    path : '/inbox',
        route: inboxRoute
  },
    {
    path : '/icp',
        route: icpRoutes
  },
  {
    path : '/gtm',
    route : gtmRoutes
  },
    {
    path : '/business',
    route : businessRoute
  }
];

defaultRoutes.forEach((route) => {
  router.use(route.path, route.route);
});

export default router;
