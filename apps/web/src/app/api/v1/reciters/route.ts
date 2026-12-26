import { pluginRegistry } from "@ummahlibrary/api";
import { apiJson } from "../../../../lib/api-response";

export const dynamic = "force-static";

export async function GET() {
  const reciters = pluginRegistry.byKind("reciter");
  return apiJson({ count: reciters.length, reciters });
}
