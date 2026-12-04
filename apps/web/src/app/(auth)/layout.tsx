import { GraduationCap } from "lucide-react";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-brand-900 text-white lg:h-dvh">
      {/* The team photo blurred over the whole screen, tinted in the brand blue. */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute inset-0 scale-110 bg-[url('/team.jpg')] bg-cover bg-[position:center_28%] blur-[3px]" />
        <div className="absolute inset-0 bg-[#a9c5f2] mix-blend-multiply" />
        <div className="absolute inset-0 bg-brand-900/30" />
      </div>
      <div className="relative flex min-h-dvh flex-col px-4 py-6 sm:px-8 lg:h-full lg:min-h-0">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <GraduationCap className="h-6 w-6" aria-hidden />
          </span>
          <span className="text-lg font-semibold">BS23 Training Workspace</span>
        </div>
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-10 py-6 lg:min-h-0 lg:flex-row lg:justify-between lg:gap-16">
        <div className="text-center lg:flex-1 lg:text-left">
          <p className="text-[clamp(2rem,6.5vw,3.75rem)] font-black leading-[1.1] tracking-tight [text-shadow:0.017em_0.017em_0_#4a86f5,0.033em_0.033em_0_#3f7bee,0.05em_0.05em_0_#3571e8,0.067em_0.067em_0_#2f6fed,0.083em_0.083em_0_#2a65df,0.1em_0.1em_0_#1f5bd6,0.117em_0.117em_0_#1d54c9,0.133em_0.133em_0_#1a49ad,0.15em_0.15em_0_#17419c,0.167em_0.167em_0_#143a8c,0.183em_0.183em_0_#12327c,0.2em_0.2em_0_#0f2a63,0.217em_0.217em_0_#0d2557,0.233em_0.233em_0_#0b204b,0.3em_0.433em_0.5em_rgba(0,0,0,0.5)] ">
            A space to learn.
            <br />A place to grow.
          </p>
          <p className="mx-auto mt-6 max-w-xl text-sm lg:mx-0 text-brand-50 [text-shadow:0_1px_6px_rgba(0,0,0,0.5)] sm:text-base">Connect learning, work and progress in one workspace, where every number shows where it came from and how verified it is.</p>
        </div>
        {/* The sign-in box, see-through so the photo shows behind it. */}
        <div className="w-full max-w-md shrink-0 rounded-3xl lg:mt-28 border border-white/50 bg-white/45 p-6 text-ink shadow-2xl shadow-brand-900/30 backdrop-blur-[3px] sm:p-10">{children}</div>
      </div>
        <p className="mt-auto text-center text-sm text-brand-100">Brain Station 23 — Training &amp; Development</p>
      </div>
    </div>
  );
}
