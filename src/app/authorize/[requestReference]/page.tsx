import { Authorize } from "@/features/management/authorize";
export default async function Page({
  params,
}: {
  params: Promise<{ requestReference: string }>;
}) {
  const { requestReference } = await params;
  return <Authorize key={requestReference} reference={requestReference} />;
}
