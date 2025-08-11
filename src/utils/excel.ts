import * as ExcelJS from 'exceljs';
import fs from 'fs/promises';

async function read<DynamicType>(filePath: string, sheet_number: number, keys: string[]) {
  const wb = new ExcelJS.Workbook();
  const fileBuffer = await fs.readFile(filePath);
  const workbook = await wb.xlsx.load(fileBuffer);
  const sheet = workbook.worksheets[sheet_number];
  const jsonData: {
    headers: any[];
    data: DynamicType[];
  } = { headers: [], data: [] };
  sheet.eachRow((row, row_number) => {
    const data: any[] = JSON.parse(JSON.stringify(row.values, null, 3));
    data.shift();
    if (row_number == 1) {
      jsonData.headers = data;
    } else {
      //@ts-ignore
      const newData: DynamicType = {};
      for (const [index, k] of keys.entries()) {
        //@ts-ignore
        newData[k] = data[index];
      }
      jsonData.data.push(newData);
    }
  });
  //@ts-ignore
  return jsonData;
}

const generate = async (
  sheetTitle: string,
  data: {
    header: (string | number)[];
    ids: { key: string; width: number }[];
    records: { [key: string]: any }[];
  }
): Promise<string> => {
  const workbook = new ExcelJS.Workbook(); // Create a new workbook
  const worksheet = workbook.addWorksheet(sheetTitle); // New Worksheet
  const path = './files'; // Path to download excel

  // Check if directory exists, create if it doesn't
  try {
    await fs.access(path);
  } catch {
    await fs.mkdir(path, { recursive: true });
  }
  worksheet.getRow(1).values = data.header;
  worksheet.columns = data.ids;
  data.records.forEach((row) => {
    worksheet.addRow(row); // Add data in worksheet
  });
  // Making first line in excel bold
  worksheet.getRow(1).eachCell((cell: ExcelJS.Cell) => {
    cell.font = { bold: true };
  });

  const dateTime = new Date().toISOString().slice(-24).replace(/\D/g, '').slice(0, 14);
  const fileTitle = sheetTitle.replace(/ /g, '_');
  const filePath = `${path}/${fileTitle}-${dateTime}.xlsx`;
  await workbook.xlsx.writeFile(filePath);
  // Delete file after 2 minutes
  setTimeout(() => {
    void fs.unlink(filePath).catch((error: Error) => {
      error;
    });
  }, 120000);

  return filePath;
};

const Excel = {
  read,
  generate
};
export default Excel;
