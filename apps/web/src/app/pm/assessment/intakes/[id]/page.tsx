import { PmAssessmentPage } from "@/features/assessment/pages/PmAssessment";

export default async function Page({ params }: PageProps<"/pm/assessment/intakes/[id]">) {
  const { id } = await params;
  return <PmAssessmentPage key={id} id={id} />;
}
