import { getSearchRecords } from '../utils/discovery';
export async function GET() {
  return new Response(JSON.stringify(await getSearchRecords()), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
