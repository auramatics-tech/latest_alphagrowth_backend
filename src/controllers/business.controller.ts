import catchAsync from '../utils/catchAsync';
import LeadsService from '../services/leads.services';
import { BusinessService, ICPService } from '../services';

import { BAD_REQUEST, RECORD_FETCHED_RESPONSE, SUCCESS_RESPONSE } from '../apiResponse';




export const addBusinessManual = catchAsync(async (req, res) => {
  try {
    const { domain,
      userId,
      businessType = "B2B",
      reCheck = false,
      companyName,
      description,
      industry,
      websiteUrl,
      cvp_key_diff_primary, cvp_key_diff_secondary, cvp_key_diff_third, pro_ser_primary_offering, pro_ser_secondary_offering, pro_ser_additional_service } = req.body;
    let business = await BusinessService.findBusinessByDomain(domain, userId);

    let cvp_key_diff = [cvp_key_diff_primary, cvp_key_diff_secondary, cvp_key_diff_third];
    const valueProposition = cvp_key_diff.join('\n');
    let products = [pro_ser_primary_offering, pro_ser_secondary_offering, pro_ser_additional_service]
    if (!business) {
      business = await BusinessService.createBusiness({
        userId,
        websiteUrl: domain,
        companyName: companyName || domain,
        summary: description,
        industry: industry,
        valueProposition: valueProposition,
        businessType: businessType as any
      });

      //   // Create products/services if provided
      if (products && Array.isArray(products)) {
        await BusinessService.createMultipleProductServices(business.id, products);
      }
    } else {
      if (products && Array.isArray(products)) {

        await BusinessService.createMultipleProductServices(business.id, products);
      }
      business = await BusinessService.updateBusiness(business.id, {
        companyName: companyName,
        summary: description,
        industry: industry,
        valueProposition: valueProposition,
      });


    }

    SUCCESS_RESPONSE(res, "Business Added Successfully",business)
    return;
  } catch (error) {
    BAD_REQUEST(res)
  }




});
