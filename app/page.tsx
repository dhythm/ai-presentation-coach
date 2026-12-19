import Studio from "@/components/Studio";
export const dynamic = "force-dynamic";
export default function Page() {
  return <Studio mock={process.env.COACH_MODE !== "live"} />;
}
