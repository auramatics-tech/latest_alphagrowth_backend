import catchAsync from '../utils/catchAsync';
import { ApolloService } from '../services';
import httpStatus from 'http-status';
import ApiError from '../utils/ApiError';

const getPersonByEmail = catchAsync(async (req, res): Promise<any> => {
  const { email } = req.body;

  if (!email) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Email is required');
  }

  const person = await ApolloService.searchPersonByEmail(email);

  if (!person) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Person not found');
  }

  res.status(200).json({
    message: 'Person found successfully',
    person
  });
});

const getPersonProfileByID = catchAsync(async (req, res): Promise<any> => {
  const { employee_id } = req.body;

  if (!employee_id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Employee ID is required');
  }

  const person = await ApolloService.personProfileByID(employee_id);

  if (!person) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Person not found');
  }

  res.status(200).json({
    message: 'Person profile retrieved successfully',
    person
  });
});

const searchPersonProfileByParams = catchAsync(async (req, res): Promise<any> => {
  const searchParams = req.body;

  if (!searchParams || Object.keys(searchParams).length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Search parameters are required');
  }

  const person = await ApolloService.searchPersonProfile(searchParams);

  if (!person) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Person not found');
  }

  res.status(200).json({
    message: 'Person search completed successfully',
    person
  });
});

const createContact = catchAsync(async (req, res): Promise<any> => {
  const contactData = req.body;

  if (!contactData || Object.keys(contactData).length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Contact data is required');
  }

  const contact = await ApolloService.createPeopleContact(contactData);

  if (!contact) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Failed to create contact');
  }

  res.status(201).json({
    message: 'Contact created successfully',
    contact
  });
});


const searchPeoplesData = catchAsync(async (req, res): Promise<any> => {
  const searchParams = req.body;
  console.log("searchParams---", searchParams);

  if (!searchParams || Object.keys(searchParams).length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Search parameters are required');
  }

  const allowedParams = [
    "person_titles",
    "include_similar_titles",
    "q_keywords",
    "person_locations",
    "person_seniorities",
    "organization_locations",
    "q_organization_domains_list",
    "contact_email_status",
    "organization_ids",
    "organization_num_employees_ranges",
    "revenue_range[min]",
    "revenue_range[max]",
    "currently_using_all_of_technology_uids",
    "currently_using_any_of_technology_uids",
    "currently_not_using_any_of_technology_uids",
    "q_organization_job_titles",
    "organization_job_locations",
    "organization_num_jobs_range[min]",
    "organization_num_jobs_range[max]",
    "organization_job_posted_at_range[min]",
    "organization_job_posted_at_range[max]",
    "page",
    "per_page"
  ];

  // Filter out only allowed non-empty values
  const filteredParams: Record<string, any> = {};
  for (const key of allowedParams) {
    if (searchParams[key] !== undefined && searchParams[key] !== null && searchParams[key] !== '') {
      filteredParams[key] = searchParams[key];
    }
  }

  const person = await ApolloService.searchPeople({...searchParams  });

  if (!person) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Person not found');
  }


  const personData = await ApolloService.searchPeople(filteredParams);

  if (!person || !person.people || person.people.length === 0) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Person not found');
  }

  const mappedPeople = person.people.map((p:any )  => ({
    id: p.id,
    first_name: p.first_name || null,
    last_name: p.last_name || null,
    bio: p.headline || null,
    // new
    email_status:p.email_status|| "",
    github_url:p.github_url || "",
    facebook_url:p.facebook_url || "",
    extrapolated_email_confidence:p.extrapolated_email_confidence || "",
    employment_history :p.employment_history || [],
    state : p.state || "",
    city : p.city || "" ,
    country : p.country || "",
    organization : p.organization || "" ,
    departments : p.departments || [],
    subdepartments : p.subdepartments || [],
    seniority : p.seniority || "",
    functions : p.functions || [],

    // end new
    picture: p.photo_url || null,
    profile_url: p.linkedin_url || null,
    location: [p.city, p.state, p.country].filter(Boolean).join(', '),
    job: p.title || null,
    company_name: p.organization?.name || null,
    phone: p.organization?.phone || p.account?.phone || null,
    pro_email: p.email || null,
    perso_email: null,
    linkedin: p.linkedin_url || null,
    twitter: p.twitter_url || null,
    website: p.organization?.website_url || null,
    industry: p.organization?.primary_domain || null,
    gender: null,
    unsubscribed: false,
    has_replied: false
  }));



  res.status(200).json({
    message: 'Person search completed successfully',
    person,
    data:mappedPeople,
    pagination:person.pagination
  });
});

export default {
  getPersonByEmail,
  getPersonProfileByID,
  searchPersonProfileByParams,
  createContact,
  searchPeoplesData
};
