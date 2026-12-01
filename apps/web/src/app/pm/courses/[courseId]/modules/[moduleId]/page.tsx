"use client";

import { useParams } from "next/navigation";
import { ModuleView } from "@/features/course-roadmap";

export default function ModulePage() {
  const params = useParams<{ courseId: string; moduleId: string }>();
  const { courseId, moduleId } = params;

  return <ModuleView courseId={courseId} moduleId={moduleId} basePath="/pm/courses" mode="pm" />;
}
