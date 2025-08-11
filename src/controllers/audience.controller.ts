
import { Request, Response, NextFunction } from 'express';
import prisma from '../client';
import { BAD_REQUEST, RECORD_FETCHED_RESPONSE, SERVER_ERROR_RESPONSE, SUCCESS_RESPONSE } from '../apiResponse';
import { findAudienceByUserId } from '../services/audience.service';
import catchAsync from '../utils/catchAsync';
export const createAudience = async (req: Request, res: Response) => {
  try {

    const { audience_name, userId, description } = req.body;


    const existingAudience = await prisma.audience.findFirst({
      where: {
        audience_name,
        created_by: userId,
      },
    });

    if (existingAudience) {

      BAD_REQUEST(res, "Duplicate audience cannot be added")
      return;
    }



    await prisma.audience.create({
      data: {
        audience_name,
        created_by: userId,
        description
      },
    });


    // res.send({ data, tokens });

    SUCCESS_RESPONSE(res, "Audience created successfully")

  } catch (error) {
    console.log("error-----------in email", error);

    SERVER_ERROR_RESPONSE(res)

  }
}


export const listAudience = catchAsync(async (req, res) => {
  try {
    const { userId } = req.body;
    const result = await findAudienceByUserId(userId);

    RECORD_FETCHED_RESPONSE(res, "Record fetched ", result)
    return;
  } catch (error) {
    BAD_REQUEST(res)
  }
});
