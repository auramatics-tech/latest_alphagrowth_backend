import { Request, Response } from 'express';
import prisma from '../client';
import axios from 'axios';

export class LinkedinConnectionController {
  // async create(req: Request, res: Response): Promise<void> {
  //   try {
  //     const { data, type, identity_id } = req.body;

  //     // Create connection data object
  //     const connectionData = data;

  //     const connectionRequest = await prisma.identity_connection_request.create({
  //       data: {
  //         identity_id,
  //         type: type || 'LINKEDIN',
  //         connection_status: '0',
  //         connection_data: JSON.stringify(connectionData)
  //       }
  //     });
  //       res.status(201).json({
  //       message: 'LinkedIn connection request created successfully',
  //       data: {
  //         id: connectionRequest.id,
  //         identity_id: connectionRequest.identity_id,
  //         status: connectionRequest.connection_status,
  //         type: connectionRequest.type,
  //         created_at: connectionRequest.created_at
  //       }
  //     });
  //   } catch (error) {
  //     console.error('Error creating LinkedIn connection:', error);
  //     res.status(500).json({ error: 'Internal server error' });
  //   }
  // }
  async create(req: Request, res: Response): Promise<void> {
    try {
      const { data, type, identity_id } = req.body;
      let sacrapperData;
      const connectionData = data;
      const connectionType = type?.toUpperCase() || 'LINKEDIN';
console.log("identity_id--",identity_id);
 let connectionStatus = connectionType == `LINKEDIN` ? "requested" : "loggedin"
      let connectionRequest = await prisma.identity_connection_request.findFirst({
        where: {
          identity_id,
          type: connectionType,
        },
      });

      if (connectionRequest) {

        connectionRequest = await prisma.identity_connection_request.update({
          where: { id: connectionRequest.id },
          data: {
            connection_status: connectionStatus,
            connection_data: JSON.stringify(connectionData),
          },
        });
      } else {
        connectionRequest = await prisma.identity_connection_request.create({
          data: {
            identity_id,
            type: connectionType,
            connection_status: connectionStatus,
            connection_data: JSON.stringify(connectionData),
          },
        });
      }


      res.status(201).json({
        message: 'LinkedIn connection request created successfully 1',
        data: {
          id: connectionRequest.id,
          identity_id: connectionRequest.identity_id,
          status: connectionRequest.connection_status,
          type: connectionRequest.type,
          created_at: connectionRequest.created_at,
          sacrapperData
        },
      });
      if (type.toUpperCase() === 'LINKEDIN') {
        try {
          const apiResponse = await axios.post(
            `${process.env.LINKEDIN_URL}/api/v1/linkedin-connections/${connectionRequest.id}`,
            {
              connection_data: {
                email: connectionData.email,
                password: connectionData.password,
              },
            },
            {
              headers: {
                'Content-Type': 'application/json',
                Cookie: `tknBeSec=Bearer%20eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6InR1c2hhcmphaW4zMTA1QGdtYWlsLmNvbSIsIm9yZ2FuaXphdGlvbklkIjoiZHVuY2FuaGVhcmluZyIsImlkIjoyLCJpc1ZlcmlmaWVkIjp0cnVlLCJhY2NlcHRlZFRlcm1zQW5kQ29uZGl0aW9ucyI6MSwiaWF0IjoxNzQ3NjcyOTI0LCJleHAiOjE3NDg5Njg5MjR9.7-3q9SzDX698uIFsgDonm20CNvc1PQXV9dYELnfnX4g`,
              },
            }
          );
          console.log("apiResponse--------", apiResponse);

          sacrapperData = apiResponse.data
          console.log('API success:------1', apiResponse.data);
        } catch (error) {
          console.error('API error:', error);
        }

      }

      // Send response first

      return;
      // Fire the API call without waiting (fire-and-forget)

    } catch (error) {
      console.log("er----------",error);

      console.error('Error creating LinkedIn connection:', error);
      res.status(500).json({ error: 'Internal server error' });
    }

  }
  async bcreate(req: Request, res: Response): Promise<void> {
    try {
      const { data, type, identity_id } = req.body;
      let sacrapperData;
      const connectionData = data;

      const connectionRequest = await prisma.identity_connection_request.create({
        data: {
          identity_id,
          type: type || 'LINKEDIN',
          connection_status: 'requested',
          connection_data: JSON.stringify(connectionData),
        },
      });
      res.status(201).json({
        message: 'LinkedIn connection request created successfully 1',
        data: {
          id: connectionRequest.id,
          identity_id: connectionRequest.identity_id,
          status: connectionRequest.connection_status,
          type: connectionRequest.type,
          created_at: connectionRequest.created_at,
          sacrapperData
        },
      });
      if (type.toUpperCase() === 'LINKEDIN') {
        try {
          const apiResponse = await axios.post(
            `${process.env.LINKEDIN_URL}/api/v1/linkedin-connections/${connectionRequest.id}`,
            {
              connection_data: {
                email: connectionData.email,
                password: connectionData.password,
              },
            },
            {
              headers: {
                'Content-Type': 'application/json',
                Cookie: `tknBeSec=Bearer%20eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6InR1c2hhcmphaW4zMTA1QGdtYWlsLmNvbSIsIm9yZ2FuaXphdGlvbklkIjoiZHVuY2FuaGVhcmluZyIsImlkIjoyLCJpc1ZlcmlmaWVkIjp0cnVlLCJhY2NlcHRlZFRlcm1zQW5kQ29uZGl0aW9ucyI6MSwiaWF0IjoxNzQ3NjcyOTI0LCJleHAiOjE3NDg5Njg5MjR9.7-3q9SzDX698uIFsgDonm20CNvc1PQXV9dYELnfnX4g`,
              },
            }
          );
          console.log("apiResponse--------", apiResponse);

          sacrapperData = apiResponse.data
          console.log('API success:------1', apiResponse.data);
        } catch (error) {
          console.error('API error:', error);
        }

      }

      // Send response first

      return;
      // Fire the API call without waiting (fire-and-forget)

    } catch (error) {
      console.error('Error creating LinkedIn connection:', error);
      res.status(500).json({ error: 'Internal server error' });
    }

  }

  async verify(req: Request, res: Response): Promise<void> {
    try {
      const { data, type, code, connection_id } = req.body;
      let sacrapperData;
      const connectionData = data;
      let bodyData = {}
      let url = '';
      res.status(201).json({
        message: 'LinkedIn connection request created successfully',

      });

      if (type == 'email') {
        bodyData = {
          connectionId: connection_id,
          code: code,
        }
        url = `${process.env.LINKEDIN_URL}/api/v1/linkedin-connections/verify_linkdin/code`
      }
      if (type == 'capcha') {
        bodyData = {
          connectionId: connection_id,
          answer: code,
        }
        url = `${process.env.LINKEDIN_URL}/api/v1/linkedin-connections/verify_linkdin/capcha`
      }


      try {
        console.log("url-----", url);

        const apiResponse = await axios.post(
          url,
          {
            ...bodyData
          },
          {
            headers: {
              'Content-Type': 'application/json',
              Cookie: `tknBeSec=Bearer%20eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6InR1c2hhcmphaW4zMTA1QGdtYWlsLmNvbSIsIm9yZ2FuaXphdGlvbklkIjoiZHVuY2FuaGVhcmluZyIsImlkIjoyLCJpc1ZlcmlmaWVkIjp0cnVlLCJhY2NlcHRlZFRlcm1zQW5kQ29uZGl0aW9ucyI6MSwiaWF0IjoxNzQ3NjcyOTI0LCJleHAiOjE3NDg5Njg5MjR9.7-3q9SzDX698uIFsgDonm20CNvc1PQXV9dYELnfnX4g`,
            },
          }
        );
        console.log("apiResponse--------", apiResponse);

        sacrapperData = apiResponse.data
        console.log('API success:------1', apiResponse.data);
      } catch (error) {
        console.error('API error:', error);
      }


      // Send response first

      return;
      // Fire the API call without waiting (fire-and-forget)

    } catch (error) {
      console.error('Error creating LinkedIn connection:', error);
      res.status(500).json({ error: 'Internal server error' });
    }

  }
  async getByIdentityId(req: Request, res: Response): Promise<void> {
    try {
      const { identity_id } = req.params;

      const connections = await prisma.identity_connection_request.findMany({
        where: {
          identity_id,
          type: 'LINKEDIN'
        },
        orderBy: {
          created_at: 'desc'
        }
      });

      res.status(200).json({
        message: 'LinkedIn connections retrieved successfully',
        data: connections
      });
    } catch (error) {
      console.error('Error retrieving LinkedIn connections:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async createSmtpDetails(req: Request, res: Response): Promise<void> {
    try {
      const { data, type, identity_id } = req.body;

      // data should contain smtp and imap objects
      const connectionData = data;

      const connectionRequest = await prisma.identity_connection_request.create({
        data: {
          identity_id,
          type: type || 'SMTP',
          connection_status: 'requested',
          connection_data: JSON.stringify(connectionData)
        }
      });

      res.status(201).json({
        message: 'SMTP/IMAP connection request created successfully',
        data: {
          id: connectionRequest.id,
          identity_id: connectionRequest.identity_id,
          status: connectionRequest.connection_status,
          type: connectionRequest.type,
          created_at: connectionRequest.created_at
        }
      });
    } catch (error) {
      console.error('Error creating SMTP/IMAP connection:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async signOut(req: Request, res: Response): Promise<void> {
    try {
      const { identity_id, } = req.params;
      const {type="LINKEDIN"} = req.body

      // Find the active LinkedIn connection
      const connection = await prisma.identity_connection_request.findFirst({
        where: {
          identity_id,
          type: type,
          connection_status: 'loggedin'
        },
        orderBy: {
          created_at: 'desc' //  fetch the latest one
        }
      });

      if (!connection) {
        res.status(404).json({
          status: false,
          message: 'No active LinkedIn connection found for this identity'
        });
        return;
      }

      // Update the connection status to 0
      const updatedConnection = await prisma.identity_connection_request.update({
        where: {
          id: connection.id
        },
        data: {
          connection_status: 'requested',
          updated_at: new Date()
        }
      });

      res.status(200).json({
        status: true,
        message: 'Successfully signed out from LinkedIn',
        data: updatedConnection
      });
    } catch (error) {
      console.error('Error signing out from LinkedIn:', error);
      res.status(500).json({
        status: false,
        error: 'Internal server error'
      });
    }
  }

  // Update connection status by ID
  async updateStatus(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const { new_status, capcha_data ,profileUrl } = req.body;


    try {
      const connection = await prisma.identity_connection_request.findUnique({
        where: { id },
      });

      if (!connection) {
        res.status(404).json({ message: 'Request not found' });
        return;
      }

      const updateData: any = {
        connection_status: new_status,
        capcha_data
      };
      console.log("updateData---", updateData);
      if (new_status === 'verificationCodeFailed') {
        updateData.verification_code = null;
      }

      await prisma.identity_connection_request.update({
        where: { id },
        data: updateData,
      });

      await prisma.identities.update({
        where: { id : connection.identity_id },
        data:  {image:profileUrl},
      });

      res.status(200).json({ message: 'Status updated successfully' });
    } catch (error) {
      console.error('Error updating connection request:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }


  async getVerificationCode(req: Request, res: Response): Promise<void> {
    const { connectionId } = req.params;

    try {
      if (!connectionId) {
        res.status(400).json({ message: 'Missing connectionId' });
        return;
      }

      const connection = await prisma.identity_connection_request.findUnique({
        where: { id: connectionId },
        select: {
          id: true,
          verification_code: true,
          connection_status: true,
          created_at: true,
        },
      });

      if (!connection) {
        res.status(404).json({ message: 'Connection request not found' });
        return;
      }

      res.status(200).json({
        message: 'Verification code retrieved successfully',
        connection_requests: [connection], // match frontend structure
      });
    } catch (error) {
      console.error('Error retrieving verification code:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async checkConnectionStatus(req: Request, res: Response): Promise<void> {
    const { connectionRequestId } = req.params;

    try {
      const connection = await prisma.identity_connection_request.findUnique({
        where: { id: connectionRequestId },
        select: {
          id: true,
          connection_status: true,
          capcha_data: true
        },
      });

      if (!connection) {
        res.status(404).json({ message: 'Connection request not found' });
        return;
      }

      res.status(200).json({
        capcha_data: connection.capcha_data,
        connection_status: connection.connection_status,
      });
    } catch (err) {
      console.error('Error checking connection status:', err);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

}
