# Campaign Worker Engine

A production-grade implementation of the campaign worker system that drives automated marketing and outreach campaigns.

## Overview

The Campaign Worker Engine is responsible for orchestrating the execution of campaign actions and managing the flow of leads through campaign workflows. It provides a robust, scalable system for:

- Executing campaign actions in a controlled, rate-limited manner
- Managing the state transitions of leads through campaign workflows
- Providing observability through comprehensive logging
- Handling errors gracefully and ensuring system stability

## Architecture

The system is organized into the following components:

- **Config** (`config.ts`): Configuration settings including batch sizes, API endpoints, and limits
- **Logger** (`logger.ts`): Production-grade logging with sensitive information masking
- **Types** (`types.ts`): TypeScript interfaces for type safety
- **Utils** (`utils.ts`): Common utility functions used throughout the system
- **Actions** (`actions.ts`): Implementation of specific campaign actions (email, LinkedIn, etc.)
- **Workers** (`workers.ts`): Core worker logic for processing campaign nodes and managing flow
- **Index** (`index.ts`): Public API and entry point for the module

## Usage

```typescript
import { startCampaignWorker, runCampaign, getCampaignFlowTrail } from './campaign';

// Start the worker to process all active campaigns
await startCampaignWorker();

// Process a specific campaign
await runCampaign('campaign-id-here');

// Get the flow trail for a specific lead in a campaign
const trail = await getCampaignFlowTrail('campaign-id', 'lead-id');
```

## Configuration

The system is highly configurable through environment variables:

- `CAMPAIGN_BATCH_SIZE`: Number of campaigns to process in each batch (default: 100)
- `CAMPAIGN_CONCURRENCY`: Number of parallel executions (default: 5)
- `LINKEDIN_URL`: LinkedIn API endpoint
- `API_TIMEOUT`: Timeout for API requests in milliseconds (default: 30000)
- `RETRY_ATTEMPTS`: Number of retry attempts for failed operations (default: 3)
- `RETRY_DELAY`: Delay between retries in milliseconds (default: 1000)
- `LOG_LEVEL`: Logging level (default: 'info')
- `LOG_FORMAT`: Logging format - 'json' or 'simple' (default: 'json')

## Best Practices for Production Use

1. **Monitoring**: Set up alerts for error logs
2. **Rate Limiting**: Configure appropriate action limits to avoid API throttling 
3. **Error Handling**: All errors are caught, logged, and gracefully handled
4. **Database Connection**: Use connection pooling for Prisma
5. **Scaling**: For high-volume campaigns, consider deploying multiple worker instances

## Development

To contribute to this codebase:

1. Install dependencies: `npm install`
2. Make your changes
3. Run tests: `npm test`
4. Submit a pull request

## License

This software is proprietary and confidential. 