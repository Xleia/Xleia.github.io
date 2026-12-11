// 搜索索引静态端点：生成浏览器按需加载的全文搜索 JSON，不需要服务器或第三方搜索服务。
import { getSearchRecords } from '../utils/discovery';
export async function GET() {
  return new Response(JSON.stringify(await getSearchRecords()), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
