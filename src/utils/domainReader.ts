import puppeteer from 'puppeteer';
// import cheerio from 'cheerio';
import * as cheerio from 'cheerio';

import axios from 'axios';
import logger from '../config/logger';

interface DomainContent {
  metaKeywords?: string;
  metaDescription?: string;
  parsedText?: string;
  title?: string;
}

const fetchRenderedContent = async (url: string): Promise<DomainContent> => {
  let browser;

  try {
    // Ensure URL has protocol
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = `https://${url}`;
    }

    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();

    // Set user agent to avoid blocking
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
    );

    await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: 30000
    });

    const content = await page.content();

    const $ = cheerio.load(content);

    // Extract meta information
    const metaKeywords = $('meta[name="keywords"]').attr('content') || '';
    const metaDescription = $('meta[name="description"]').attr('content') || '';
    const title = $('title').text() || '';

    // Remove script and style elements
    $('script, style, nav, footer, header').remove();

    // Extract main content
    const parsedText = $('body').text()
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 5000); // Limit content length

    return {
      metaKeywords,
      metaDescription,
      parsedText,
      title,
    };
  } catch (error) {
    logger.error('Error fetching rendered content:', error);

    // Fallback to simple HTTP request
    try {
      const response = await axios.get(url, {
        timeout: 10000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      const $ = cheerio.load(response.data);

      const metaKeywords = $('meta[name="keywords"]').attr('content') || '';
      const metaDescription = $('meta[name="description"]').attr('content') || '';
      const title = $('title').text() || '';

      $('script, style, nav, footer, header').remove();
      const parsedText = $('body').text()
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 5000);

      return {
        metaKeywords,
        metaDescription,
        parsedText,
        title,
      };
    } catch (fallbackError) {
      logger.error('Fallback content fetch also failed:', fallbackError);
      return {
        metaKeywords: '',
        metaDescription: '',
        parsedText: '',
        title: '',
      };
    }
  } finally {
    if (browser) {
      await browser.close();
    }
  }
};

const extractTextFromHTML = (html: string): string => {
  const $ = cheerio.load(html);
  $('script, style, nav, footer, header').remove();

  return $('body').text()
    .replace(/\s+/g, ' ')
    .trim();
};

const DomainReaderUtils = {
  fetchRenderedContent,
  extractTextFromHTML,
};

export default DomainReaderUtils;
