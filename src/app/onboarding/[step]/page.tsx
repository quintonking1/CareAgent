import { Onboarding } from "@/components/care/onboarding";

export default async function OnboardingPage({ params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  const n = Math.min(8, Math.max(1, Number.parseInt(step, 10) || 1));
  return <Onboarding step={n} />;
}
