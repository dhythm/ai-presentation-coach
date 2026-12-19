import { headers } from "next/headers";
import Studio from "@/components/Studio";
import { liveEnabled } from "@/lib/guard";

export default async function Page() {
  return <Studio mock={!liveEnabled((await headers()).get("host"))} />;
}
