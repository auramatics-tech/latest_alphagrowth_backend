import { 
  startOfWeek, 
  endOfWeek, 
  startOfMonth, 
  endOfMonth, 
  startOfYear, 
  endOfYear,
  subMinutes,
  getQuarter,
  setMonth,
  addMonths
} from 'date-fns';

import config from '../config/config';
import { dateRange } from '../config/constants';

const getCurrentWeekDates = () => {
  const startDate = startOfWeek(new Date());
  const endDate = endOfWeek(new Date());

  return { startDate, endDate };
};

const getCurrentMonthDates = () => {
  const startDate = startOfMonth(new Date());
  const endDate = endOfMonth(new Date());

  return { startDate, endDate };
};

const getCurrentQuarterDates = () => {
  const now = new Date();
  const currentQuarter = getQuarter(now);
  const startMonth = (currentQuarter - 1) * 3; // Calculate the starting month of the current quarter

  const startDate = startOfMonth(setMonth(now, startMonth));
  const endDate = endOfMonth(addMonths(setMonth(now, startMonth), 2));

  return { startDate, endDate };
};

const getCurrentYearDates = () => {
  const startDate = startOfYear(new Date());
  const endDate = endOfYear(new Date());

  return { startDate, endDate };
};

export const getDates = (frequency: 'Weekly' | 'Monthly' | 'Quarterly' | 'Yearly') => {
  switch (frequency) {
    case 'Weekly':
      return getCurrentWeekDates();

    case 'Monthly':
      return getCurrentMonthDates();

    case 'Quarterly':
      return getCurrentQuarterDates();

    case 'Yearly':
      return getCurrentYearDates();
    default:
      return getCurrentMonthDates();
  }
};

export function isLessThanTwoHoursAgo(dateToCheck: Date) {
  // Get the current time
  const currentTime = new Date();
  // Calculate the time two hours ago
  const twoHoursAgo = new Date(currentTime.getTime());
  //10 minutes if not production
  twoHoursAgo.setMinutes(twoHoursAgo.getMinutes() - config.velocity_check_time_in_minutes);
  // Compare the dates
  return dateToCheck >= twoHoursAgo;
}

export const calculateDateRange = (period: string, date: number) => {
  const today = new Date();
  const currentDate = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  let startDate: Date;
  let endDate: Date;
  const isJanuary = currentMonth === 0;
  const lastMonth = isJanuary ? 11 : currentMonth - 1;
  const lastMonthYear = isJanuary ? currentYear - 1 : currentYear;
  if (period == dateRange.lastMonth) {
    // Last month's 1st to last day
    startDate = new Date(lastMonthYear, lastMonth, 1);
    endDate = new Date(lastMonthYear, lastMonth + 1, 0); // Last day of last
    return { startDate, endDate };
  } else if (period == dateRange.tillToday) {
    // Last month's 1st to till today of current month
    startDate = new Date(lastMonthYear, lastMonth, 1);
    endDate = new Date(currentYear, currentMonth, date - 1);
    return { startDate, endDate };
  }
};

const Dates = {
  getDates,
  isLessThanTwoHoursAgo,
  calculateDateRange
};

export default Dates;
