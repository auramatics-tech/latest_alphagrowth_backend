import cron from 'node-cron';
import axios from 'axios';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Store cron task reference for cleanup
let cronTask: cron.ScheduledTask | null = null;

interface Lead {
  id: string;
  name: string;
  lastMessageDate: string;
}

interface LinkedInInboxRequest {
  connectionIds: string[];
  leads: Lead[];
  callbackUrl: string;
}

// Function to fetch LinkedIn inbox data and send to scraper
async function fetchLinkedInInbox(): Promise<void> {
  console.log('🔄 Starting LinkedIn inbox fetch cron job...');
  
  try {
    // Get yesterday's date as default
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    // Get all unique leads from CampaignWorker table
    const workerLeads = await prisma.campaignWorker.findMany({
      select: {
        lead_id: true,
        campaign_identity_id: true,
      },
      distinct: ['lead_id'],
      orderBy: {
        lead_id: 'asc'
      }
    });

    console.log(`👥 Found ${workerLeads.length} unique leads in CampaignWorker table`);

    if (workerLeads.length === 0) {
      console.log('ℹ️  No leads found in CampaignWorker table, skipping inbox fetch');
      return;
    }

    // Extract unique identity IDs and prepare leads with last message dates
    const identityIds = new Set<string>();
    const leadsArray: Lead[] = [];

    for (const workerLead of workerLeads) {
      try {
        // Add identity ID to the set
        identityIds.add(workerLead.campaign_identity_id);

        // Get lead details
        const leadDetails = await prisma.leads.findUnique({
          where: { id: workerLead.lead_id }
        });

        if (!leadDetails) {
          console.log(`⚠️  Lead ${workerLead.lead_id} not found in leads table, skipping`);
          continue;
        }

        // Find the most recent LinkedIn message for this lead in inbox
        const lastMessage = await prisma.inbox.findFirst({
          where: {
            OR: [
              { from: workerLead.lead_id },
              { to: workerLead.lead_id }
            ],
            type: {
              in: ['linkedin_message_sent', 'linkedin_message_received', 'linkedin_message']
            }
          },
          orderBy: {
            id: 'desc'
          }
        });

        let lastMessageDate = yesterday; // Default to yesterday

        if (lastMessage && lastMessage.message) {
          try {
            const messageData = JSON.parse(lastMessage.message);
            
            // Use message date if available, otherwise use yesterday
            if (messageData.datetime || messageData.timestamp) {
              lastMessageDate = new Date(messageData.datetime || messageData.timestamp);
            }
          } catch (parseError) {
            console.error(`❌ Error parsing message for lead ${workerLead.lead_id}:`, parseError);
          }
        }

        // Add lead to array
        leadsArray.push({
          id: workerLead.lead_id,
          name: `${leadDetails.first_name || ''} ${leadDetails.last_name || ''}`.trim() || leadDetails.profile_url || 'Unknown Lead',
          lastMessageDate: lastMessageDate.toISOString()
        });

        console.log(`📋 Lead ${workerLead.lead_id}: Last message date = ${lastMessageDate.toISOString()}, Identity ID = ${workerLead.campaign_identity_id}`);

      } catch (error) {
        console.error(`❌ Error processing lead ${workerLead.lead_id}:`, error);
        
        // Still add identity ID even if lead processing fails
        identityIds.add(workerLead.campaign_identity_id);
        
        // Add lead with yesterday date as fallback
        leadsArray.push({
          id: workerLead.lead_id,
          name: 'Unknown Lead',
          lastMessageDate: yesterday.toISOString()
        });
      }
    }

    // Convert identity IDs to array
    const connectionIdsArray = Array.from(identityIds);

    console.log(`📊 Processed ${leadsArray.length} leads with ${connectionIdsArray.length} unique identity IDs`);

    // Prepare request payload
    const requestPayload: LinkedInInboxRequest = {
      connectionIds: connectionIdsArray,
      leads: leadsArray,
      callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:8000'}/campaigns/update-inbox`
    };

    console.log(`📤 Sending inbox fetch request with ${requestPayload.connectionIds.length} connections and ${requestPayload.leads.length} leads`);
    console.log(`🔗 Callback URL: ${requestPayload.callbackUrl}`);

    // Send request to LinkedIn scraper service
    const response = await axios.post(
      'http://localhost:8080/api/v1/linkedin-inbox',
      requestPayload,
      {
        timeout: 30000, // 30 second timeout
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    console.log(`✅ LinkedIn inbox fetch request sent successfully - Status: ${response.status}`);
    console.log(`📡 Response:`, response.data);

  } catch (error: any) {
    console.error('❌ Error in LinkedIn inbox fetch cron job:', error);
    
    if (error.response) {
      console.error(`📡 Response error: ${error.response.status} - ${error.response.statusText}`);
      console.error(`📄 Response data:`, error.response.data);
    } else if (error.request) {
      console.error('📡 No response received from LinkedIn scraper service');
    } else {
      console.error('⚙️  Request setup error:', error.message);
    }
  }
}

// Schedule cron job to run every hour
export function startLinkedInInboxCron(): void {
  console.log('🕐 Starting LinkedIn inbox cron job - will run every hour');
  
  // Run every hour at minute 0 (e.g., 1:00, 2:00, 3:00, etc.)
  cronTask = cron.schedule('0 * * * *', async () => {
    console.log(`\n🕐 LinkedIn inbox cron triggered at ${new Date().toISOString()}`);
    await fetchLinkedInInbox();
  }, {
    scheduled: true,
    timezone: "UTC"
  });

  console.log('✅ LinkedIn inbox cron job scheduled successfully');
  
  // Optionally run immediately for testing
  if (process.env.NODE_ENV === 'development' || process.env.RUN_CRON_IMMEDIATELY === 'true') {
    console.log('🧪 Development mode: Running LinkedIn inbox fetch immediately');
    setTimeout(() => {
      fetchLinkedInInbox();
    }, 5000); // Run after 5 seconds
  }
}

// Stop cron job (for graceful shutdown)
export function stopLinkedInInboxCron(): void {
  console.log('🛑 Stopping LinkedIn inbox cron job');
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }
}

// Export the fetch function for manual testing
export { fetchLinkedInInbox }; 