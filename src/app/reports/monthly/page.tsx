import { ReportWorkspace } from "@/features/reports/workspace";
export const metadata = { title: "Monthly / Custom Report" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ meeting?: string }>;
}) {
  return (
    <ReportWorkspace monthly meeting={(await searchParams).meeting === "1"} />
  );
}
