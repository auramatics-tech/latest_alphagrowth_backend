import catchAsync from '../utils/catchAsync';
import { ICPService } from '../services';
import {GTMService} from '../services';
import { BAD_REQUEST, RECORD_FETCHED_RESPONSE } from '../apiResponse';

export const listGtm = catchAsync(async (req, res) => {
  try {
    const { userId } = req.body;
    const result = await GTMService.findGTMStrategiesByUserId(userId);

    RECORD_FETCHED_RESPONSE(res, "Record fetched ", result)
    return;
  } catch (error) {
    BAD_REQUEST(res)
  }

});
export const listGtmById = catchAsync(async (req, res) => {
  try {
    const { gtm_id } = req.params;
    const result = await GTMService.findGTMStrategyById(gtm_id);

    RECORD_FETCHED_RESPONSE(res, "Record fetched ", result)
    return;
  } catch (error) {
    BAD_REQUEST(res)
  }

});
